"""Check complete, pre-update DTU half-MBB traces using only stdlib Python."""
import argparse
import csv
import functools
import gzip
import json
import math
import struct
import sys
from pathlib import Path

REFERENCE = Path(__file__).resolve().parent / "reference"
COUNTS = {30: 86, 60: 91}
LIMITS = {
    "compliance_rel": 1e-6,
    "volume_abs": 1e-7,
    "change_abs": 1e-6,
    "density_max_abs": 1e-6,
    "volume_consistency": 1e-10,
    "budget_abs": 4e-4,  # DTU reference OC bisection only
    "work_rel": 1e-8,
    "element_work_abs": 1e-8,
    "filtered_density_abs": 1e-10,
    "gradient_rel": 1e-7,
    "energy_rel": 1e-8,
    "reported_residual": 1e-8,
    "free_residual": 1e-8,
    "support_abs": 1e-12,
    "force_balance": 1e-8,
    "moment_balance": 1e-8,
    "reaction_abs": 1e-8,
}


def unique_fields(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate field {key}")
        result[key] = value
    return result


def finite(x):
    return type(x) in (float, int) and math.isfinite(x)


def frame(line, nx, iteration):
    """Normalize nothing. Rejected data must remain visible to the caller."""
    r = json.loads(line, object_pairs_hook=unique_fields)
    if not isinstance(r, dict):
        raise ValueError("expected a snapshot object")
    ny = nx // 3
    for field, expected in (("nx", nx), ("ny", ny), ("iteration", iteration)):
        if type(r.get(field)) is not int or r[field] != expected:
            raise ValueError(f"{field} must be {expected}, got {r.get(field)}")
    for field in ("compliance", "volume", "energy", "residual", "change"):
        if not finite(r.get(field)):
            raise ValueError(f"{field} must be a finite number")
    if min(r["compliance"], r["energy"]) <= 0 or r["residual"] < 0:
        raise ValueError("work and energy must be positive and residual nonnegative")
    if not (0 <= r["change"] <= 0.2 + 1e-12):
        raise ValueError("OC change outside the move limit")
    ncell, ndof = nx * ny, 2 * (nx + 1) * (ny + 1)
    for key, count in (("density", ncell), ("displacement", ndof),
                       ("reaction", ndof), ("gradient", ncell),
                       ("design", ncell), ("work", ncell), ("stress", ncell)):
        if key not in ("density", "displacement") and key not in r:
            continue
        data = r.get(key)
        if not isinstance(data, list) or len(data) != count or not all(map(finite, data)):
            raise ValueError(f"{key} must be a flat array of {count} finite numbers")
    if min(r["density"]) < -1e-12 or max(r["density"]) > 1 + 1e-12:
        raise ValueError("physical density outside [0, 1]")
    if "design" in r and (min(r["design"]) < 0 or max(r["design"]) > 1):
        raise ValueError("design variable outside [0, 1]")
    if "converged" in r and r["converged"] is not (r["change"] <= 0.01):
        raise ValueError("incorrect convergence flag")
    return r


@functools.lru_cache(maxsize=2)
def stencil(nx, ny):
    """Row-normalized physical density filter for the two unmasked examples."""
    rows = []
    for y in range(ny):
        for x in range(nx):
            row = [(j*nx+i, 1.5 - math.hypot(i-x, j-y))
                   for j in range(max(0, y-1), min(ny, y+2))
                   for i in range(max(0, x-1), min(nx, x+2))]
            total = sum(w for _, w in row)
            rows.append([(i, w / total) for i, w in row])
    return rows


def cell_kernel():
    """Exact unit-square integration using moments of Q4 shape derivatives.

    Coordinates run right and down. Shape functions use the four reference
    signs in order TL, TR, BR, BL. The mean of xi² or eta² on [-1,1] is 1/3.
    """
    signs = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    nu = 0.3
    mu = (1 - nu) / 2
    k = [[0.0] * 8 for _ in range(8)]
    for i, (a, b) in enumerate(signs):
        for j, (c, d) in enumerate(signs):
            xx = a * c * (1 + b * d / 3)
            yy = b * d * (1 + a * c / 3)
            k[2*i][2*j] = xx + mu * yy
            k[2*i + 1][2*j + 1] = yy + mu * xx
            k[2*i][2*j + 1] = nu * a * d + mu * b * c
            k[2*i + 1][2*j] = nu * b * c + mu * a * d
    return [[x / (4 * (1 - nu * nu)) for x in row] for row in k]


KE = cell_kernel()


def equilibrium(nx, ny, density, u):
    """Reapply the element operator to the supplied displacement, never trust a reported norm."""
    f = [0.0] * len(u)
    work = []
    gradient = [0.0] * len(density)
    h = stencil(nx, ny)
    for e, rho in enumerate(density):
        tl = 2 * (e + e // nx)
        bl = tl + 2 * (nx + 1)
        dofs = (tl, tl+1, tl+2, tl+3, bl+2, bl+3, bl, bl+1)
        local = [u[i] for i in dofs]
        modulus = 1e-9 + (1 - 1e-9) * rho ** 3
        ku = [sum(a*b for a, b in zip(row, local)) for row in KE]
        ce = sum(a*b for a, b in zip(ku, local))
        work.append(modulus * ce)
        for i, value in zip(dofs, ku):
            f[i] += modulus * value
        for i, weight in h[e]:
            gradient[i] -= weight * 3 * (1 - 1e-9) * rho**2 * ce
    energy = math.fsum(a*b for a, b in zip(f, u))
    f[1] -= 1.0  # unit downward force on top left, so ||f_free|| = 1
    left = list(range(0, len(u), (nx + 1) * 2))
    support = set(left + [len(u) - 1])
    residual = math.hypot(*(v for i, v in enumerate(f) if i not in support))
    horizontal = math.fsum(f[i] for i in left)
    vertical = f[-1] + 1.0
    # Moment about the loaded top left corner. Normalize by load × span.
    moment = f[-1] - math.fsum(y * f[i] for y, i in enumerate(left)) / nx
    return {
        "work": work,
        "gradient": gradient,
        "reactions": f,
        "energy": energy,
        "free_residual": residual,
        "support_abs": max(abs(u[i]) for i in support),
        "force_balance": math.hypot(horizontal, vertical),
        "moment_balance": abs(moment),
    }


def consistency(r):
    nx, ny = r["nx"], r["ny"]
    u, rho, c = r["displacement"], r["density"], r["compliance"]
    eq = equilibrium(nx, ny, rho, u)
    reactions = eq.pop("reactions")
    internal_energy = eq.pop("energy")
    work = eq.pop("work")
    gradient = eq.pop("gradient")
    if "design" in r:
        predicted = [sum(r["design"][i] * w for i, w in row) for row in stencil(nx, ny)]
        eq["filtered_density_abs"] = max(abs(x-y) for x, y in zip(rho, predicted))
    if "gradient" in r:
        diff = math.dist(gradient, r["gradient"])
        eq["gradient_rel"] = diff / max(math.hypot(*gradient), 1e-12)
    if "work" in r:
        eq["element_work_abs"] = max(abs(x-y) for x, y in zip(work, r["work"]))
    if "reaction" in r:
        eq["reaction_abs"] = max(abs(x-y) for x, y in zip(reactions, r["reaction"]))
    return {
        "volume_consistency": abs(r["volume"] - math.fsum(rho) / len(rho)),
        "work_rel": abs(u[1] / c - 1),
        "energy_rel": max(abs(internal_energy / c - 1), abs(r["energy"] / c - 1)),
        "reported_residual": r["residual"],
        **eq,
    }


def compare(r, expected, field):
    return {
        "compliance_rel": abs(r["compliance"] / float(expected["compliance"]) - 1),
        "volume_abs": abs(r["volume"] - float(expected["volume"])),
        "change_abs": abs(r["change"] - float(expected["change"])),
        "density_max_abs": max(abs(x-y) for x, y in zip(r["density"], field)),
        "budget_abs": abs(r["volume"] - 0.4),
        **consistency(r),
    }


def enforce(errors, maxima):
    for key, value in errors.items():
        if not math.isfinite(value) or value > LIMITS[key]:
            raise ValueError(f"{key}={value:.6g} exceeds {LIMITS[key]:.6g}")
        maxima[key] = max(maxima.get(key, 0.0), value)


def check_trace(path, nx):
    """Compare every pre-update state of the 30x10 and 60x20 DTU runs."""
    n = COUNTS[nx]
    sample = struct.Struct(f"<{nx * (nx // 3)}f")
    maxima = {}
    stem = REFERENCE / f"mbb{nx}"
    with stem.with_suffix(".csv").open() as table, \
            gzip.open(stem.with_suffix(".f32.gz"), "rb") as fields, \
            Path(path).open(encoding="utf-8") as stream:
        golden = list(csv.DictReader(table))
        if len(golden) != n:
            raise ValueError("incomplete reference table")
        for iteration, expected in enumerate(golden, 1):
            try:
                if int(expected["iteration"]) != iteration:
                    raise ValueError("misordered reference table")
                raw = fields.read(sample.size)
                if len(raw) != sample.size:
                    raise ValueError("truncated reference fields")
                line = stream.readline()
                if not line:
                    raise ValueError("missing snapshot")
                r = frame(line, nx, iteration)
                errors = compare(r, expected, sample.unpack(raw))
                enforce(errors, maxima)
                if (r["change"] <= 0.01) != (iteration == n):
                    raise ValueError("OC stop condition disagrees with DTU")
            except (ValueError, OverflowError, RecursionError) as exc:
                raise ValueError(f"first divergence at iteration {iteration}: {exc}") from exc
        if stream.readline():
            raise ValueError(f"unexpected snapshot after iteration {n}")
        if fields.read(1):
            raise ValueError("trailing reference density data")
    return {"nx": nx, "ny": nx//3, "frames": n, "maxima": maxima,
            "final_pre_update": {k: r[k] for k in ("compliance", "volume", "change")}}


def main(run):
    parser = argparse.ArgumentParser(description=run.__doc__)
    parser.add_argument("trace30", type=Path)
    parser.add_argument("trace60", type=Path)
    args = parser.parse_args()
    failed = False
    for path, nx in ((args.trace30, 30), (args.trace60, 60)):
        try:
            print(json.dumps(run(path, nx), allow_nan=False))
        except (OSError, EOFError, ValueError, ArithmeticError) as error:
            print(f"{path}: {error}", file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(main(check_trace))
