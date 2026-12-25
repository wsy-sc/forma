"""Exercise offline, HTTP and exported solver results in one run.

The caller supplies a local Chromium executable, playwright-core, and a Python
interpreter with the optional independent numerical test dependencies.
"""
import os
from pathlib import Path
import subprocess
import sys
import threading

from serve import LocalServer, ROOT


def run(*args, env):
    subprocess.run(args, cwd=ROOT, check=True, env=env)


def verify_exports(folder, env):
    run(sys.executable, "-B", "tests/remesh.py", folder / "remesh.json",
        "--svg", folder / "remesh.svg", "--extra", "--mutate", env=env)
    run(sys.executable, "-B", "tests/remesh.py", folder / "remesh-repair.json",
        "--extra", env=env)
    run(sys.executable, "-B", "tests/mesh.py", folder / "mesh.json", "--mutate", env=env)
    run(sys.executable, "-B", "tests/mesh.py", folder / "mesh-pair.json", "--mutate", env=env)
    run(sys.executable, "-B", "tests/stress.py", folder / "stress.json", env=env)
    run(sys.executable, "-B", "tests/refine.py", folder / "refine.json",
        "--svg", folder / "refine.svg", "--mutate", env=env)
    run(sys.executable, "-B", "tests/reinforce.py", folder / "reinforce.json",
        "--svg", folder / "reinforce.svg", env=env)
    run(sys.executable, "-B", "tests/cuts.py", folder / "study.json",
        "--svg", folder / "study.svg", "--mutate", env=env)


def main():
    env = {**os.environ, "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1"}
    env.pop("FORMA_BASE_URL", None)
    offline = ROOT / "_build/check/browser"
    served = ROOT / "_build/check/served"
    for folder in (offline, served):
        folder.mkdir(parents=True, exist_ok=True)
    run("node", "tests/browser.cjs", env={**env, "FORMA_CAPTURE": str(offline)})
    verify_exports(offline, env)
    run(sys.executable, "-B", "tests/refine.py", offline / "repair.json",
        "--svg", offline / "repair.svg", "--mutate", env=env)
    run(sys.executable, "-B", "tests/snapshot.py", offline / "browser-snapshot.json", env=env)
    with LocalServer(0) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            run("node", "tests/browser.cjs", env={**env, "FORMA_CAPTURE": str(served),
                "FORMA_BASE_URL": f"http://{server.authority}/"})
        finally:
            server.shutdown()
            thread.join()
    verify_exports(served, env)
    for name in ("remesh.json", "remesh.svg", "remesh-repair.json", "mesh.json", "mesh-pair.json", "stress.json", "study.svg", "study.json", "reinforce.svg", "reinforce.json", "refine.svg", "refine.json"):
        if (offline/name).read_bytes() != (served/name).read_bytes():
            raise SystemExit(f"File and HTTP browser output differ for {name}")
    print("Offline and served exports agree byte for byte.")


if __name__ == "__main__":
    main()
