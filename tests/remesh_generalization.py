"""Separate fixed matrix for checking the unchanged junction and rounding policy."""
import json
from itertools import product

from remesh_matrix import evaluate, summarize


# Use distinct grid sizes and material fractions. Use the exact same
# optimization and repair sequence, including unsuccessful outcomes.
CASES = tuple(product(((39, 13), (51, 17)), ('mbb', 'bridge', 'cantilever'),
                      (.40,), ('clear', 'central_void')))


if __name__ == '__main__':
    results = [evaluate(case) for case in CASES]
    print(json.dumps(summarize(results), indent=2, allow_nan=False))
