"""Local HTTP adapter checks. Build the Native and browser targets first."""
import http.client
import json
import sys
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import serve


def small_problem():
    nx, ny = 6, 2
    fixed = [False] * (2 * (nx + 1) * (ny + 1))
    for y in range(ny + 1):
        fixed[2 * y * (nx + 1)] = True
    fixed[-1] = True
    force = [0] * len(fixed)
    force[1] = 1
    return dict(nx=nx, ny=ny, budget=0.4, radius=1.5, mask=[0] * (nx*ny),
                fixed=fixed, loads=[dict(force=force, weight=1)])


class Adapter(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = serve.LocalServer(0)
        cls.origin = f"http://{cls.http.authority}"
        cls.thread = threading.Thread(target=cls.http.serve_forever, daemon=True)
        cls.thread.start()
        cls.quiet = patch.object(serve.Handler, "log_message")
        cls.quiet.start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.thread.join()
        cls.http.server_close()
        cls.quiet.stop()

    def request(self, path="/api/solve", body=None, **headers):
        conn = http.client.HTTPConnection(self.http.authority, timeout=15)
        try:
            if body is None:
                conn.request("GET", path, headers=headers)
            else:
                headers.setdefault("Content-Type", "application/json")
                if not isinstance(body, bytes):
                    body = json.dumps(body).encode()
                conn.request("POST", path, body=body, headers=headers)
            response = conn.getresponse()
            return response.status, response.headers.get_content_type(), response.read()
        finally:
            conn.close()

    def test_files(self):
        self.assertEqual(self.http.server_address[0], "127.0.0.1")
        for name, mime in serve.STATIC.items():
            with self.subTest(name=name):
                status, content, body = self.request("/" + name + "?v=1")
                self.assertEqual(status, 200)
                self.assertEqual(content, mime.split(";")[0])
                self.assertEqual(body, (serve.WEB / name).read_bytes())
        self.assertEqual(self.request("/"), self.request("/index.html"))
        for invalid in ("/../model.mbt", "/%2e%2e/scripts/serve.py", "/scripts/", "/engine/"):
            self.assertEqual(self.request(invalid)[0], 404)

    def test_request_validation(self):
        for headers in [{"Host": "not-local.invalid"}, {"Origin": "null"},
                        {"Origin": self.origin + ".invalid"},
                        {"Referer": "http://other.invalid/"}, {"Sec-Fetch-Site": "cross-site"}]:
            with self.subTest(headers=headers):
                self.assertEqual(self.request(body={"preset": "mbb"}, **headers)[0], 403)
                self.assertEqual(self.request("/", **headers)[0], 403)
        for malformed in (b"[]", b"\xff", b'{"preset":"mbb","preset":"bridge"}',
                          b'{"preset":NaN}', b'{"preset":1e999}', b'{"preset":"--help"}',
                          b'{"preset":"foo","nx":1}', b'{"preset":"mbb;echo"}'):
            with self.subTest(body=malformed):
                self.assertEqual(self.request(body=malformed)[0], 400)
        self.assertEqual(self.request(body=b" " * (serve.MAX_BODY + 1))[0], 413)
        self.assertEqual(self.request(body=b"{}", **{"Content-Type": "text/plain"})[0], 415)
        self.assertEqual(self.request(body=b"{}", **{"Transfer-Encoding": "chunked"})[0], 415)

    def test_limits(self):
        preset = {"preset": "reference60"}
        with self.http.jobs, self.http.jobs:
            self.assertEqual(self.request(body=preset)[0], 503)
        with patch.object(serve, "SOLVE_SECONDS", 0):
            self.assertEqual(self.request(body=preset)[0], 504)
        with patch.object(serve, "NATIVE", serve.ROOT / "missing-file"):
            self.assertEqual(self.request(body=preset)[0], 503)

    def test_problem(self):
        p = small_problem()
        status, mime, raw = self.request(body=p, Origin=self.origin)
        self.assertEqual((status, mime), (200, "application/x-ndjson"))
        rows = list(map(json.loads, raw.splitlines()))
        self.assertEqual(rows[0]["nx"], p["nx"])
        self.assertTrue(rows[-1]["converged"])
        self.assertLessEqual(max(r["volume"] for r in rows), 0.4 + 1e-10)
        p["budget"] = -1
        status, mime, raw = self.request(body=p)
        self.assertEqual((status, mime), (422, "application/json"))
        self.assertIn("error", json.loads(raw))

    def test_partial_stream(self):
        # Hold the second line until the client reads the first. A buffering
        # adapter would deadlock here until the test timeout expired.
        first_seen = threading.Event()

        def lines():
            yield b'{"iteration":1,"converged":false}\n'
            if first_seen.wait(3):
                yield b'{"error":"interrupted"}\n'
            yield b""

        conn = http.client.HTTPConnection(self.http.authority, timeout=5)
        with patch.object(serve.subprocess, "Popen") as popen:
            popen.return_value.stdout.readline.side_effect = lines()
            try:
                conn.request("POST", "/api/solve", '{"preset":"mbb"}',
                             headers={"Content-Type": "application/json"})
                response = conn.getresponse()
                self.assertEqual(response.status, 200)
                self.assertEqual(json.loads(response.readline())["iteration"], 1)
                first_seen.set()
                self.assertEqual(json.loads(response.read())["error"], "interrupted")
                popen.return_value.wait.assert_called_once()
                self.assertEqual(popen.call_args.args[0], [str(serve.NATIVE), "mbb"])
                self.assertFalse(popen.call_args.kwargs["shell"])
            finally:
                first_seen.set()
                conn.close()

    def test_preset(self):
        status, mime, body = self.request(body={"preset": "reference30"})
        self.assertEqual((status, mime), (200, "application/x-ndjson"))
        lines = body.splitlines()
        self.assertEqual(len(lines), 86)
        for i, line in enumerate(lines, 1):
            row = json.loads(line)
            self.assertEqual(row["iteration"], i)
            self.assertEqual(row["converged"], i == 86)
        self.assertAlmostEqual(row["compliance"], 359.87317828, places=5)


if __name__ == "__main__":
    unittest.main()
