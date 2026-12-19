"""Independently assemble and solve the half-MBB traces with SciPy sparse LU."""
import csv
import os
import sys
from pathlib import Path

for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[key] = "1"

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

from check import COUNTS, REFERENCE, frame, main

LIMITS = {
    "displacement_rel": 2e-6,
    "compliance_rel": 1e-7,
    "energy_rel": 1e-7,
    "forced_free_residual": 1e-8,
    "lu_free_residual": 1e-8,
    "support_abs": 1e-12,
    "reaction_abs": 1e-8,
    "force_balance": 1e-8,
    "moment_balance": 1e-8,
    "gradient_rel": 1e-6,
    "stress_abs": 1e-8,
    "gradient_oracle_rel": 1e-5,
    "gradient_fd_rel": 1e-4,
    "volume_oracle_abs": 1e-10,
    "volume_fd_abs": 1e-7,
    "volume_consistency": 1e-10,
}


def element():
    # Reverse the y ordering relative to Forma. Reflect y displacements and
    # loads as well. Positive y points up here, with vertex order BL, BR, TR, TL.
    nu = 0.3
    constitutive = np.array([[1., nu, 0.], [nu, 1., 0.], [0., 0., (1.-nu)/2]]) / (1.-nu**2)
    x, y = np.array([[-1., 1., 1., -1.], [-1., -1., 1., 1.]])
    stiffness = np.zeros((8, 8))
    # Q4 stress components are affine on a unit square. Averaging them at
    # the four Gauss points gives the center tensor before von Mises.
    center = np.zeros((3, 8))
    for xi in (-1 / np.sqrt(3), 1 / np.sqrt(3)):
        for eta in (-1 / np.sqrt(3), 1 / np.sqrt(3)):
            b = np.zeros((3, 8))
            b[0, 0::2] = b[2, 1::2] = x * (1 + eta*y) / 2
            b[1, 1::2] = b[2, 0::2] = y * (1 + xi*x) / 2
            stiffness += (b.T @ constitutive @ b) / 4
            center += (constitutive @ b) / 4
    return stiffness, center


def density_filter(nx, ny):
    # H is row normalized, so use H.T when mapping a physical gradient back.
    rows, cols, weights = [], [], []
    for i in range(nx * ny):
        y, x = divmod(i, nx)
        for yy in range(max(0, y-1), min(ny, y+2)):
            for xx in range(max(0, x-1), min(nx, x+2)):
                rows.append(i)
                cols.append(yy * nx + xx)
                weights.append(1.5 - np.hypot(x-xx, y-yy))
    h = coo_matrix((weights, (rows, cols))).tocsr()
    return h.multiply(1 / np.asarray(h.sum(axis=1))).tocsc()


class IndependentBeam:
    def __init__(self, nx):
        self.nx = nx
        self.ny = ny = nx // 3
        self.h = density_filter(nx, ny)
        self.dv = self.h.T @ np.ones(nx * ny)
        self.ke, self.center = element()
        nodes = np.arange((nx+1)*(ny+1)).reshape(ny+1, nx+1)
        corners = np.stack((nodes[:-1, :-1], nodes[:-1, 1:],
                            nodes[1:, 1:], nodes[1:, :-1]), axis=-1)
        # Matrix DOFs run bottom up. Element list still runs top down.
        self.dofs = (corners[::-1].reshape(-1, 4, 1) * 2 + [0, 1]).reshape(-1, 8)
        self.rows = np.repeat(self.dofs, 8, axis=1).ravel()
        self.cols = np.tile(self.dofs, (1, 8)).ravel()
        self.free = np.ones(2 * nodes.size, dtype=bool)
        self.left = 2 * nodes[:, 0]
        self.roller = 2 * nodes[0, -1] + 1
        self.free[self.left] = False
        self.free[self.roller] = False
        self.f = np.zeros(self.free.size)
        self.f[2 * nodes[-1, 0] + 1] = -1
        self.samples = {}
        with (REFERENCE / f"mbb{nx}_fd.csv").open() as stream:
            for row in csv.DictReader(stream):
                self.samples.setdefault(int(row["iteration"]), []).append(row)

    def reflect(self, vector):
        return (np.asarray(vector).reshape(self.ny+1, self.nx+1, 2)[::-1] * [1, -1]).ravel()

    def solve(self, rho):
        k = 1e-9 + (1.-1e-9) * rho**3
        vals = (k[:, None, None] * self.ke).ravel()
        a = coo_matrix((vals, (self.rows, self.cols)),
                       shape=(self.f.size, self.f.size)).tocsc()
        u = np.zeros_like(self.f)
        u[self.free] = spsolve(a[self.free][:, self.free], self.f[self.free])
        if not np.isfinite(u).all():
            raise ValueError("nonfinite independent displacement")
        return a, u

    def gradient(self, rho, u):
        local = u[self.dofs]
        ce = np.einsum("ij,ij->i", local @ self.ke, local)
        return self.h.T @ (-3 * (1.-1e-9) * rho**2 * ce)

    def metrics(self, r):
        rho = np.asarray(r["density"], dtype=float)
        supplied = self.reflect(r["displacement"])
        a, u = self.solve(rho)
        ku = a @ u
        reaction = ku - self.f
        load_work = self.f @ u
        grad = self.gradient(rho, u)
        # If no gradient is exported, compare gradients formed using the
        # supplied and independently solved displacement vectors.
        candidate = np.asarray(r["gradient"]) if "gradient" in r else self.gradient(rho, supplied)
        supplied_reaction = self.reflect(r["reaction"]) if "reaction" in r else a @ supplied - self.f
        errs = {
            "displacement_rel": np.linalg.norm(supplied - u) / np.linalg.norm(u),
            "compliance_rel": abs(r["compliance"] / load_work - 1),
            "energy_rel": abs(r["energy"] / (u @ ku) - 1),
            "forced_free_residual": np.linalg.norm((a @ supplied - self.f)[self.free]),
            "lu_free_residual": np.linalg.norm(reaction[self.free]),
            "support_abs": np.max(abs(supplied[~self.free])),
            "reaction_abs": np.max(abs(supplied_reaction - reaction)),
            "force_balance": np.hypot(reaction[self.left].sum(), reaction[self.roller] - 1),
            "moment_balance": abs(reaction[self.roller] -
                                  np.arange(self.ny+1) @ reaction[self.left] / self.nx),
            "gradient_rel": np.linalg.norm(grad - candidate) / np.linalg.norm(grad),
            "volume_consistency": abs(rho.mean() - r["volume"]),
        }
        if "stress" in r:
            sx, sy, tau = (u[self.dofs] @ self.center.T).T
            stress = np.sqrt(sx**2 - sx*sy + sy**2 + 3*tau**2)
            stress *= 1e-9 + (1.-1e-9) * rho**3
            errs["stress_abs"] = np.max(abs(stress - r["stress"]))
        yield errs
        # Compare derivatives of C and total physical volume, not the mean.
        # A ±h change to x_j moves the physical field by ±h times column j.
        for sample in self.samples.get(r["iteration"], []):
            i = int(sample["cell"])
            h = float(sample["h"])
            delta = self.h[:, i].toarray().ravel() * h
            plus, minus = rho + delta, rho - delta
            cp = self.f @ self.solve(plus)[1]
            cm = self.f @ self.solve(minus)[1]
            dc = (cp - cm) / (2*h)
            dv = (plus.sum() - minus.sum()) / (2*h)
            yield {
                "gradient_oracle_rel": abs(grad[i] / float(sample["dc_dx"]) - 1),
                "gradient_fd_rel": abs(dc / grad[i] - 1),
                "volume_oracle_abs": abs(self.dv[i] - float(sample["dvolume_dx"])),
                "volume_fd_abs": abs(dv - self.dv[i]),
            }


def audit_trace(path, nx):
    """Run an independent numerical audit after the reference comparison."""
    beam = IndependentBeam(nx)
    maxima = {}
    exported = {"gradient": 0, "reaction": 0, "stress": 0}
    n = COUNTS[nx]
    samples = 0
    with Path(path).open(encoding="utf8") as stream, np.errstate(all="raise", under="ignore"):
        for i in range(1, n+1):
            try:
                r = frame(stream.readline(), nx, i)
                for key in exported:
                    exported[key] += int(key in r)
                for metrics in beam.metrics(r):
                    samples += int("gradient_fd_rel" in metrics)
                    for key, val in metrics.items():
                        if not np.isfinite(val) or val > LIMITS[key]:
                            raise ValueError(f"{key}={val:.6g} exceeds {LIMITS[key]:.6g}")
                        maxima[key] = max(maxima.get(key, 0.0), float(val))
            except (ValueError, ArithmeticError, RecursionError) as exc:
                raise ValueError(f"first divergence at iteration {i}: {exc}") from exc
        if stream.readline() or samples != 9:
            raise ValueError("unexpected trace or derivative sample count")
    return {"nx": nx, "ny": nx//3, "frames": n, "maxima": maxima,
            "central_differences": samples, "exported_frames": exported}


if __name__ == "__main__":
    sys.exit(main(audit_trace))
