"""Fixed two-load holdout for the default Native refinement policy.

--inputs emits the exact ordered Problem JSONL used to fingerprint this run.
It needs only Python. Evaluation also needs the release CLI, NumPy and SciPy.
The 24 cases are a factorial design, not a random sample. No alternative
cut, load, mask or search limit is tried when a case fails.
"""
import argparse
from collections import Counter
from hashlib import sha256
from itertools import product
import json
from statistics import median
import subprocess
import sys


MATRIX = tuple(product(((36, 12), (48, 16)), ("mbb", "bridge", "cantilever"),
                       (0.37, 0.43), ("clear", "central_void")))
RADIUS = 1.5
STATES = ("improved", "unchanged", "iteration_limit", "no_cut", "repair_limit",
          "repair_failed", "solver_error", "audit_error")


def problem(grid, kind, budget, domain):
    """Preset supports and first load. The second load moves off centre."""
    nx, ny = grid
    stride = 2*(nx+1)
    fixed = [False] * (stride*(ny+1))
    if kind == "mbb":
        for y in range(ny+1):
            fixed[y*stride] = True
        fixed[-1] = True
        first = (0, 0)
    elif kind == "bridge":
        foot = ny*stride
        fixed[foot] = fixed[foot+1] = fixed[-1] = True
        first = (nx//2, 0)
    elif kind == "cantilever":
        for y in range(ny+1):
            fixed[y*stride] = fixed[y*stride+1] = True
        first = (nx, ny//2)
    else:
        raise ValueError("unknown support layout")

    second = (3*nx//4 if kind == "cantilever" else nx//4, 0)
    loads = []
    for (x, y), weight in ((first, 0.6), (second, 0.4)):
        force = [0.] * len(fixed)
        force[y*stride + 2*x + 1] = 1.
        loads.append(dict(force=force, weight=weight))

    mask = [0] * (nx*ny)
    if domain == "central_void":
        for y in range(ny//2-2, ny//2+2):
            for x in range(nx//2-2, nx//2+2):
                mask[y*nx+x] = 1
    elif domain != "clear":
        raise ValueError("unknown design domain")
    return dict(nx=nx, ny=ny, budget=budget, radius=RADIUS, fixed=fixed, loads=loads, mask=mask)


def run(p):
    import cuts
    import refine
    from snapshot import require
    import sweep

    study = sweep.batch(p, "study")
    if "error" in study:
        if study == {"error": "iteration limit reached"}:
            require(sweep.batch(p, "refine") == study, "inconsistent iteration limit")
            return dict(state="iteration_limit", error=study["error"])
        return dict(state="solver_error", error=study["error"])

    # Independently check every cut, including rejected geometries and the
    # recommendation. Only when no cut fits may the CLI start over budget.
    checked = cuts.verify(study)
    iteration = study["source_iteration"]
    require(1 <= iteration <= 300, "invalid CLI iteration")
    row = dict(iteration=iteration, stable=checked["passed"], eligible=checked["eligible"])
    index = checked["recommended"]
    if index < 0:
        index = min((i for i, c in enumerate(study["cuts"]) if c.get("result") is not None),
                    key=lambda i: study["cuts"][i]["cells"], default=None)
    path = sweep.batch(p, "refine")
    if index is None:
        require(path == {"error": "no verified cut within budget"}, "unexpected no-cut response")
        return dict(**row, state="no_cut", error=path["error"])

    seed = study["cuts"][index]
    capacity = int(p["nx"]*p["ny"]*p["budget"] + 1e-9)
    excess = max(0, seed["cells"]-capacity)
    row.update(threshold=seed["threshold"], initial_cells=seed["cells"],
               budget_cells=capacity, repair=excess > 0)
    if "error" in path:
        state = "solver_error"
        if excess > 128 and path == {"error": "refinement requires more than 128 removals"}:
            state = "repair_limit"
        if (0 < excess <= 128 and
                path == {"error": "no checked boundary removal found within the search limit"}):
            state = "repair_failed"
        return dict(**row, state=state, error=path["error"])

    require(path["density"] == study["density"] and path["source_iteration"] == iteration
            and path["threshold"] == seed["threshold"] and path["initial"] == seed["solid"]
            and path["start"] == seed["result"] and path["limit"] == 6,
            "unexpected refinement seed or limit")
    # Fresh sparse LU for each accepted removal, each exchange (including
    # the temporary deletion), and all three exported full solutions.
    checked_path = refine.verify(path)
    fields = ("cells", "removed", "swaps", "start_peak", "feasible_peak", "finish_peak",
              "feasible_weighted", "finish_weighted", "peak_drop_pct", "direct_factorizations")
    return dict(**row, state="improved" if checked_path["swaps"] else "unchanged",
                direct_residual=checked_path["maxima"]["direct_residual"],
                **{key: checked_path[key] for key in fields})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", action="store_true", help="write Problem JSONL without solving")
    args = parser.parse_args()
    problems = [problem(*case) for case in MATRIX]
    inputs = b"".join((json.dumps(p, sort_keys=True, separators=(",", ":")) + "\n").encode()
                      for p in problems)
    if args.inputs:
        sys.stdout.buffer.write(inputs)
        return

    import sweep
    if not sweep.BIN.is_file():
        parser.error("build the Native CLI with bash scripts/build.sh first")

    rows = []
    for ((nx, ny), kind, budget, domain), p in zip(MATRIX, problems):
        try:
            result = run(p)
        except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError,
                ArithmeticError, IndexError, RuntimeError) as exc:
            result = dict(state="audit_error", error=str(exc))
        rows.append(dict(nx=nx, ny=ny, kind=kind, budget=budget, domain=domain, **result))

    counts = Counter(r["state"] for r in rows)
    valid = [r for r in rows if r["state"] in ("improved", "unchanged")]
    summary = dict(inputs_sha256=sha256(inputs).hexdigest(), total=len(rows),
                   counts={state: counts[state] for state in STATES}, verified=len(valid),
                   repaired=sum(r["repair"] for r in valid),
                   removed=sum(r["removed"] for r in valid), swaps=sum(r["swaps"] for r in valid),
                   direct_factorizations=sum(r["direct_factorizations"] for r in valid),
                   max_direct_residual=max((r["direct_residual"] for r in valid), default=None),
                   comparison="finish vs first feasible peak at equal volume, zeros included",
                   median_drop_pct=median(r["peak_drop_pct"] for r in valid) if valid else None)
    print('{"summary": ' + json.dumps(summary, allow_nan=False) + ',\n "cases": [')
    print(",\n".join("  " + json.dumps(row, allow_nan=False) for row in rows))
    print("]}")
    if counts["solver_error"] or counts["audit_error"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
