"""Prespecified 30x10, single-load matrix. Keep every outcome, with no fallback cuts.

Run after scripts/build.sh using Python with NumPy and SciPy. This uses
cuts.verify on the default sweep and reinforce.verify on the selected path,
re-solving every selected step and checking
the final density-first control. Unchosen scores are not exhaustively solved.
"""
from collections import Counter
from itertools import product
import json
from pathlib import Path
from statistics import median
import subprocess

import cuts
import reinforce
from snapshot import require, unique_fields

ROOT = Path(__file__).resolve().parents[1]
BIN = ROOT / "_build/native/release/build/cmd/forma/forma.exe"
NX, NY = 30, 10
MATRIX = tuple(product(("mbb", "bridge", "cantilever"),
                       (0.35, 0.40, 0.45), (1.2, 1.5, 1.8)))
TIE = 1e-8  # relative to the equal-material, density-priority peak


def problem(kind, budget, radius):
    """Recreate model.mbt preset boundaries on the smaller rectangular mesh."""
    stride = 2*(NX+1)
    fixed = [False] * (stride*(NY+1))
    force = [0.] * len(fixed)
    if kind == "mbb":
        for y in range(NY+1):
            fixed[stride*y] = True
        fixed[-1] = True
        force[1] = 1.
    elif kind == "bridge":
        foot = stride*NY
        fixed[foot] = fixed[foot+1] = fixed[-1] = True
        force[2*(NX//2)+1] = 1.
    elif kind == "cantilever":
        for y in range(NY+1):
            fixed[stride*y] = fixed[stride*y+1] = True
        force[stride*(NY//2)+2*NX+1] = 1.
    else:
        raise ValueError("unknown support layout")
    return dict(nx=NX, ny=NY, budget=budget, radius=radius, mask=[0]*(NX*NY),
                fixed=fixed, loads=[dict(force=force, weight=1.)])


def batch(p, action):
    proc = subprocess.run([str(BIN), action, json.dumps(p, separators=(",", ":"))],
                          cwd=ROOT, stdout=subprocess.PIPE, timeout=60)
    result = json.loads(proc.stdout, object_pairs_hook=unique_fields)
    require(isinstance(result, dict), "invalid CLI output")
    if proc.returncode != 0:
        require(proc.returncode == 2 and isinstance(result.get("error"), str),
                f"unexpected CLI exit code {proc.returncode}")
    else:
        if action in ("remesh-solid", "remesh-repair"):
            require(result["problem"] == p["problem"] and result["original"] == p["solid"],
                    "unexpected solid or solver input")
        else:
            require(result["problem"] == p, "unexpected solver input")
    return result


def run(kind, budget, radius):
    p = problem(kind, budget, radius)
    result = batch(p, "reinforce")
    # A separate run with exactly the default sweep verifies the recommendation,
    # including the absence of feasible cuts. It never supplies an alternate cut.
    if "error" in result and result["error"] != "no verified cut within budget":
        state = "iteration_limit" if result["error"] == "iteration limit reached" else "solver_error"
        return dict(state=state, error=result["error"], steps=None, unused=None, delta_pct=None)
    study = batch(p, "study")
    require("error" not in study, "study replay failed")
    recommended = cuts.verify(study)["recommended"]
    if "error" in result:
        require(recommended == -1, "reinforce rejected a feasible cut")
        return dict(state="no_cut", iteration=study["source_iteration"],
                    steps=None, unused=None, delta_pct=None)
    require(result["limit"] == 32 and recommended >= 0, "invalid reinforcement request")
    require(result["source_iteration"] == study["source_iteration"] and
            result["density"] == study["density"] and
            result["threshold"] == study["cuts"][recommended]["threshold"],
            "reinforcement did not start from the default recommendation")
    checked = reinforce.verify(result, exhaustive=False)
    finish, base = checked["finish_peak"], checked["baseline_peak"]
    steps = checked["steps"]
    change = finish/base-1 if base is not None else None
    if not steps:
        state = "zero_steps"
    elif change is None:
        state = "no_control"
    elif abs(change) <= TIE:
        state = "tie"
    else:
        state = "better" if change < 0 else "worse"
    return dict(state=state, iteration=result["source_iteration"], threshold=result["threshold"],
                steps=steps, unused=checked["budget_cells"]-checked["cells"],
                peak=finish, control=base, delta_pct=100*change if change is not None else None)


def main():
    if not BIN.is_file():
        raise SystemExit("Build the Native CLI with bash scripts/build.sh first")
    rows = []
    for kind, budget, radius in MATRIX:
        try:
            result = run(kind, budget, radius)
        except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError, ArithmeticError,
                RuntimeError, IndexError) as exc:
            result = dict(state="audit_error", error=str(exc))
        rows.append(dict(kind=kind, budget=budget, radius=radius, **result))

    counts = Counter(r["state"] for r in rows)
    diffs = [r["delta_pct"] for r in rows if r["state"] in ("better", "tie", "worse")]
    summary = dict(grid=[NX, NY], total=len(rows), counts=counts, selection="default recommended cut",
                   verification="default cut sweep, selected steps and endpoints",
                   no_cut="no verified cut within budget", tie_relative=TIE,
                   delta_pct="100 * (peak/control - 1), negative favors reinforcement",
                   paired_nonzero=len(diffs), median_paired_delta_pct=median(diffs) if diffs else None)
    # One row per case makes diffs readable without discarding precision.
    print('{"summary": ' + json.dumps(summary, allow_nan=False) + ',\n "cases": [')
    print(",\n".join("  " + json.dumps(row, allow_nan=False) for row in rows))
    print("]}")
    if counts["solver_error"] or counts["audit_error"] or not diffs:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
