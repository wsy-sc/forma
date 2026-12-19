"""Re-solve a Forma threshold study and optionally rasterize one exact cut SVG."""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from copy import deepcopy
from pathlib import Path

from snapshot import element, finite, material_bounds, require, unique_fields, vector
import numpy as np
from scipy.ndimage import label
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu


class Study:
    def __init__(self, report):
        p = report["problem"]
        nx, ny = p["nx"], p["ny"]
        require(type(nx) is int and type(ny) is int and 2 <= nx <= 240 and 2 <= ny <= 120
                and nx*ny <= 12000 and min(nx, ny) <= 72, "invalid mesh")
        self.nx, self.ny, self.n = nx, ny, nx*ny
        nd = 2*(nx+1)*(ny+1)
        self.fixed = vector(p, "fixed", nd, lambda x: type(x) is bool, bool)
        loads = p["loads"]
        require(1 <= len(loads) <= 8 and all(finite(l["weight"]) and l["weight"] > 0
                for l in loads), "invalid load weights")
        self.weights = np.array([l["weight"] for l in loads])
        self.f = np.column_stack([vector(l, "force", nd) for l in loads])
        self.norm = np.linalg.norm(self.f[~self.fixed], axis=0)
        require((self.norm > 0).all(), "load without free component")
        self.ke, self.center = element()
        tl = np.arange(self.n) + np.arange(self.n)//nx
        self.nodes = tl[:, None] + [0, 1, nx+2, nx+1]
        self.dofs = (2*self.nodes[:, :, None] + [0, 1]).reshape(-1, 8)
        self.budget = p["budget"]
        radius = p["radius"]
        require(finite(self.budget) and 0 < self.budget <= 1 and finite(radius)
                and 1 <= radius <= 5, "invalid budget or radius")
        mask = vector(p, "mask", self.n, lambda x: type(x) is int and 0 <= x <= 2, int)
        rho = self.rho = vector(report, "density", self.n)
        lo, _ = material_bounds(mask.reshape(ny, nx), radius)
        require((rho[mask == 1] == 0).all() and (rho[mask == 2] == 1).all(), "violated mask")
        # Iteration zero may be an externally supplied physical field.
        require(((rho >= 0) & (rho <= 1)).all(), "invalid source density")
        require(max(lo.mean(), rho.mean()) <= self.budget+1e-9, "source over budget")
        require(self.invalid(rho > 1e-3, source=True) is None, "disconnected source load")
        require(type(report["source_iteration"]) is int and report["source_iteration"] >= 0,
                "invalid source iteration")
        self.maxima, self.reasons = {}, {}
        v, c = report["source_volume"], report["source_compliance"]
        require(finite(v) and finite(c), "invalid source metrics")
        self.gate("source_volume_abs", abs(rho.mean()-v), 1e-10)
        # Only this source solve includes a residual void stiffness.
        self.source = self.solve(1e-9 + (1-1e-9)*rho**3)
        self.gate("source_compliance_rel", abs(c/self.source-1), 1e-7)

    def gate(self, key, value, limit=1e-8):
        require(np.isfinite(value) and value <= limit, f"{key}={value:.6g} exceeds {limit:g}")
        self.maxima[key] = max(self.maxima.get(key, 0.), float(value))

    def invalid(self, solid, source=False):
        # The continuous source checks connectivity of loaded nodes only.
        # Exact cuts require every edge-connected body to be fully anchored.
        structure = np.ones((3, 3)) if source else None
        components, count = label(solid.reshape(self.ny, self.nx), structure)
        if not count:
            return "empty"
        seen = np.zeros(self.fixed.size//2, dtype=bool)
        groups = [np.unique(self.nodes[components.ravel() == i]) for i in range(1, count+1)]
        for nodes in groups:
            if seen[nodes].any():
                return "point contact"
            seen[nodes] = True
        loaded = self.f.reshape(len(seen), -1).any(axis=1)
        for nodes in groups:
            if source and not loaded[nodes].any():
                continue
            # Restrict the three exact rigid-body modes to the prescribed DOFs.
            y, x = np.divmod(nodes, self.nx+1)
            rigid = np.zeros((len(nodes), 2, 3))
            rigid[:, 0, 0] = rigid[:, 1, 1] = 1
            rigid[:, 0, 2], rigid[:, 1, 2] = -y, x
            rows = rigid[self.fixed.reshape(-1, 2)[nodes]]
            if len(rows) < 3 or np.linalg.matrix_rank(rows) != 3:
                return "unanchored"
        if self.fixed[np.repeat(seen, 2)].all():
            return "constrained"
        if loaded[~seen].any():
            return "inactive"
        return None

    def envelope(self, result, k, free, u, exported):
        """Check the unweighted load ball. A multiple top eigenvalue has no unique vector."""
        env = result["envelope"]
        c, upper = env["compliance"], env["upper"]
        require(finite(c) and c > 0 and finite(upper) and upper >= c, "invalid load envelope")
        a = vector(env, "coefficients", self.f.shape[1])
        self.gate("coefficient_norm_abs", abs(np.linalg.norm(a)-1), 1e-10)
        require(a[np.argmax(abs(a))] > 0, "noncanonical coefficient sign")
        for key, value, limit in (("reported_eigen_residual", env["eigen_residual"], 1e-10),
                                  ("reported_mixed_residual", result["mixed_residual"], 1e-8)):
            require(finite(value) and value >= 0, f"invalid {key}")
            self.gate(key, value, limit)

        # Check the FE solution and the small eigensolve independently. A bound
        # on the exported Gram matrix need not enclose a different LU solve.
        work = self.f.T @ exported
        scale = np.sqrt(work.diagonal())
        require((scale > 0).all(), "nonpositive case work")
        corr = work / scale[:, None] / scale[None, :]
        self.gate("reciprocity", np.max(abs(corr-corr.T)), 1e-10)
        self.gate("negative_spectrum", max(0., -np.linalg.eigvalsh((corr+corr.T)/2)[0]), 1e-10)
        g = 0.5*work + 0.5*work.T
        independent = self.f.T @ u
        independent = 0.5*independent + 0.5*independent.T
        target = np.linalg.eigvalsh(independent)[-1]
        actual = np.linalg.eigvalsh(g)[-1]
        require(target > 0 and actual > 0, "nonpositive maximum compliance")
        self.gate("envelope_rel", abs(c/target-1), 1e-7)
        self.gate("eigenvalue_rel", abs(c/actual-1), 1e-10)
        self.gate("upper_lu_rel", abs(upper/target-1), 1e-7)
        self.gate("upper_deficit_rel", max(0., 1-upper/actual), 64*len(a)*np.finfo(float).eps)
        self.gate("upper_gap_rel", abs(upper/actual-1), 1e-12)
        residual = np.linalg.norm(g @ a - c*a)/c
        self.gate("eigen_residual", residual, 1e-10)
        self.gate("eigen_residual_gap", abs(residual-env["eigen_residual"]), 1e-12)
        self.gate("lu_eigen_residual", np.linalg.norm(independent @ a - target*a)/target, 1e-7)

        force, independent_u = self.f @ a, u @ a
        displacement = vector(result, "mixed_displacement", len(force))
        norm, scale = np.linalg.norm(force[free]), np.linalg.norm(independent_u)
        require(norm > 0 and scale > 0, "mixed load has no free response")
        self.gate("mixed_fixed_abs", abs(displacement[~free]).max(), 1e-12)
        self.gate("mixed_sum_rel", np.linalg.norm(displacement-exported @ a)/scale, 1e-10)
        self.gate("mixed_displacement_rel", np.linalg.norm(displacement-independent_u)/scale, 2e-6)
        self.gate("mixed_lu_residual", np.linalg.norm((k @ independent_u-force)[free])/norm)
        internal = k @ displacement
        mixed = np.linalg.norm((internal-force)[free])/norm
        self.gate("mixed_residual", mixed)
        self.gate("mixed_residual_gap", abs(mixed-result["mixed_residual"]), 1e-9)
        self.gate("mixed_work_rel", abs(force @ displacement/c-1), 1e-10)
        self.gate("mixed_energy_rel", abs(internal @ displacement/c-1), 1e-7)

    def solve(self, modulus, result=None):
        # A missing cell contributes neither a matrix entry nor a free DOF.
        dofs = self.dofs[modulus > 0]
        vals = (modulus[modulus > 0, None, None] * self.ke).ravel()
        ij = np.repeat(dofs, 8, axis=1).ravel(), np.tile(dofs, (1, 8)).ravel()
        nd, nl = self.f.shape
        k = coo_matrix((vals, ij), shape=(nd, nd)).tocsc()
        free = np.zeros(nd, dtype=bool)
        free[dofs] = True
        free &= ~self.fixed
        u = np.zeros_like(self.f)
        u[free] = splu(k[free][:, free]).solve(self.f[free])
        ku = k @ u
        self.gate("lu_residual", (np.linalg.norm((ku-self.f)[free], axis=0)/self.norm).max())
        cases = (self.f * u).sum(axis=0)
        require((cases > 0).all(), "nonpositive independent compliance")
        c = float(self.weights @ cases)
        if result is None:
            return c
        for name in ("energy", "compliance", "residual"):
            require(finite(result[name]), f"invalid {name}")
        require(result["residual"] >= 0, "negative residual")
        self.gate("reported_residual", result["residual"])
        self.gate("case_rel", np.max(abs(vector(result, "cases", nl)/cases-1)), 1e-7)
        self.gate("compliance_rel", abs(result["compliance"]/c-1), 1e-7)
        energy = self.weights @ (u*ku).sum(axis=0)
        self.gate("energy_rel", abs(result["energy"]/energy-1), 1e-7)
        fields = result["displacements"]
        require(isinstance(fields, list) and len(fields) == nl, "missing displacement field")
        v = np.column_stack([vector({"u": field}, "u", nd) for field in fields])
        self.gate("fixed_abs", abs(v[~free]).max(), 1e-12)
        self.gate("displacement_rel", (np.linalg.norm(v-u, axis=0)/np.linalg.norm(u, axis=0)).max(), 2e-6)
        self.gate("free_residual", (np.linalg.norm((k@v-self.f)[free], axis=0)/self.norm).max())
        self.envelope(result, k, free, u, v)
        sx, sy, tau = np.einsum("ij,ejk->iek", self.center, u[self.dofs])
        stress = modulus * np.sqrt(sx*sx-sx*sy+sy*sy+3*tau*tau).max(axis=1)
        self.gate("stress_abs", np.max(abs(vector(result, "stress", self.n)-stress)), 1e-7)
        return c

    def candidate(self, cut):
        t = cut["threshold"]
        require(finite(t) and 0 < t <= 1, "invalid threshold")
        solid = vector(cut, "solid", self.n, lambda x: type(x) is bool, bool)
        require(np.array_equal(solid, self.rho >= t), "incorrect threshold mask")
        require(type(cut["cells"]) is int and cut["cells"] == solid.sum(), "incorrect cell count")
        within = cut["cells"] <= self.budget*self.n + 1e-9
        require(cut["within_budget"] is within, "incorrect budget status")
        # Independent marker check using the min/max incident cell labels.
        components, _ = label(solid.reshape(self.ny, self.nx))
        contacts = self.nodes[solid].ravel()
        tags = np.repeat(components.ravel()[solid], 4)
        lo = np.full(self.fixed.size//2, self.n+1)
        hi = np.zeros_like(lo)
        np.minimum.at(lo, contacts, tags)
        np.maximum.at(hi, contacts, tags)
        require(cut["contacts"] == list(np.flatnonzero(lo < hi)), "incorrect point-contact markers")
        problem = self.invalid(solid)
        result = cut.get("result")
        if problem:
            require(result is None and isinstance(cut["error"], str) and problem in cut["error"].lower(),
                    f"should reject {problem}")
            self.reasons[problem] = self.reasons.get(problem, 0) + 1
            return None
        require(cut["error"] == "" and isinstance(result, dict), "missing valid cut result")
        return self.solve(solid.astype(float), result)


def default_thresholds(study):
    # Reconstruct attainable volumes by counting density groups from high
    # to low. Do not use the solver's insertion index or cut count.
    values, counts = np.unique(study.rho[study.rho > 0], return_counts=True)
    allowed = study.n * study.budget + 1e-9
    fits = np.cumsum(counts[::-1]) <= allowed
    levels = {i / 20 for i in range(1, 20)}
    if fits.any():
        levels.add(float(values[::-1][fits][-1]))
    return sorted(levels)


def verify(report, thresholds=None):
    study = Study(report)
    require(isinstance(report["cuts"], list) and 1 <= len(report["cuts"]) <= 32, "invalid sweep size")
    if "selected" in report:
        index = report["selected"]
        require(type(index) is int and 0 <= index < len(report["cuts"]), "invalid selected index")
    expected = default_thresholds(study) if thresholds is None else thresholds
    require([cut["threshold"] for cut in report["cuts"]] == expected,
            "missing or altered thresholds (provide --thresholds for a custom sweep)")
    scores, passed = [], 0
    for index, cut in enumerate(report["cuts"]):
        try:
            if index:
                require(cut["threshold"] > report["cuts"][index-1]["threshold"], "unordered sweep")
            c = study.candidate(cut)
        except (ValueError, RuntimeError, KeyError) as exc:
            raise ValueError(f"cut {index}: {exc}") from exc
        if c is not None:
            passed += 1
            if cut["within_budget"]:
                scores.append((c, index))
    best = min(scores, default=(None, -1))[1]
    require(type(report["recommended"]) is int and report["recommended"] == best,
            f"incorrect recommendation, expected index {best}")
    return dict(nx=study.nx, ny=study.ny, source_compliance=study.source,
                passed=passed, rejected=len(report["cuts"])-passed,
                eligible=len(scores), recommended=best, reasons=study.reasons, maxima=study.maxima)


def scan_svg(text, nx, ny, solid):
    root = ET.fromstring(text)
    ns = "{http://www.w3.org/2000/svg}"
    require(root.tag == ns+"svg" and root.attrib == {"viewBox": f"0 0 {nx} {ny}"},
            "wrong SVG bounds")
    require(len(root) == int(any(solid)), "expected one path for a nonempty cut")
    if not len(root):
        return
    path = root[0]
    require(path.tag == ns+"path" and not len(path) and path.get("fill-rule") == "evenodd"
            and set(path.attrib) <= {"d", "fill-rule", "fill"} and path.get("fill") != "none",
            "expected visible evenodd path")
    # Each vertical segment crosses y+1/2 for exactly the rows in [y0, y1).
    cross = np.zeros((ny, nx+1), dtype=int)
    d = path.attrib["d"]
    start = None
    pos = 0
    for command in re.finditer(r"([ML])\s*(\d+)[\s,]+(\d+)|Z", d):
        require(not d[pos:command.start()].strip(), "invalid SVG instruction")
        pos = command.end()
        op, x, y = command.groups()
        if op:
            x, y = int(x), int(y)
            require(x <= nx and y <= ny, "SVG vertex outside grid")
        if op == "M":
            require(start is None, "open SVG ring")
            start = x, y
        else:
            require(start is not None, "SVG vertex outside ring")
            if not op:
                x, y = start
                start = None
            require((x == px) != (y == py), "expected nonzero orthogonal edge")
            if x == px:
                cross[min(y, py):max(y, py), x] += 1
        px, py = x, y
    require(start is None and not d[pos:].strip(), "unclosed or invalid SVG")
    fill = cross.cumsum(axis=1) % 2
    require(not fill[:, -1].any() and np.array_equal(fill[:, :-1].ravel(), solid),
            "SVG fill differs from binary cells")


def mutations(report, thresholds=None):
    bad = [("source_compliance", report["source_compliance"]*1.1),
           ("recommended", -2), ("cuts", [])]
    bad.append(("selected", len(report["cuts"])))
    if len(report["cuts"]) > 1:
        bad.append(("cuts", report["cuts"][:-1]))
    first, *rest = report["cuts"]
    bad.append(("cuts", [dict(first, within_budget=not first["within_budget"]), *rest]))
    bad.append(("cuts", [dict(first, solid=[not first["solid"][0], *first["solid"][1:]]), *rest]))
    for key, value in bad:
        try:
            verify(dict(report, **{key: value}), thresholds)
        except ValueError:
            continue
        raise ValueError(f"mutation accepted for {key}")
    # Test the mechanical gates separately so a changed index cannot mask a failure.
    study = Study(report)
    count = len(bad)
    for cut in report["cuts"]:
        if cut.get("result") is None:
            continue
        result = cut["result"]
        env = result["envelope"]
        tests = ["displacements", "cases", "stress", "coefficients", "sign", "compliance",
                 "eigen_residual", "upper_low", "upper_high", "mixed_residual", "mixed_displacement"]
        # A normalized eigenvector for the wrong eigenvalue is invalid even
        # if the reported residual is zero. Skip only a degenerate spectrum.
        g = study.f.T @ np.array(result["displacements"]).T
        values, axes = np.linalg.eigh((g+g.T)/2)
        if values[0] < values[-1]*(1-1e-6):
            tests.append("wrong_axis")
        for field in tests:
            forged = deepcopy(cut)
            r = forged["result"]
            e = r["envelope"]
            if field in ("displacements", "cases", "stress"):
                v = r[field]
                if field == "displacements":
                    v = v[0]
                    r["residual"] = 0
                v[0] += max(1., abs(v[0]))
            elif field == "wrong_axis":
                axis = axes[:, 0]
                e["coefficients"] = (axis * np.sign(axis[np.argmax(abs(axis))])).tolist()
                e["eigen_residual"] = 0
                r["mixed_displacement"] = (np.array(r["displacements"]).T @ e["coefficients"]).tolist()
            elif field in ("coefficients", "sign"):
                factor = 2 if field == "coefficients" else -1
                e["coefficients"] = [factor*x for x in e["coefficients"]]
            elif field == "mixed_displacement":
                r[field][np.argmax(np.abs(r[field]))] *= 2
                r["mixed_residual"] = 0
            elif field == "mixed_residual":
                r[field] = 0.01
            elif field.startswith("upper_"):
                e["upper"] = env["compliance"] * (0.9 if field == "upper_low" else 1.1)
            elif field == "compliance":
                e[field] *= 1.1
            else:
                e[field] = 0.01
            try:
                study.candidate(forged)
            except ValueError:
                count += 1
            else:
                raise ValueError(f"mutation accepted for {field}")
        break
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("report", type=Path)
    parser.add_argument("--svg", type=Path)
    parser.add_argument("--index", type=int, help="zero-based SVG cut index (default selected or recommended)")
    parser.add_argument("--thresholds", nargs="+", type=float,
                        help="expected custom levels instead of the default full sweep")
    parser.add_argument("--mutate", action="store_true", help="also reject intentionally forged reports")
    args = parser.parse_args()
    try:
        data = json.loads(args.report.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
        with np.errstate(all="raise", under="ignore"):
            summary = verify(data, args.thresholds)
            if args.svg:
                idx = data.get("selected", summary["recommended"]) if args.index is None else args.index
                require(type(idx) is int and 0 <= idx < len(data["cuts"]), "provide a valid zero-based --index")
                require(data["cuts"][idx]["within_budget"] and data["cuts"][idx].get("result"), "SVG requires a verified candidate within budget")
                scan_svg(args.svg.read_text(encoding="utf-8"), summary["nx"], summary["ny"],
                         data["cuts"][idx]["solid"])
                summary["svg_index"] = idx
            elif args.index is not None:
                parser.error("--index requires --svg")
            if args.mutate:
                summary["mutations_rejected"] = mutations(data, args.thresholds)
            print(json.dumps(summary, allow_nan=False))
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, ArithmeticError, ET.ParseError) as exc:
        parser.exit(1, f"{args.report}: {exc}\n")
