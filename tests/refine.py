"""Reassemble every accepted removal and exchange using SciPy sparse LU.

An over-budget cut is allowed only before the feasibility checkpoint. The
audit checks the actual trajectory and its objectives, without assuming
that a local search is optimal or that unsuccessful searches are proofs.
"""
import argparse
from collections import Counter
from copy import deepcopy
import json
from pathlib import Path
from statistics import median
import subprocess
import xml.etree.ElementTree as ET

import numpy as np
from scipy.ndimage import binary_erosion

import cuts
from reinforce import Reinforcement, number
from snapshot import require, unique_fields
import sweep


def checked_shape(audit, solid):
    reason = audit.invalid(solid)
    require(reason is None, f"invalid edited solid: {reason}")
    require(not solid[audit.mask == 1].any() and solid[audit.mask == 2].all(),
            "edited a locked cell")


def remove(audit, solid, cell):
    require(type(cell) is int and 0 <= cell < audit.n and solid[cell]
            and not audit.mask[cell], "invalid removal site")
    # Four-connected erosion retains only the interior of the current body.
    interior = binary_erosion(solid.reshape(audit.ny, audit.nx))
    require(not interior.ravel()[cell], "removed an interior cell")
    solid[cell] = False
    checked_shape(audit, solid)
    return audit.direct(solid)


def verify(report, svg=None):
    audit = Reinforcement(report, allow_over_budget_start=True)
    solid = audit.initial.copy()
    count = int(solid.sum())
    excess = max(count - audit.capacity, 0)
    removed, swaps, limit = report["removed"], report["swaps"], report["limit"]
    require(isinstance(removed, list) and len(removed) == excess <= 128,
            "wrong number of removals")
    require(type(limit) is int and 0 <= limit <= 12 and isinstance(swaps, list)
            and len(swaps) <= limit, "invalid exchange count or limit")
    weight, peak = audit.full(solid, report["start"])
    initial_peak = peak
    for step, cell in enumerate(removed, 1):
        after_weight, after_peak = remove(audit, solid, cell)
        require(solid.sum() == count - step >= audit.capacity, "invalid pruning budget")
        # With unchanged constraints and active loads, deleting material
        # cannot make this linear elastic problem stiffer.
        require(after_weight >= weight*(1-1e-8) and after_peak >= peak*(1-1e-8),
                "unexpected compliance decrease during removal")
        weight, peak = after_weight, after_peak

    target = min(count, audit.capacity)
    require(solid.sum() == target, "budget not restored")
    feasible_weight, feasible_peak = audit.full(solid, report["feasible"])
    prior = report["feasible"]["envelope"]["compliance"]
    prior_weight = report["feasible"]["compliance"]
    for i, move in enumerate(swaps, 1):
        require(isinstance(move, dict), "missing exchange")
        out_cell, in_cell = move["out_cell"], move["in_cell"]
        weak_weight, weak_peak = remove(audit, solid, out_cell)
        require(solid.sum() == target-1, "exchange borrowed material")
        require(type(in_cell) is int and in_cell != out_cell and in_cell in audit.eligible(solid),
                "invalid exchange destination")
        solid[in_cell] = True
        checked_shape(audit, solid)
        require(solid.sum() == target, "exchange changed volume")
        new_weight, new_peak = audit.direct(solid)
        require(weak_weight >= weight*(1-1e-8) and weak_peak >= peak*(1-1e-8),
                "unexpected compliance decrease during temporary deletion")
        actual, weighted = number(move, "peak"), number(move, "compliance")
        require(actual / prior < 1-1e-8 and weighted / prior_weight <= 1+1e-8,
                f"reported exchange {i} violates acceptance criteria")
        require(new_peak / peak < 1-1e-8 and new_weight / weight <= 1+1e-8,
                f"independent exchange {i} violates acceptance criteria")
        audit.gate("exchange_peak_rel", abs(actual/new_peak-1))
        audit.gate("exchange_weighted_rel", abs(weighted/new_weight-1))
        # The intermediate state exports a scalar residual, not its vector.
        # A separate LU residual is checked inside direct() for every solve.
        residual = number(move, "residual")
        require(residual >= 0, "negative exchange residual")
        audit.gate("reported_exchange_residual", residual)
        prior, prior_weight = actual, weighted
        weight, peak = new_weight, new_peak

    finish = report["finish"]
    final_weight, final_peak = audit.full(solid, finish)
    audit.gate("last_peak_rel", abs(prior/finish["envelope"]["compliance"]-1), 1e-10)
    audit.gate("last_weighted_rel", abs(prior_weight/finish["compliance"]-1), 1e-10)
    if swaps:
        actual = max(finish["residual"], finish["mixed_residual"])
        audit.gate("last_residual_gap", abs(swaps[-1]["residual"]-actual), 1e-12)
    if svg is not None:
        cuts.scan_svg(svg, audit.nx, audit.ny, solid.tolist())
    return dict(nx=audit.nx, ny=audit.ny, initial_cells=count,
                budget_cells=audit.capacity, cells=target, removed=excess, swaps=len(swaps),
                start_peak=initial_peak, feasible_peak=feasible_peak, finish_peak=final_peak,
                feasible_weighted=feasible_weight, finish_weighted=final_weight,
                peak_drop_pct=100*(1-final_peak/feasible_peak), direct_factorizations=audit.solves,
                svg_checked=svg is not None, maxima=audit.maxima)


def mutations(report):
    rejected = []

    def reject(name, change):
        copy = deepcopy(report)
        change(copy)
        try:
            verify(copy)
        except ValueError:
            rejected.append(name)
        else:
            raise ValueError(f"mutation accepted: {name}")

    reject("initial mask", lambda r: r["initial"].__setitem__(0, not r["initial"][0]))
    reject("budget", lambda r: r["problem"].update(budget=0))
    reject("exchange limit", lambda r: r.update(limit=13))
    reject("start objective", lambda r: r["start"].update(compliance=-1))
    reject("extra removal", lambda r: r["removed"].append(-1))
    reject("first feasible peak", lambda r: r["feasible"]["envelope"].update(compliance=-1))
    reject("final objective", lambda r: r["finish"].update(compliance=-1))
    reject("mixed displacement", lambda r: r["finish"].update(
        mixed_displacement=[0.]*len(r["problem"]["fixed"]), mixed_residual=0.))
    if report["removed"]:
        reject("invalid removal", lambda r: r["removed"].__setitem__(0, -1))
        reject("incomplete repair", lambda r: r["removed"].pop())
    if report["swaps"]:
        reject("missing step", lambda r: r["swaps"].pop())
        reject("invalid deletion", lambda r: r["swaps"][0].update(out_cell=-1))
        reject("restored cell", lambda r: r["swaps"][0].update(in_cell=r["swaps"][0]["out_cell"]))
        reject("false peak", lambda r: r["swaps"][0].update(peak=0))
        reject("false compliance", lambda r: r["swaps"][0].update(compliance=0))
        reject("residual", lambda r: r["swaps"][0].update(residual=1e-3))
    return len(rejected)


def matrix_case(kind, budget, radius):
    problem = sweep.problem(kind, budget, radius)
    study = sweep.batch(problem, "study")
    require("error" not in study, "reference study failed")
    index = cuts.verify(study)["recommended"]
    repair = index < 0
    if repair:
        index = min((c["cells"], i) for i, c in enumerate(study["cuts"])
                    if c.get("result") is not None)[1]
    seed = study["cuts"][index]
    record = dict(repair=repair, threshold=seed["threshold"], initial_cells=seed["cells"])
    r = sweep.batch(problem, "refine")
    if "error" in r:
        return dict(**record, state="solver_error", error=r["error"])
    require(r["density"] == study["density"] and r["source_iteration"] == study["source_iteration"]
            and r["threshold"] == seed["threshold"] and r["initial"] == seed["solid"]
            and r["limit"] == 6, "wrong default starting cut")
    metrics = verify(r)
    fields = ("cells", "removed", "swaps", "start_peak", "feasible_peak", "finish_peak",
              "peak_drop_pct")
    return dict(**record, state="improved" if metrics["swaps"] else "unchanged",
                direct_residual=metrics["maxima"]["direct_residual"],
                **{name: metrics[name] for name in fields})


def matrix():
    rows = []
    for kind, budget, radius in sweep.MATRIX:
        try:
            result = matrix_case(kind, budget, radius)
        except (OSError, subprocess.TimeoutExpired, ValueError, KeyError, TypeError,
                ArithmeticError, IndexError, RuntimeError) as exc:
            result = dict(state="audit_error", error=str(exc))
        rows.append(dict(kind=kind, budget=budget, radius=radius, **result))
    counts = Counter(row["state"] for row in rows)
    valid = [r for r in rows if r["state"] in ("improved", "unchanged")]
    summary = dict(grid=[sweep.NX, sweep.NY], total=len(rows), counts=counts, verified=len(valid),
                   repaired=sum(r["repair"] for r in valid), swaps=sum(r["swaps"] for r in valid),
                   removed=sum(r["removed"] for r in valid),
                   max_direct_residual=max((r["direct_residual"] for r in valid), default=None),
                   comparison="finish vs first feasible layout at equal volume, zeros included",
                   median_drop_pct=median(r["peak_drop_pct"] for r in valid) if valid else None)
    print('{"summary": ' + json.dumps(summary, allow_nan=False) + ',\n "cases": [')
    print(",\n".join("  " + json.dumps(row, allow_nan=False) for row in rows))
    print("]}")
    if counts["audit_error"] or counts["solver_error"]:
        raise SystemExit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", nargs="?", type=Path)
    parser.add_argument("--svg", type=Path, help="verify the final SVG cell by cell")
    parser.add_argument("--mutate", action="store_true", help="reject altered reports")
    parser.add_argument("--matrix", action="store_true", help="rerun the prespecified 27 cases")
    args = parser.parse_args()
    if args.matrix:
        if args.report or args.svg or args.mutate:
            parser.error("--matrix cannot be combined with a report, --svg or --mutate")
        matrix()
    elif not args.report:
        parser.error("provide a report or --matrix")
    else:
        try:
            report = json.loads(args.report.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
            svg = args.svg.read_text(encoding="utf-8") if args.svg else None
            with np.errstate(all="raise", under="ignore"):
                result = verify(report, svg)
                if args.mutate:
                    result["mutations_rejected"] = mutations(report)
                print(json.dumps(result, allow_nan=False))
        except (OSError, ValueError, KeyError, TypeError, RuntimeError, IndexError,
                ArithmeticError, ET.ParseError) as exc:
            parser.exit(1, f"{args.report}: {exc}\n")
