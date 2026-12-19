"""Independently solve one exported Forma browser frame (NumPy and SciPy)."""
import argparse
import json
from pathlib import Path

from audit import element
from check import finite, unique_fields

import numpy as np
from scipy.signal import convolve2d
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import splu


def require(ok, message):
    if not ok:
        raise ValueError(message)


def vector(obj, name, size, valid=finite, dtype=float):
    data = obj[name]
    require(isinstance(data, list) and len(data) == size and all(map(valid, data)),
            f"invalid {name}, expected {size} entries")
    return np.asarray(data, dtype=dtype)


def material_bounds(mask, radius):
    axis = np.arange(-int(radius), int(radius) + 1)
    cone = np.maximum(0, radius - np.hypot(axis, axis[:, None]))
    normal = convolve2d(np.ones(mask.shape), cone, mode="same")

    def physical(field):
        filtered = convolve2d(field, cone, mode="same") / normal
        return np.where(mask == 0, filtered, mask == 2).ravel()

    # Apply the masks on both sides of the normalized density filter.
    return physical(mask == 2), physical(mask != 1)


def check(snapshot):
    p, r = snapshot["problem"], snapshot["frame"]
    nx, ny = p["nx"], p["ny"]
    require(type(nx) is int and type(ny) is int and 2 <= nx <= 240 and 2 <= ny <= 120
            and nx * ny <= 12000 and min(nx, ny) <= 72, "invalid mesh")
    n, nd = nx * ny, 2 * (nx + 1) * (ny + 1)
    loads = p["loads"]
    require(isinstance(loads, list) and len(loads) in (1, 2), "expected one or two cases")
    for name in ("volume", "energy", "compliance", "residual", "change", "minimum", "capacity"):
        require(finite(r[name]), f"invalid {name}")
    require(type(r["iteration"]) is int and 1 <= r["iteration"] <= 300, "invalid iteration")
    require(0 <= r["change"] <= 0.2 + 1e-12 and r["converged"] is (r["change"] <= 0.01),
            "invalid OC change or convergence flag")
    budget, radius = p["budget"], p["radius"]
    require(finite(budget) and 0 < budget <= 1 and finite(radius) and 1 <= radius <= 5,
            "invalid budget or filter radius")
    mask = vector(p, "mask", n, lambda x: type(x) is int and 0 <= x <= 2, int)
    rho = vector(r, "density", n)
    lower, upper = material_bounds(mask.reshape(ny, nx), radius)
    require((rho[mask == 1] == 0).all() and (rho[mask == 2] == 1).all(), "fixed mask violated")
    require(np.all((lower - 1e-12 <= rho) & (rho <= upper + 1e-12)), "density outside filter bounds")
    require(rho.mean() <= budget + 1e-9, "material budget exceeded")
    require(0 <= r["residual"] <= 1e-8, "reported residual outside tolerance")

    # Use screen-space DOFs in TL, TR, BR, BL order. The isotropic unit
    # square kernel uses the same local axes with positive y pointing down.
    ke, center = element()
    tl = np.arange(n) + np.arange(n) // nx
    nodes = tl[:, None] + [0, 1, nx+2, nx+1]
    dofs = (2*nodes[:, :, None] + [0, 1]).reshape(n, 8)
    modulus = 1e-9 + (1-1e-9) * rho**3
    vals = (modulus[:, None, None] * ke).ravel()
    indices = np.repeat(dofs, 8, axis=1).ravel(), np.tile(dofs, (1, 8)).ravel()
    k = coo_matrix((vals, indices), shape=(nd, nd)).tocsc()
    fixed = vector(p, "fixed", nd, lambda x: type(x) is bool, bool)
    free = ~fixed
    require(all(finite(load["weight"]) and load["weight"] > 0 for load in loads), "invalid weight")
    weights = np.array([load["weight"] for load in loads])
    forces = np.column_stack([vector(load, "force", nd) for load in loads])
    norms = np.linalg.norm(forces[free], axis=0)
    require((norms > 0).all(), "no force on a free degree of freedom")

    u = np.zeros_like(forces)
    u[free] = splu(k[free][:, free]).solve(forces[free])
    ku = k @ u
    cases = (forces * u).sum(axis=0)
    require(np.all(cases > 0), "invalid independent compliance")
    sx, sy, tau = np.einsum("ij,ejk->iek", center, u[dofs])
    envelope = modulus * np.sqrt(sx**2 - sx*sy + sy**2 + 3*tau**2).max(axis=1)
    vectors = r["other_displacements"]
    require(isinstance(vectors,list) and len(vectors)==len(loads)-1, "missing displacement field")
    supplied = np.column_stack([vector(r, "displacement", nd)] +
                              [vector({"u": v}, "u", nd) for v in vectors])
    residual = ku - forces
    from_export = k @ supplied - forces
    # Check reactions, including any external load on a constrained DOF.
    balance = forces.copy()
    balance[fixed] += residual[fixed]
    fx, fy = balance[0::2], balance[1::2]
    y, x = np.divmod(np.arange(nd // 2), nx + 1)
    errors = {}

    def gate(name, error, limit=1e-8):
        require(np.isfinite(error) and error <= limit, f"{name}={error:.6g} exceeds {limit:.6g}")
        errors[name] = float(error)

    gate("volume_abs", abs(rho.mean() - r["volume"]), 1e-10)
    gate("minimum_abs", abs(lower.mean() - r["minimum"]), 1e-10)
    gate("capacity_abs", abs(upper.mean() - r["capacity"]), 1e-10)
    gate("case_rel", np.max(abs(vector(r, "cases", len(loads)) / cases - 1)), 1e-7)
    gate("compliance_rel", abs(r["compliance"] / (weights @ cases) - 1), 1e-7)
    gate("energy_rel", abs(r["energy"] / (weights @ (u * ku).sum(axis=0)) - 1), 1e-7)
    gate("support_abs", np.max(abs(supplied[fixed]), initial=0), 1e-12)
    gate("displacement_rel", (np.linalg.norm(supplied - u,axis=0) / np.linalg.norm(u,axis=0)).max(), 2e-6)
    for j in range(len(loads)):
        gate("residual_" + "ab"[j], np.linalg.norm(from_export[free,j]) / norms[j])
    gate("lu_residual", (np.linalg.norm(residual[free], axis=0) / norms).max())
    gate("force_balance", (np.hypot(fx.sum(axis=0), fy.sum(axis=0)) / norms).max(), 1e-7)
    gate("moment_balance", (abs(x @ fy - y @ fx) / (max(nx, ny)*norms)).max(), 1e-7)
    gate("stress_abs", np.max(abs(vector(r, "stress", n) - envelope)), 1e-7)
    return {"nx": nx, "ny": ny, "iteration": r["iteration"], "volume": float(rho.mean()),
            "cases": cases.tolist(), "compliance": float(weights @ cases),
            "reported_residual": r["residual"], "errors": errors}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    try:
        data = json.loads(args.snapshot.read_text(encoding="utf-8"), object_pairs_hook=unique_fields)
        with np.errstate(all="raise", under="ignore"):
            print(json.dumps(check(data), allow_nan=False))
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, ArithmeticError) as exc:
        parser.exit(1, f"{args.snapshot}: {exc}\n")
