"""Serve Forma and stream the local Native solver on IPv4 loopback only."""
import argparse
import json
import math
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
NATIVE = ROOT / "_build/native/release/build/cmd/forma/forma.exe"
STATIC = {
    "index.html": "text/html; charset=utf-8",
    "study.css": "text/css; charset=utf-8",
    "reinforce.js": "text/javascript; charset=utf-8",
    "reinforce.css": "text/css; charset=utf-8",
    "mesh.js": "text/javascript; charset=utf-8",
    "remesh.js": "text/javascript; charset=utf-8",
    "mesh.css": "text/css; charset=utf-8",
    "remesh.css": "text/css; charset=utf-8",
    "compass.js": "text/javascript; charset=utf-8",
    "compass.css": "text/css; charset=utf-8",
    "refine.js": "text/javascript; charset=utf-8",
    "refine.css": "text/css; charset=utf-8",
    "trial.css": "text/css; charset=utf-8",
    "trial.js": "text/javascript; charset=utf-8",
    "study.js": "text/javascript; charset=utf-8",
    "style.css": "text/css; charset=utf-8",
    "app.js": "text/javascript; charset=utf-8",
    "render.js": "text/javascript; charset=utf-8",
    "worker.js": "text/javascript; charset=utf-8",
    "engine/forma.wasm": "application/wasm",
    "engine/forma.mjs": "text/javascript; charset=utf-8",
}
PRESETS = {"reference30", "reference60", "mbb", "cantilever", "bridge"}
MAX_BODY = 120 * 1024  # Keep the one exec argument below Linux's 128 KiB limit.
MAX_LINE = 4 * 1024 * 1024
SOLVE_SECONDS = 60


def unique(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate key")
    return obj


def number(value):
    result = float(value)
    if not math.isfinite(result):
        raise ValueError("invalid number")
    return result


def argument(raw):
    text = raw.decode("utf-8")
    value = json.loads(text, object_pairs_hook=unique,
                       parse_float=number, parse_constant=number)
    if type(value) is not dict:
        raise ValueError("object required")
    if value.keys() == {"preset"}:
        name = value["preset"]
        if not isinstance(name, str) or name not in PRESETS:
            raise ValueError("unsupported preset")
        return name
    if value.keys() != {"nx", "ny", "budget", "radius", "mask", "fixed", "loads"}:
        raise ValueError("unexpected problem fields")
    # The original JSON is a single argument, never a command or option.
    return text


def error_line(message):
    return json.dumps({"error": message}).encode() + b"\n"


class LocalServer(ThreadingHTTPServer):
    def __init__(self, port):
        super().__init__(("127.0.0.1", port), Handler)
        self.authority = f"127.0.0.1:{self.server_port}"
        self.jobs = threading.BoundedSemaphore(2)
        self.connections = threading.BoundedSemaphore(16)

    def process_request(self, request, address):
        # Bound incoming handlers as well as the much costlier child jobs.
        if not self.connections.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except Exception:
            self.connections.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.connections.release()


class Handler(BaseHTTPRequestHandler):
    # HTTP/1.0 connection close delimits an unknown-length stream.
    timeout = 5

    def reply(self, status, mime, body=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Connection", "close")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'")
        if body is not None:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body is not None and self.command != "HEAD":
            self.wfile.write(body)

    def reject(self, status, message):
        self.reply(status, "application/json", error_line(message))

    def parse_request(self):
        if not super().parse_request():
            return False
        h = self.headers
        origin = "http://" + self.server.authority
        if (h.get_all("Host") != [self.server.authority]
                or h.get_all("Origin", []) not in ([], [origin])
                or h.get_all("Sec-Fetch-Site", []) not in ([], ["none"], ["same-origin"])
                or any(not ref.startswith(origin + "/") for ref in h.get_all("Referer", []))):
            self.reject(403, "local origin required")
            return False
        return True

    def do_GET(self):
        key = self.path.split("?", 1)[0].removeprefix("/") or "index.html"
        if key not in STATIC:
            return self.reject(404, "not found")
        file = WEB / key
        if file.resolve() != file or not file.is_file():
            return self.reject(404, "missing web asset")
        self.reply(200, STATIC[key], file.read_bytes())

    do_HEAD = do_GET

    def do_POST(self):
        if self.path != "/api/solve":
            return self.reject(404, "not found")
        if ("Transfer-Encoding" in self.headers or "Content-Encoding" in self.headers
                or len(self.headers.get_all("Content-Type", [])) != 1
                or self.headers.get_content_type() != "application/json"):
            return self.reject(415, "send uncompressed application/json")
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not lengths[0].isascii() or not lengths[0].isdecimal():
            return self.reject(411, "one Content-Length required")
        if len(lengths[0]) > 6 or int(lengths[0]) > MAX_BODY:
            return self.reject(413, "body exceeds 120 KiB")
        length = int(lengths[0])
        try:
            body = self.rfile.read(length)
            if len(body) != length:
                raise ValueError("truncated body")
            arg = argument(body)
        except (ValueError, OverflowError, RecursionError):
            return self.reject(400, "expected a Problem object or a known preset")
        except TimeoutError:
            return self.reject(408, "request timed out")
        if not self.server.jobs.acquire(blocking=False):
            return self.reject(503, "both solver slots busy")
        try:
            self.solve(arg)
        except (ConnectionError, TimeoutError):
            pass  # A disconnected client no longer needs the calculation.
        finally:
            self.server.jobs.release()

    def solve(self, arg):
        try:
            proc = subprocess.Popen([str(NATIVE), arg], cwd=ROOT, shell=False,
                                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL)
        except OSError:
            return self.reject(503, "build the Native solver first")
        expired = threading.Event()

        def expire():
            expired.set()
            proc.kill()

        timer = threading.Timer(SOLVE_SECONDS, expire)
        timer.start()
        sent = False
        try:
            for line in iter(lambda: proc.stdout.readline(MAX_LINE + 1), b""):
                if len(line) > MAX_LINE or not line.endswith(b"\n"):
                    break
                try:
                    item = json.loads(line, parse_constant=number)
                except (ValueError, RecursionError):
                    break
                if not isinstance(item, dict):
                    break
                if "error" in item:
                    if sent:
                        self.wfile.write(line)
                    else:
                        self.reply(422, "application/json", line)
                    return
                if not sent:
                    self.reply(200, "application/x-ndjson")
                    sent = True
                self.wfile.write(line)
            else:
                if proc.wait() == 0 and sent:
                    return
            timeout = expired.is_set()
            reason = "solver timed out" if timeout else "invalid or interrupted solver output"
            if sent:
                self.wfile.write(error_line(reason))
            else:
                self.reject(504 if timeout else 502, reason)
        finally:
            timer.cancel()
            proc.kill()
            proc.wait()
            proc.stdout.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", default=8787, type=int)
    options = parser.parse_args()
    with LocalServer(options.port) as server:
        print(f"http://{server.authority}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
