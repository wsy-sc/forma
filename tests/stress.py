"""Reconstruct a solid stress map with sparse LU and per-cell singular values.

For each cell, the peak over the unit coefficient sphere equals the largest
singular value of the stress operator in the plane-stress von Mises metric.
The critical combination and each optional probe get a direct mixed-load solve.
"""
import argparse
from copy import deepcopy
import json
from pathlib import Path

from cuts import Study
from snapshot import element, finite, material_bounds, require, unique_fields, vector
import numpy as np
from scipy.sparse.linalg import splu


METRIC = np.array([[1., -0.5, 0.], [-0.5, 1., 0.], [0., 0., 3.]])
ROOT = np.linalg.cholesky(METRIC).T


def fields(obj, names):
    require(isinstance(obj, dict) and set(obj) == set(names.split()), "unexpected or missing fields")


def number(obj, name):
    value = obj[name]
    require(finite(value), f"invalid {name}")
    return value


class Stress(Study):
    """Reuse the independent Q4 assembly and all checks on the baseline."""

    def __init__(self, report):
        fields(report, "problem solid base work tensors max_stress directions critical_cell "
               "critical_peak critical_residual critical_compliance eigen_residual critical_displacement")
        self.init_solid(report, report["base"])

    def init_solid(self, report, base):
        p = report["problem"]
        fields(p, "nx ny fixed loads budget radius mask")
        fields(base, "compliance energy residual envelope mixed_residual mixed_displacement "
               "cases displacements stress")
        fields(base["envelope"], "compliance coefficients eigen_residual upper")
        nx, ny = p["nx"], p["ny"]
        require(type(nx) is int and type(ny) is int and 2 <= nx <= 240 and 2 <= ny <= 120
                and nx*ny <= 12000 and min(nx, ny) <= 72, "invalid mesh")
        self.nx, self.ny, self.n = nx, ny, nx*ny
        nd = 2*(nx+1)*(ny+1)
        self.fixed = vector(p, "fixed", nd, lambda x: type(x) is bool, bool)
        loads = p["loads"]
        require(isinstance(loads, list) and 1 <= len(loads) <= 8, "invalid load count")
        for load in loads:
            fields(load, "force weight")
            require(number(load, "weight") > 0, "nonpositive weight")
        self.weights = np.array([l["weight"] for l in loads])
        self.f = np.column_stack([vector(l, "force", nd) for l in loads])
        self.norm = np.linalg.norm(self.f[~self.fixed], axis=0)
        require((self.norm > 0).all(), "load without a free force component")
        self.ke, self.center = element()
        tl = np.arange(self.n) + np.arange(self.n)//nx
        self.nodes = tl[:, None] + [0, 1, nx+2, nx+1]
        self.dofs = (2*self.nodes[:, :, None] + [0, 1]).reshape(-1, 8)
        budget, radius = number(p, "budget"), number(p, "radius")
        require(0 < budget <= 1 and 1 <= radius <= 5, "invalid budget or radius")
        mask = vector(p, "mask", self.n, lambda x: type(x) is int and 0 <= x <= 2, int)
        lower, _ = material_bounds(mask.reshape(ny, nx), radius)
        self.solid = solid = vector(report, "solid", self.n, lambda x: type(x) is bool, bool)
        require(not solid[mask == 1].any() and solid[mask == 2].all(), "violated mask")
        require(lower.mean() <= budget+1e-9 and solid.sum() <= self.n*budget+1e-9, "over budget")
        require(self.invalid(solid) is None, "invalid binary geometry")
        self.maxima = {}
        self.solve(solid.astype(float), base)

    def envelope(self, result, k, free, u, exported):
        # Study.solve calls this hook with the actual sparse system. Test
        # baseline compliance and its worst combination before using the basis.
        super().envelope(result, k, free, u, exported)
        self.free, self.u, self.exported = free, u, exported
        self.k = k[free][:, free]
        self.lu = splu(self.k)

    def components(self, u):
        out = self.center @ u[self.dofs]
        out[~self.solid] = 0.
        return out

    def spectrum(self, r):
        m = self.f.shape[1]
        work = vector(r, "work", m*m).reshape(m, m)
        require(np.array_equal(work, work.T), "asymmetric work matrix")
        for label, displacement, tol in (("lu", self.u, 1e-7), ("export", self.exported, 1e-10)):
            g = self.f.T @ displacement
            d = np.sqrt(g.diagonal())
            self.gate("work_"+label+"_rel", np.max(abs(work-(g+g.T)/2) / d[:, None] / d), tol)

        require(isinstance(r["tensors"], list) and len(r["tensors"]) == m, "invalid tensor count")
        tensors = np.column_stack([vector({"t": t}, "t", 3*self.n)
                                   for t in r["tensors"]]).reshape(self.n, 3, m)
        peak = vector(r, "max_stress", self.n)
        axes = vector(r, "directions", self.n*m).reshape(self.n, m)
        require((peak >= 0).all() and peak.max() > 0, "invalid stress peaks")
        require(not tensors[~self.solid].any() and not peak[~self.solid].any(), "nonzero void response")
        base_peak = np.asarray(r["base"]["stress"])
        require((base_peak >= 0).all() and (peak >= base_peak*(1-1e-10)).all(),
                "stress below individual case maximum")
        require(not axes[peak == 0].any() and not tensors[peak == 0].any(), "invalid zero-stress cell")

        # Absolute errors avoid magnifying solver roundoff on unloaded cells.
        independent = self.components(self.u)
        self.gate("tensor_lu_abs", abs(tensors-independent).max(), 1e-7)
        self.gate("tensor_export_abs", abs(tensors-self.components(self.exported)).max(), 1e-9)
        reference = ROOT @ independent
        sigma = np.linalg.svd(reference, compute_uv=False)[:, 0]
        self.gate("peak_lu_abs", abs(peak-sigma).max(), 1e-7)
        attained = np.linalg.norm((reference @ axes[:, :, None])[:, :, 0], axis=1)
        self.gate("direction_lu_abs", abs(attained-sigma).max(), 1e-7)

        # Check the local eigenproblem on the reported tensors at each
        # cell's own scale. A small eigen residual alone also admits minima.
        active = peak > 0
        a = axes[active]
        self.gate("direction_norm_abs", abs(np.linalg.norm(a, axis=1)-1).max(), 1e-10)
        require((a[np.arange(len(a)), np.argmax(abs(a), axis=1)] > 0).all(),
                "noncanonical local coefficient sign")
        scaled = tensors[active] / peak[active, None, None]
        singular = np.linalg.svd(ROOT @ scaled, compute_uv=False)[:, 0]
        self.gate("peak_svd_rel", abs(singular-1).max(), 1e-10)
        gram = scaled.transpose(0, 2, 1) @ METRIC @ scaled
        residual = np.linalg.norm((gram @ a[:, :, None])[:, :, 0]-a, axis=1).max()
        reported = number(r, "eigen_residual")
        require(0 <= reported <= 1e-10, "invalid local eigen residual")
        self.gate("local_eigen_residual", residual, 1e-10)
        self.gate("local_eigen_gap", abs(residual-reported), 1e-12)

        cell = r["critical_cell"]
        require(type(cell) is int and cell == np.argmax(peak), "wrong critical cell")
        require(number(r, "critical_peak") == peak[cell], "wrong critical peak")
        self.gate("critical_peak_lu_rel", abs(peak[cell]/sigma.max()-1), 1e-7)
        self.peak = peak
        return axes[cell]

    def response(self, row, critical=None):
        kind = "critical" if critical is not None else "probe"
        prefix = kind+"_" if critical is not None else ""
        nd, m = self.f.shape
        if critical is None:
            fields(row, "coefficients compliance energy stress displacement residual")
            a = vector(row, "coefficients", m)
            self.gate("probe_norm2_abs", abs(a @ a-1), 1e-10)
        else:
            a = critical
        # Factorization is shared, RHS is formed before solving. This also
        # checks probes far from either of the two maximizing directions.
        f = self.f[self.free] @ a
        norm = np.linalg.norm(f)
        require(norm > 0, "combination has no free force")
        u = np.zeros(nd)
        u[self.free] = self.lu.solve(f)
        work = f @ u[self.free]
        require(work > 0, "nonpositive compliance")
        self.gate(kind+"_lu_residual", np.linalg.norm(self.k @ u[self.free]-f)/norm)
        v = vector(row, prefix+"displacement", nd)
        self.gate(kind+"_fixed_abs", abs(v[~self.free]).max(), 1e-12)
        self.gate(kind+"_displacement_rel", np.linalg.norm(v-u)/np.linalg.norm(u), 2e-6)
        self.gate(kind+"_sum_rel", np.linalg.norm(v-self.exported @ a)/np.linalg.norm(u), 1e-8)
        internal = self.k @ v[self.free]
        residual = np.linalg.norm(internal-f)/norm
        claimed = number(row, prefix+"residual")
        require(0 <= claimed <= 1e-8, "reported residual outside tolerance")
        self.gate(kind+"_free_residual", residual)
        self.gate(kind+"_residual_gap", abs(claimed-residual), 1e-9)
        c = number(row, prefix+"compliance")
        require(c > 0, "invalid reported compliance")
        self.gate(kind+"_compliance_rel", abs(c/work-1), 1e-7)
        self.gate(kind+"_work_rel", abs(f @ v[self.free]/c-1), 1e-10)
        self.gate(kind+"_energy_rel", abs(internal @ v[self.free]/c-1), 1e-7)
        stress = np.linalg.norm((ROOT @ self.components(u[:, None]))[:, :, 0], axis=1)
        self.gate(kind+"_excess_abs", np.max(stress-self.peak, initial=0.), 1e-7)
        if critical is not None:
            self.gate("critical_attained_rel", abs(stress[row["critical_cell"]]/self.peak.max()-1), 1e-7)
        else:
            self.gate("probe_energy_lu_rel", abs(number(row, "energy")/work-1), 1e-7)
            self.gate("probe_energy_gap", abs(row["energy"]/c-1), 1e-7)
            supplied = vector(row, "stress", self.n)
            require((supplied >= 0).all() and not supplied[~self.solid].any(), "invalid probe stress")
            self.gate("probe_stress_abs", abs(supplied-stress).max(), 1e-7)


def verify(report, probes=None):
    audit = Stress(report)
    critical = audit.spectrum(report)
    audit.response(report, critical)
    if probes is not None:
        require(isinstance(probes, list) and len(probes) > 0, "empty probe sequence")
        for row in probes:
            audit.response(row)
    return dict(nx=audit.nx, ny=audit.ny, loads=audit.f.shape[1], cells=int(audit.solid.sum()),
                critical_cell=report["critical_cell"], critical_peak=report["critical_peak"],
                critical_compliance=report["critical_compliance"], coefficients=critical.tolist(),
                probes=len(probes) if probes is not None else 0, maxima=audit.maxima)


def mutations(report, probes=None):
    # Change a single item per check so an earlier validation failure
    # cannot hide an ineffective gate further down the verification path.
    cell, m = report["critical_cell"], len(report["problem"]["loads"])
    axis = np.asarray(report["directions"]).reshape(-1, m)[cell]
    i = int(np.argmax(abs(axis)))
    j = int(np.argmax(abs(np.asarray(report["critical_displacement"]))))
    sample = probes[:1] if probes is not None else None
    rejected = 0

    def reject(path, value, probe=False):
        nonlocal rejected
        r, p = (report, deepcopy(sample)) if probe else (deepcopy(report), sample)
        obj = p[0] if probe else r
        for key in path[:-1]:
            obj = obj[key]
        obj[path[-1]] = value
        try:
            verify(r, p)
        except ValueError:
            rejected += 1
            return
        raise ValueError(f"mutation accepted at {path}")

    reject(("problem", "mask", cell), 1)
    reject(("problem", "budget"), sum(report["solid"])/(2*len(report["solid"])))
    reject(("solid", cell), 1)
    reject(("base", "mixed_residual"), 0.1)
    reject(("work", 0), 0)
    reject(("tensors", i, 3*cell), report["tensors"][i][3*cell]+1)
    reject(("max_stress", cell), 0)
    reject(("directions", m*cell+i), axis[i]*2)
    reject(("eigen_residual",), 0.1)
    reject(("critical_cell",), (cell+1) % len(report["solid"]))
    reject(("critical_peak",), report["critical_peak"]*1.05)
    reject(("critical_residual",), -1)
    reject(("critical_displacement", j), 0.)
    reject(("critical_compliance",), 0.)
    if m > 1:
        # Even a normalized axis with a small eigen residual can be wrong.
        tensor = np.asarray(report["tensors"]).reshape(m, -1, 3)[:, cell, :].T
        values, vectors = np.linalg.eigh(tensor.T @ METRIC @ tensor)
        if values[0] < values[-1]*(1-1e-6):
            wrong = vectors[:, 0]
            wrong *= np.sign(wrong[np.argmax(abs(wrong))])
            dirs = np.asarray(report["directions"], dtype=float).reshape(-1, m)
            dirs[cell] = wrong
            reject(("directions",), dirs.ravel().tolist())
    if sample:
        reject(("coefficients",), [0.]*m, True)
        reject(("compliance",), 0., True)
        reject(("energy",), 0., True)
        reject(("residual",), 0.1, True)
        reject(("stress", cell), sample[0]["stress"][cell]+1, True)
        index = int(np.argmax(abs(np.asarray(sample[0]["displacement"]))))
        reject(("displacement", index), 0., True)
    return rejected


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--probes", type=Path, help="JSON array of additional mixed-load responses")
    parser.add_argument("--mutate", action="store_true", help="reject intentionally altered reports")
    args = parser.parse_args()
    try:
        report = json.loads(args.report.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
        probes = None
        if args.probes:
            probes = json.loads(args.probes.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
        with np.errstate(all="raise", under="ignore"):
            result = verify(report, probes)
            if args.mutate:
                result["mutations_rejected"] = mutations(report, probes)
            print(json.dumps(result, allow_nan=False))
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, ArithmeticError,
            IndexError, np.linalg.LinAlgError) as exc:
        parser.exit(1, f"{args.report}: {exc}\n")
