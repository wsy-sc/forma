"""Audit a binary reinforcement path using fresh sparse factorizations, without low-rank updates."""
import argparse
import json
import xml.etree.ElementTree as ET
from copy import deepcopy
from pathlib import Path

from cuts import Study, scan_svg
from snapshot import element, finite, material_bounds, require, unique_fields, vector
import numpy as np
from scipy.ndimage import binary_dilation, label
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu


def number(obj, key):
    v = obj[key]
    require(finite(v), f"invalid {key}")
    return v


def winner(indices, scores, peak):
    """The first near-maximizer must itself clear the improvement floor."""
    if not len(indices):
        return None
    tol = 1e-10 * peak
    winners = np.flatnonzero((scores > tol) & (scores >= scores.max() - tol))
    return int(indices[winners[0]]) if len(winners) else None


class Reinforcement(Study):
    """Reuse snapshot checks for full results. The path uses only binary Q4 cells."""

    def __init__(self, report, *, allow_over_budget_start=False):
        p = report["problem"]
        nx, ny = p["nx"], p["ny"]
        require(type(nx) is int and type(ny) is int and 2 <= nx <= 240 and 2 <= ny <= 120
                and nx*ny <= 12000 and min(nx, ny) <= 72, "invalid mesh")
        self.nx, self.ny, self.n = nx, ny, nx*ny
        nd = 2*(nx+1)*(ny+1)
        self.fixed = vector(p, "fixed", nd, lambda x: type(x) is bool, bool)
        loads = p["loads"]
        require(1 <= len(loads) <= 8 and all(number(l, "weight") > 0 for l in loads),
                "invalid loads")
        self.weights = np.array([l["weight"] for l in loads])
        self.f = np.column_stack([vector(l, "force", nd) for l in loads])
        self.norm = np.linalg.norm(self.f[~self.fixed], axis=0)
        require((self.norm > 0).all(), "no force on a free DOF")
        self.ke, self.center = element()
        tl = np.arange(self.n) + np.arange(self.n)//nx
        self.nodes = tl[:, None] + [0, 1, nx+2, nx+1]
        self.dofs = (2*self.nodes[:, :, None] + [0, 1]).reshape(-1, 8)
        self.rows = np.repeat(self.dofs, 8, axis=1)
        self.cols = np.tile(self.dofs, (1, 8))
        self.maxima = {}
        self.solves = 0
        self.mask = vector(p, "mask", self.n, lambda x: type(x) is int and 0 <= x <= 2, int)
        self.rho = rho = vector(report, "density", self.n)
        budget, threshold = number(p, "budget"), number(report, "threshold")
        require(0 < budget <= 1 and 0 < threshold <= 1 and 1 <= number(p, "radius") <= 5,
                "invalid budget, threshold or filter radius")
        require(type(report["source_iteration"]) is int and report["source_iteration"] >= 0,
                "invalid source iteration")
        require((rho[self.mask == 1] == 0).all() and (rho[self.mask == 2] == 1).all(),
                "source mask violated")
        require(rho.min() >= 0 and rho.max() <= 1 and rho.mean() <= budget+1e-9,
                "invalid source material")
        lower, _ = material_bounds(self.mask.reshape(ny, nx), p["radius"])
        require(lower.mean() <= budget+1e-9, "fixed material exceeds source budget")
        require(self.invalid(rho > 1e-3, source=True) is None, "disconnected source load")
        self.capacity = int(budget*self.n+1e-9)
        self.initial = vector(report, "initial", self.n, lambda x: type(x) is bool, bool)
        require(np.array_equal(self.initial, rho >= threshold), "incorrect initial mask")
        # Refinement may start a pruning pass above budget. Reinforcement
        # always enters through the default, strict path.
        if not allow_over_budget_start:
            require(self.initial.sum() <= self.capacity, "initial cut over budget")
        require(self.invalid(self.initial) is None, "unstable initial cut")

    def eligible(self, solid):
        filled = solid.reshape(self.ny, self.nx)
        candidates = binary_dilation(filled) & ~filled & (self.mask.reshape(filled.shape) == 0)
        # A corner is harmless if the same body is also an edge neighbor.
        # A new square can join multiple anchored bodies along their edges.
        labels, count = label(filled)
        if count > 1:
            for tag in range(1, count+1):
                body = labels == tag
                diagonal = binary_dilation(body, structure=np.ones((3, 3)))
                candidates &= ~diagonal | binary_dilation(body)
        return np.flatnonzero(candidates)

    def direct(self, solid):
        # Only active, unconstrained equations. No E_min in the cut, including
        # the newly exposed nodes of an added cell. Each call factors afresh.
        dofs = self.dofs[solid]
        free = np.zeros(self.fixed.shape, dtype=bool)
        free[dofs] = True
        free &= ~self.fixed
        idx = self.rows[solid].ravel(), self.cols[solid].ravel()
        k = coo_matrix((np.tile(self.ke.ravel(), len(dofs)), idx),
                       shape=(len(free), len(free))).tocsc()[free][:, free]
        f = self.f[free]
        u = splu(k).solve(f)
        self.solves += 1
        work = f.T @ u
        weighted = float(self.weights @ work.diagonal())
        values, axes = np.linalg.eigh(0.5*(work + work.T))
        peak, a = float(values[-1]), axes[:, -1]
        require(peak > 0 and weighted > 0, "nonpositive independent compliance")
        residual = np.linalg.norm(k @ u-f, axis=0) / self.norm
        force = f @ a
        require(np.linalg.norm(force) > 0, "no force in worst combination")
        mixed = np.linalg.norm(k @ (u @ a)-force)/np.linalg.norm(force)
        self.gate("direct_residual", max(float(residual.max()), float(mixed)))
        return weighted, peak

    def full(self, solid, result):
        require(isinstance(result, dict), "missing full cut solution")
        self.solve(solid.astype(float), result)
        self.solves += 1  # Study.solve separately checks all exported fields.
        return self.direct(solid)

    def trial(self, solid, cell):
        trial = solid.copy()
        trial[cell] = True
        return self.direct(trial)

    def step(self, solid, row, peak, prior, exhaustive):
        cells = self.eligible(solid)
        gains = vector(row, "gains", self.n)
        require(np.all((gains == -1) | ((gains >= 0) & (gains <= prior))),
                "invalid gain or sentinel")
        require(np.array_equal(np.flatnonzero(gains >= 0), cells), "incorrect eligible cells")
        cell = row["cell"]
        require(type(cell) is int and cell == winner(cells, gains[cells], prior),
                "incorrect greedy cell")
        predicted = number(row, "predicted")
        self.gate("prediction_identity_rel", abs(prior-gains[cell]-predicted)/prior, 1e-10)
        tested = cells if exhaustive else [cell]
        scores = []
        for i in tested:
            weighted, after = self.trial(solid, i)
            gain = peak-after
            self.gate("increase_rel", max(0., -gain/peak), 1e-7)
            self.gate("gain_over_peak", abs(gain-gains[i])/peak, 1e-8)
            self.gate("candidate_prediction_rel", abs((prior-gains[i])/after-1), 1e-8)
            self.maxima["gain_abs"] = max(self.maxima.get("gain_abs", 0.), float(abs(gain-gains[i])))
            scores.append(max(0., gain))
            if i == cell:
                chosen = weighted, after
        require(winner(tested, np.asarray(scores), peak) == cell, "direct LU disagrees with greedy choice")
        weighted, after = chosen
        self.gate("step_weighted_rel", abs(number(row, "compliance")/weighted-1), 1e-7)
        self.gate("step_peak_rel", abs(number(row, "peak")/after-1), 1e-7)
        self.gate("prediction_rel", abs(predicted/after-1), 1e-8)
        # Intermediate displacements are not exported. Bound both residuals
        # separately, without claiming to reproduce the original rounding.
        residual = number(row, "residual")
        require(residual >= 0, "negative step residual")
        self.gate("step_reported_residual", residual)
        solid[cell] = True
        return after, len(cells), len(tested)

    def baseline(self, report, count):
        cells = report["baseline_cells"]
        require(isinstance(cells, list) and all(type(i) is int for i in cells), "invalid baseline path")
        solid, expected = self.initial.copy(), []
        for _ in range(count):
            legal = self.eligible(solid)
            if not len(legal):
                break
            cell = int(legal[np.argmax(self.rho[legal])])
            solid[cell] = True
            expected.append(cell)
        require(cells == expected, "incorrect density-first path")
        if len(cells) < count:
            require(report.get("baseline") is None, "incomplete baseline marked as complete")
            return None
        return self.full(solid, report["baseline"])[1]


def verify(report, exhaustive=False, svg=None):
    audit = Reinforcement(report)
    steps, limit = report["steps"], report["limit"]
    require(type(limit) is int and 1 <= limit <= 64 and isinstance(steps, list)
            and len(steps) <= limit, "invalid step count")
    solid = audit.initial.copy()
    require(solid.sum()+len(steps) <= audit.capacity, "reinforcement over budget")
    _, peak = audit.full(solid, report["start"])
    start = peak
    prior = report["start"]["envelope"]["compliance"]
    candidates = tested = terminal = 0
    for i, row in enumerate(steps, 1):
        try:
            peak, n, done = audit.step(solid, row, peak, prior, exhaustive)
        except (ValueError, RuntimeError, KeyError) as exc:
            raise ValueError(f"step {i}: {exc}") from exc
        candidates += n
        tested += done
        prior = row["peak"]
    if len(steps) < limit and solid.sum() < audit.capacity:
        legal = audit.eligible(solid)
        scores = np.array([max(0., peak-audit.trial(solid, i)[1]) for i in legal])
        terminal = len(legal)
        require(winner(legal, scores, peak) is None, "premature stop with useful cells remaining")
    finish = report["finish"]
    weighted, final = audit.full(solid, finish)
    audit.gate("last_peak_rel", abs(prior/finish["envelope"]["compliance"]-1), 1e-10)
    if steps:
        audit.gate("last_case_rel", abs(steps[-1]["compliance"]/finish["compliance"]-1), 1e-10)
        r = max(finish["residual"], finish["mixed_residual"])
        audit.gate("last_residual_gap", abs(steps[-1]["residual"]-r), 1e-12)
    baseline = audit.baseline(report, len(steps))
    if svg is not None:
        scan_svg(svg, audit.nx, audit.ny, solid.tolist())
    return dict(nx=audit.nx, ny=audit.ny, steps=len(steps), cells=int(solid.sum()),
                budget_cells=audit.capacity, start_peak=start, finish_peak=final,
                finish_weighted=weighted, baseline_peak=baseline, exhaustive=exhaustive,
                candidates=candidates, candidates_solved=tested, terminal_solved=terminal,
                direct_factorizations=audit.solves, svg_checked=svg is not None, maxima=audit.maxima)


def mutations(report):
    rejected = []

    def reject(name, edit, exhaustive=False):
        sample = deepcopy(report)
        edit(sample)
        try:
            verify(sample, exhaustive)
        except ValueError:
            rejected.append(name)
        else:
            raise ValueError(f"mutation accepted: {name}")

    reject("zero limit", lambda r: r.update(limit=0))
    reject("material budget", lambda r: r["problem"].update(budget=1e-12))
    reject("threshold", lambda r: r["initial"].__setitem__(0, not r["initial"][0]))
    reject("initial peak", lambda r: r["start"]["envelope"].update(compliance=-1))
    reject("final load", lambda r: r["finish"].update(compliance=-1))
    reject("mixed displacement", lambda r: r["finish"].update(
        mixed_displacement=[0]*len(r["problem"]["fixed"]), mixed_residual=0))
    reject("baseline path", lambda r: r["baseline_cells"].append(-1))
    if report.get("baseline") is not None:
        reject("baseline peak", lambda r: r["baseline"].update(
            envelope=r["baseline"]["envelope"] | {"compliance": -1}))
    if report["steps"]:
        first = report["steps"][0]
        cell = first["cell"]
        def lock_cell(r):
            r["problem"]["mask"][cell] = 1
            r["density"][cell] = 0

        reject("forbidden cell", lock_cell)
        reject("greedy choice", lambda r: r["steps"][0].update(cell=-1))
        reject("missing gain", lambda r: r["steps"][0]["gains"].__setitem__(cell, -1))
        reject("false prediction", lambda r: r["steps"][0].update(predicted=first["predicted"]*1.2))
        reject("actual peak", lambda r: r["steps"][0].update(peak=first["peak"]*1.2))
        reject("step residual", lambda r: r["steps"][0].update(residual=1e-4))
        reject("early termination", lambda r: r.update(steps=[], finish=r["start"],
                                                        baseline_cells=[], baseline=r["start"]))
        # An unchosen score can be wrong even if it does not change the path.
        other = next((i for i, v in enumerate(first["gains"]) if i != cell and v >= 0), None)
        gain = first["gains"][cell]
        if other is not None and gain > 1e-7*report["start"]["envelope"]["compliance"]:
            value = 0.25*gain if first["gains"][other] > 0.5*gain else 0.75*gain
            reject("unchosen gain", lambda r: r["steps"][0]["gains"].__setitem__(other, value), True)
    return rejected


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--svg", type=Path, help="check exact final cell coverage")
    parser.add_argument("--exhaustive", action="store_true", help="factor every legal trial")
    parser.add_argument("--mutate", action="store_true", help="check that forged reports fail")
    args = parser.parse_args()
    try:
        data = json.loads(args.report.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
        svg = args.svg.read_text(encoding="utf-8") if args.svg else None
        with np.errstate(all="raise", under="ignore"):
            summary = verify(data, args.exhaustive, svg)
            if args.mutate:
                summary["mutations_rejected"] = len(mutations(data))
            print(json.dumps(summary, allow_nan=False))
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, ArithmeticError, ET.ParseError) as exc:
        parser.exit(1, f"{args.report}: {exc}\n")
