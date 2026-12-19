"""Mutation tests for the independent checks using two real reference traces."""
import argparse
import json
import tempfile
from pathlib import Path

from check import check_trace
from strict import check_strict


def must_reject(run, reason):
    try:
        run()
    except ValueError as exc:
        if reason not in str(exc):
            raise AssertionError(f"expected {reason!r}, got {exc!s}") from exc
    else:
        raise AssertionError(f"accepted invalid input, expected {reason!r}")


def mutations(trace30, trace60):
    with trace30.open(encoding="utf8") as stream:
        one, two = (json.loads(next(stream)) for _ in range(2))
    first = json.dumps(one) + "\n"
    second = json.dumps(two) + "\n"
    changes = {
        "missing snapshot": first + second,
        "duplicate field nx": first.replace("{", '{"nx":30,', 1),
        "iteration must be 1": second,
        "compliance must be a finite number": json.dumps(dict(one, compliance=float("nan"))),
        "residual must be a finite number": json.dumps(dict(one, residual=False)),
        "OC change outside": json.dumps(dict(one, change=0.3)),
        "incorrect convergence flag": json.dumps(dict(one, converged=True)),
        "compliance_rel": json.dumps(dict(one, compliance=two["compliance"])),
        "energy_rel": json.dumps(dict(one, energy=two["energy"])),
        "displacement must be": json.dumps(dict(one, displacement=one["displacement"][1:])),
        "physical density outside": json.dumps(dict(one, density=[-0.1, *one["density"][1:]])),
        "reaction_abs": json.dumps(dict(one, reaction=[0] * len(one["reaction"]))),
        "gradient_rel": json.dumps(dict(one, gradient=[0] * len(one["gradient"]))),
        "filtered_density_abs": json.dumps(dict(one, design=two["design"])),
        "element_work_abs": json.dumps(dict(one, work=two["work"])),
        "iteration 2: density_max_abs": first + json.dumps(dict(two, density=two["density"][::-1])),
    }
    forged = one["displacement"].copy()
    forged[10] += 0.01
    changes["free_residual"] = json.dumps(dict(one, displacement=forged, residual=0))
    with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as temp:
        path = Path(temp) / "damaged.jsonl"
        for reason, damaged in changes.items():
            path.write_text(damaged, encoding="utf-8")
            must_reject(lambda: check_trace(path, 30), reason)
    # Loose OC search exceeds the cap at iteration 2, even though it is the
    # correct DTU trajectory. Never substitute it for production validation.
    must_reject(lambda: check_strict(trace60), "iteration 2: hard material budget exceeded")
    return {"mutations_rejected": len(changes), "loose_OC_rejected_as_production": True}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("trace30", type=Path)
    parser.add_argument("trace60", type=Path)
    opts = parser.parse_args()
    print(json.dumps(mutations(opts.trace30, opts.trace60)))
