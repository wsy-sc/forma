"""Verify the 60x20 production half-MBB preset with a hard 40% budget."""
import argparse
import csv
import json
import math
from pathlib import Path

from check import REFERENCE, consistency, enforce, frame, stencil


def volume_gradient():
    dv = [0.0] * 1200
    for row in stencil(60, 20):
        for i, w in row:
            dv[i] += w
    return dv


def recover_proposal(r, dv):
    """Recover the OC step by solving for 1/sqrt(lambda) at fixed volume."""
    x = r["design"]
    lo = [max(0.0, a - 0.2) for a in x]
    hi = [min(1.0, a + 0.2) for a in x]
    gain = [a * math.sqrt(max(0.0, -g) / d) for a, g, d in zip(x, r["gradient"], dv)]

    def proposal(scale):
        return [min(upper, max(lower, b * scale))
                for lower, upper, b in zip(lo, hi, gain)]

    def excess(z):
        return math.fsum(a*d for a, d in zip(z, dv)) > 0.4 * len(z)

    left, right = 0.0, 1.0
    for _ in range(60):
        if excess(proposal(right)):
            break
        right *= 2
    else:
        raise ValueError("could not bracket the OC multiplier")
    for _ in range(46):
        mid = (left + right) / 2
        if excess(proposal(mid)):
            right = mid
        else:
            left = mid
    return proposal(left)


def check_strict(path):
    maxima = {}
    dv = volume_gradient()
    expected = None
    stopped = False
    with Path(path).open(encoding="utf-8") as stream:
        for i, line in enumerate(stream, 1):
            try:
                if stopped:
                    raise ValueError("snapshot after convergence")
                r = frame(line, 60, i)
                for key in ("converged", "design", "work", "gradient", "reaction"):
                    if key not in r:
                        raise ValueError(f"missing {key}")
                stopped = r["converged"]
                mean = math.fsum(r["density"]) / len(r["density"])
                if max(mean, r["volume"]) > 0.4 + 1e-12:
                    raise ValueError("hard material budget exceeded")
                if abs(mean - 0.4) > 1e-9:
                    raise ValueError("unused material in unmasked MBB")
                if expected is None:
                    if any(abs(x - 0.4) > 1e-12 for x in r["design"]):
                        raise ValueError("nonuniform initial design")
                else:
                    err = max(abs(x-y) for x, y in zip(r["design"], expected))
                    maxima["applied_oc_abs"] = max(err, maxima.get("applied_oc_abs", 0))
                    if err > 1e-8:
                        raise ValueError("applied design disagrees with recovered OC proposal")
                enforce(consistency(r), maxima)
                expected = recover_proposal(r, dv)
                step = max(abs(x-y) for x, y in zip(r["design"], expected))
                delta = abs(step - r["change"])
                maxima["oc_change_abs"] = max(delta, maxima.get("oc_change_abs", 0))
                if delta > 1e-8:
                    raise ValueError("change disagrees with recovered OC proposal")
                maxima["material_fraction"] = max(mean, maxima.get("material_fraction", 0))
            except (ValueError, ArithmeticError, RecursionError) as exc:
                raise ValueError(f"first divergence at iteration {i}: {exc}") from exc
    if not stopped:
        raise ValueError("trace ended before convergence")
    # Do not demand the same iteration count or path from a tighter OC search.
    with (REFERENCE / "mbb60.csv").open() as stream:
        target = float(list(csv.DictReader(stream))[-1]["compliance"])
    if r["compliance"] > target * 1.001:
        raise ValueError("terminal compliance exceeds 100.1% of the DTU value")
    return {"nx": 60, "ny": 20, "frames": i, "maxima": maxima,
            "final_pre_update": {k: r[k] for k in ("compliance", "volume", "change")}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace", type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(check_strict(args.trace), allow_nan=False))
    except (OSError, ValueError) as exc:
        parser.exit(1, f"{args.trace}: {exc}\n")
