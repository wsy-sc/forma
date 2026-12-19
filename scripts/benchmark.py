"""Compare the two MoonBit Native greedy searches from one verified cut.

Run from a checkout with the MoonBit SDK and a C compiler. The clock covers
the Native process, input JSON, initial study, entire greedy search and the
same output fields in each mode. Only the production path additionally
rechecks accepted designs and computes the density-priority control. The
direct baseline keeps the winning solve instead of refactoring it.
Compilation, SIMP optimization and Python comparisons are outside the clock.
"""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
import platform
from shutil import copyfile
from statistics import median
import subprocess
from tempfile import TemporaryDirectory
from time import perf_counter_ns


ROOT = Path(__file__).resolve().parents[1]


def build(root):
    copyfile(ROOT / "moon.mod", root / "moon.mod")
    for sub in ("", "fem", "design", "contour"):
        folder = root / sub
        folder.mkdir(exist_ok=True)
        copyfile(ROOT / sub / "moon.pkg", folder / "moon.pkg")
        for src in (ROOT / sub).glob("*.mbt"):
            if not src.name.endswith(("_test.mbt", "_wbtest.mbt")):
                copyfile(src, folder / src.name)
    bench = root / "bench"
    bench.mkdir()
    (bench / "moon.pkg").write_text(
        'import {\n  "wsy-sc/forma",\n  "wsy-sc/forma/fem",\n'
        '  "moonbitlang/core/env",\n  "moonbitlang/core/json",\n}\n'
        'pkgtype(kind: "executable")\n', encoding="utf-8")
    copyfile(ROOT / "scripts/benchmark.mbt.txt", bench / "main.mbt")
    subprocess.run(["moon", "build", "bench", "--target", "native", "--release",
                    "--deny-warn", "--frozen"], cwd=root, check=True,
                   stdout=subprocess.DEVNULL)
    return root / "_build/native/release/build/bench/bench.exe"


def fixture():
    study = json.loads((ROOT / "examples/two-loads.study.json").read_bytes())
    p = study["problem"]
    cut = study["cuts"][study["recommended"]]
    if (study["source_iteration"], cut["threshold"], cut["cells"]) != (175, 0.65, 463):
        raise SystemExit("Unexpected initial cut")
    if p != json.loads((ROOT / "examples/two-loads.json").read_bytes()):
        raise SystemExit("Study input differs from examples/two-loads.json")
    data = dict(problem=p, density=study["density"], threshold=cut["threshold"],
                source_iteration=study["source_iteration"])
    return json.dumps(data, separators=(",", ":"), allow_nan=False)


def timed(exe, mode, data):
    start = perf_counter_ns()
    result = subprocess.run([str(exe), mode, data], cwd=exe.parent, check=True,
                            stdout=subprocess.PIPE)
    elapsed_ms = (perf_counter_ns()-start)/1e6
    return elapsed_ms, json.loads(result.stdout)


def compare(fast, direct):
    if len(fast) != 17 or len(direct) != len(fast):
        raise SystemExit("Unexpected path length")
    count = 0
    max_rel = 0.
    max_abs = 0.
    for a, b in zip(fast, direct):
        if a["cell"] != b["cell"] or len(a["gains"]) != 1200 or len(b["gains"]) != 1200:
            raise SystemExit("Paths or field lengths differ")
        if not math.isclose(a["peak"], b["peak"], rel_tol=1e-8) or not 0 < b["peak"] < math.inf:
            raise SystemExit("Selected maximum compliances differ")
        # All gains are relative to the pre-addition peak. Recover the
        # pre-addition value from the direct winner for the first step.
        before = b["peak"] + b["gains"][b["cell"]]
        for x, y in zip(a["gains"], b["gains"]):
            if x == y == -1:
                continue
            if not (0 <= x < before and 0 <= y < before):
                raise SystemExit("Eligibility mismatch or invalid gain")
            count += 1
            max_rel = max(max_rel, abs(x-y)/(before-y))
            max_abs = max(max_abs, abs(x-y))
    if count != 3394 or max_rel > 1e-8:
        raise SystemExit(f"Invalid candidate comparison: {count} scores, max error {max_rel}")
    return dict(steps=len(fast), candidates=count, finish_peak=fast[-1]["peak"],
                max_gain_abs=max_abs, max_gain_diff_over_direct_peak=max_rel)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=int, default=6,
                        help="timed runs per mode, after one warm-up each (default 6)")
    args = parser.parse_args()
    if args.runs < 1:
        parser.error("--runs must be positive")
    local = ROOT / ".local"
    if local.is_symlink():
        raise SystemExit("Refusing to stage outside the checkout")
    local.mkdir(exist_ok=True)
    data = fixture()
    with TemporaryDirectory(prefix="native-bench-", dir=local) as directory:
        exe = build(Path(directory))
        times = {"fast": [], "direct": []}
        paths = {}
        for r in range(args.runs+1):
            for mode in (("fast", "direct") if r % 2 == 0 else ("direct", "fast")):
                ms, result = timed(exe, mode, data)
                if r:
                    if result != paths[mode]:
                        raise SystemExit(f"{mode} changed between runs")
                    times[mode].append(ms)
                paths[mode] = result
            checked = compare(**paths)
    medians = {mode: median(values) for mode, values in times.items()}
    print(json.dumps({
        "moon": subprocess.check_output(["moon", "version"], cwd=ROOT, text=True).strip(),
        "platform": [platform.system(), platform.machine()],
        "input_sha256": sha256(data.encode()).hexdigest(),
        "clock": "perf_counter_ns, Native processes including input and path output",
        "warmups_per_mode": 1, "order": "alternating pairs, direct first after warm-up",
        "samples_ms": times, "median_ms": medians,
        "direct_over_fast_median": medians["direct"]/medians["fast"],
        **checked,
    }, allow_nan=False, indent=2))


if __name__ == "__main__":
    main()
