# Forma verification

All commands run from the project root. The sparse numerical audits use
NumPy and SciPy. The CLI, worker and browser never import these checks.

## Local reproduction

~~~sh
bash scripts/build.sh
mkdir -p _build/check
bin=_build/native/release/build/cmd/forma/forma.exe
for preset in reference30 reference60 mbb
do
  "$bin" "$preset" > "_build/check/$preset.jsonl" || exit 1
done
set -- _build/check/reference30.jsonl _build/check/reference60.jsonl
python3 -B tests/check.py "$@"
python3 -B tests/strict.py _build/check/mbb.jsonl
python3 -B tests/reject.py "$@"
python3 -B tests/server.py

# Optional, with a Node.js build supporting Wasm-GC
node tests/bridge.mjs

# Optional, in an environment with NumPy and SciPy
python3 -B tests/audit.py "$@"
~~~

Tested with Python 3.10.12, NumPy 1.26.4 and SciPy 1.13.1 under Linux.
Each numerical checker exits nonzero on failure and prints the first failing
iteration or a structural error. Successful JSON summaries give the largest
observed errors, not just the final state. Floating-point results vary by build.

## What the reference measures

The numerical data come from the [DTU Python implementation](https://www.topopt.mek.dtu.dk/Apps-and-software/Topology-optimization-codes-written-in-Python)
by Niels Aage and Villads Egede Johansen, January 2013.
The [source text](https://www.topopt.mek.dtu.dk/-/media/subsites/topopt/apps/dokumenter-og-filer-til-apps/topopt.txt)
was retrieved on 2026-12-18 at 13:17 UTC, with SHA-256
~~~text
9768bc638f452f1864500c8db3e3779f73f27fdcece74e4d67b27f48dbf0295f
~~~
The instrumented experiment omitted plotting and waiting for input. It copied
the design, physical density and objective before each OC step and returned the
last proposed state. This project carries compact numeric observations only.

* Unit square Q4, unit thickness, plane stress. Young's modulus interpolates
  from 1e−9 to 1 using SIMP with power 3. Poisson ratio is 0.3.
* The left edge has zero horizontal displacement. The bottom right node has
  zero vertical displacement. A unit force acts downward at the top left.
* Full-domain volume fraction 0.4, unmasked uniform initial design. The
  normalized density filter has radius 1.5 (DTU ft=1).
* OC move limit 0.2, relative bisection width 1e−3. Stop at the first proposal
  whose largest design change is at most 0.01. One snapshot pairs the current
  density with its own solve and the magnitude of its proposed change.
  The last proposal is excluded from the reported density and compliance.

| Mesh | Frames | Initial C | Last evaluated C | Last evaluated volume |
|---|---:|---:|---:|---:|
| 30 × 10 | 86 | 1922.95858398 | 359.87317828 | 0.39999746242 |
| 60 × 20 | 91 | 1966.84002552 | 285.08915663 | 0.39997588969 |

Solving once more after the final update would give approximately 359.889181
and 285.041365. Those values belong to different densities. The reference
search also allows small volume excursions, up to 0.000315 in these runs.

## Checks and limits

* [check.py](check.py) checks one JSON object per line. Iterations start at 1.
  Cells and nodes are row-major from the upper left. Nodal vectors interleave
  rightward and downward components. The script compares all 177 objectives,
  volumes and update sizes, plus 135,000 physical densities. It integrates Q4
  using analytic moments of shape derivatives and reapplies the assembled
  operator to the reported displacement. The result checks free residual,
  constraints, reactions, force and moment balance, work and energy. Full CLI
  traces also supply design, element work and gradient for independent checks.
  Scalar compliance uses a relative limit of 1e−6. Density uses an absolute
  limit of 1e−6. Equilibrium and energy limits are 1e−8. See LIMITS in the file.
* [strict.py](strict.py) checks the production 60 × 20 half-MBB preset
  separately. The recomputed material fraction must never exceed 0.4 by
  more than 1e−12. This unmasked case must use the available material to
  1e−9. The script solves independently for the inverse square root of
  the OC multiplier. Every applied design and the reported change of the
  final uncommitted proposal must agree with this reconstruction to 1e−8.
  Its terminal compliance ceiling is 100.1% of the DTU final value.
  It does not assume a fixed number of steps for a tighter OC search.
* [reject.py](reject.py) mutates real input, including a false zero residual
  paired with a perturbed displacement, a reversed density field with unchanged
  total volume, duplicate keys, nonfinite values and stale results. It also
  rejects the DTU trace as a substitute for the strict preset.
* [audit.py](audit.py) numbers nodes bottom-up, reflects vertical vectors,
  applies 2 × 2 Gaussian quadrature and solves an independently assembled
  sparse system with SciPy. It compares displacements, reactions and the center
  von Mises stress derived from the average Gauss-point tensor. It then
  back-propagates the compliance derivative through the transpose of
  the row-normalized filter. It also checks 18 centered differences with
  h=1e−4, perturbing design variables through columns of that filter.
  Volume derivatives use total material, before division by cell count.
  The reported relative errors for vectors are Euclidean norm ratios.

The numerical checks above exercise two unmasked half-MBB cases.
[bridge.mjs](bridge.mjs) additionally compares the browser engine exports on
Wasm-GC and JS for the reference trajectories and an edited cantilever with
two load cases. It calls both engine builds directly, outside the Worker.
These checks do not establish global optimality, validate arbitrary supports
or certify a physical design.

## Check a browser snapshot

Export the selected frame as JSON from the workbench, including both problem
and frame. In the same NumPy/SciPy environment used for the audit, run

~~~sh
python3 -B tests/snapshot.py /path/to/forma-step.json
~~~

[snapshot.py](snapshot.py) accepts intermediate or converged frames with one
or two load cases. It convolves the fixed void and solid masks to reconstruct
pointwise density bounds, minimum volume and capacity. It checks the budget,
assembles the exported physical density field into a new sparse matrix and
solves all load cases in one sparse LU factorization. The JSON result compares
the individual compliances, weighted work and energy, all displacement fields,
support and global balance, and the unweighted maximum von Mises stress over
all cases. Failure returns a nonzero exit code.

The reported worst residual, the residual recomputed from each exported
displacement and the independent solve residuals must each be at most 1e−8.
A single frame has no unfiltered design or preceding
step, so this check cannot replay the OC update or establish convergence from
the density alone.

## Fixture format and provenance

The reference directory has a CSV of full-precision scalars and a gzip stream
per grid. Each stream is a concatenation of pre-update, row-major physical
fields in little-endian IEEE binary32. Rounding alone can contribute about
3e−8 absolute error. The derivative CSVs contain three sampled cells at the
first, middle and last iterations. Their analytic derivatives came from a
separate experiment using Gauss integration and banded Cholesky.

[make_reference.py](make_reference.py) is only for maintainers with the original
instrumented run. Its INPUT_SHA256 table binds the upstream source and eight
input, observation and derivative files. The packer transposes the DTU
column-major fields and reconstructs the proposal change from consecutive
designs, including the recorded final proposal. It neither downloads nor
executes external source.

~~~sh
python3 -B tests/make_reference.py /path/to/instrumented-run _build/repacked
diff -r tests/reference _build/repacked
~~~

## Loopback development adapter

[server.py](server.py) starts [serve.py](../scripts/serve.py) in-process on
an ephemeral IPv4 loopback port, checks the static file allowlist, submits
a small custom problem and runs a complete reference preset. It also checks
origin validation, malformed requests, the size limit, busy responses, timeout
handling and solver failures. To run the development service manually, use

~~~sh
python3 -B scripts/serve.py --port 8787
curl -N -H 'Content-Type: application/json' -d '{"preset":"reference30"}' \
  http://127.0.0.1:8787/api/solve
~~~

The POST body can be one of the five CLI presets wrapped in a preset object,
or a complete Problem object matching [model.mbt](../model.mbt). Use UTF-8
JSON with a fixed Content-Length and a maximum size of 120 KiB. The service
accepts two simultaneous solves and limits each child process to 60 seconds.
The stream is application/x-ndjson. A solver rejection before the first frame
returns HTTP 422. Once streaming starts, clients should check for a terminal
error object and require a final frame with converged set to true.
The service is intended for local development. It has no user authentication.

## Solid geometry and load combinations

Run `bash scripts/check.sh --full` with `PYTHON` set to the Python environment
containing NumPy and SciPy. [study.mjs](study.mjs) starts Native, Wasm-GC
and JS from the same problem independently and compares the resulting
cell masks, contacts, responses, load coefficients and SVG. [cuts.py](cuts.py)
reconstructs the full expected threshold list from density groups, labels
edge-connected components, solves a separate sparse system, checks the
eigenvalue against a symmetric eigensolver, and scans SVG fill row by row.
The original source uses SIMP. All binary solutions use zero void stiffness.

~~~sh
python3 -B tests/cuts.py examples/two-loads.study.json --svg examples/two-loads.solid.svg --mutate
~~~

The optional `--index` is zero-based and defaults to the selected browser
candidate or the CLI recommendation. For a custom study pass the exact
expected sequence, e.g. `--thresholds 0.5 0.65 0.7`. A partial default sweep
will otherwise fail verification. Verification checks the supplied physical
state. Replay the optimizer separately to establish the trajectory.

For `bash scripts/check.sh --e2e` set `FORMA_BROWSER` to the local Chromium
executable and `FORMA_PLAYWRIGHT` to a playwright-core installation. The
browser test exercises the offline workbench and loopback site, verifies
their downloaded reports and SVGs and compares their bytes. Artifacts
are in `_build/check/browser` and `_build/check/served`. The full numerical
record and limitations are in [STUDY.md](../docs/STUDY.md).

## Reinforcement and budget repair

After `bash scripts/build.sh`, run the two-load example through the Native CLI
and both Worker targets. [reinforce.mjs](reinforce.mjs) starts Native from the
problem and feeds the Workers the saved density and threshold. It compares
gain fields, edits, responses and final SVGs, exercises manual solid solves
and writes the Native reports for independent checks.

~~~sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
node tests/reinforce.mjs
python3 -B tests/reinforce.py _build/check/reinforce.json \
  --svg _build/check/reinforce.svg --exhaustive --mutate
python3 -B tests/refine.py _build/check/refine.json \
  --svg _build/check/refine.svg --mutate
python3 -B tests/sweep.py > _build/check/sweep-additions.json
python3 -B tests/refine.py --matrix > _build/check/sweep-refine.json
~~~

These checks also run under `bash scripts/check.sh --full`. Both report
readers accept workbench downloads. `--svg` scans the final cell coverage
and `--mutate` tests rejection of altered data. The `--e2e` suite also saves
an example starting above budget as `_build/check/browser/repair.json` and `repair.svg`.

* [reinforce.py](reinforce.py) reconstructs legal edge neighbors and checks
  the row-major tie rule, each chosen addition and the density-first control.
  `--exhaustive` independently solves every legal candidate on the recorded
  path, including unchosen cells. The two-load example has 3,394 such trials
  over 17 steps. Each trial gets a fresh sparse LU and a symmetric eigensolve.
  The relative error of the predicted peak must be at most 1e−8. The audit
  also checks for useful moves if the path stops below both limits.
* [refine.py](refine.py) replays every accepted boundary removal, including
  the temporary deletion in each exchange. It checks locked cells, point
  contacts, restraints and loads, solves each intermediate geometry and
  requires a constant cell count after every completed exchange. The first
  budget-feasible state, the start and the finish carry full solutions.
  The audit does not enumerate rejected deletion sites or certify their order.

Intermediate edits omit displacement vectors. The reported residuals and
the independently reconstructed residuals must each stay within 1e−8.
The search is local. These checks make no claim of global optimality.

### Reading the paired studies

[sweep.py](sweep.py) defines 27 single-load problems on a 30 × 10 grid.
It crosses half-MBB, bridge and cantilever supports with budgets of 35%,
40% and 45% and filter radii of 1.2, 1.5 and 1.8. Both runs verify the
default threshold study with [cuts.py](cuts.py) and retain one row per input.

* For additions, `delta_pct` is `100 × (finish / control − 1)` in peak
  compliance. Negative values favor reinforcement. The median uses only
  nonempty paths with an equal-material control. Cases with no recommended
  cut, no edits or an incomplete control remain visible.
* For refinement, a missing recommendation triggers a search from the
  solvable cut with the fewest cells, taking the first on ties. `peak_drop_pct`
  is `100 × (1 − finish / feasible)`. Positive values favor exchange. Both
  endpoints have the same volume. The median includes unchanged verified
  cases. Solver and audit errors remain in the output and cause a nonzero exit.

### Frozen two-load cases

The 27 single-load cases were used during development. Commit `ad9004f`
fixed a separate set of 24 two-load cases and the evaluation rules before
the first solve. [holdout.py](holdout.py) crosses two grids, three supports,
two budgets and the presence or absence of a central void. It uses the default
CLI path with six exchanges at most. A run retains failures and unchanged cases.
The median is over verified cases including zeros. Review the failure counts
alongside the median. Compare with the [first run](../docs/holdout.json).

~~~sh
python3 -B tests/holdout.py --inputs | sha256sum
OPENBLAS_NUM_THREADS=1 python3 -B tests/holdout.py > _build/check/holdout.json
~~~

### Timing the addition search

Run `python3 -B scripts/benchmark.py` separately with a Native toolchain.
The script compares the selected inverse update and a full factorization
per trial in the same MoonBit executable. It checks the decisions and scores
before reporting the median of six alternating pairs after warm-up. Timings
include process startup, JSON I/O, the initial cut and the search. The fast
path also rechecks accepted moves and computes the density-first control.
Compilation, SIMP and Python verification are outside the clock. The ratio
is specific to this fixture and machine.

## Continuous stress envelope

[stress.mjs](stress.mjs) checks the Native report against the two Worker targets.
It also compares 360 directional responses, invalid inputs, stale fields and a
separate eight-load fixture. [stress.py](stress.py) assembles the binary Q4 system,
solves each combined right-hand side with sparse LU and uses an independent SVD
at every active cell. The probe file is a local test output.

~~~sh
bash scripts/build.sh
node tests/stress.mjs
OPENBLAS_NUM_THREADS=1 python3 -B tests/stress.py _build/check/stress.json --probes _build/check/probes.json --mutate
OPENBLAS_NUM_THREADS=1 python3 -B tests/stress.py _build/check/stress-eight.json --mutate
~~~

See [the measurements](../docs/COMPASS.md) for the numerical gates and scope.

## Fitted opening refinement

[mesh.py](mesh.py) independently traces the internal opening rings from
`input.solid`, evaluates the area-matched periodic cubic B-spline, interpolates
the nested bilinear meshes, assembles the mapped Q4 plane-stress systems with
SciPy sparse LU, checks force and moment balance, and verifies every opening
edge midpoint envelope stress across all 12 solves (single and pair benchmarks).
`--mutate` alters 17 distinct fields per report and confirms rejection.

~~~sh
bash scripts/build.sh
bin=_build/native/release/build/cmd/forma/forma.exe
"$bin" mesh single > _build/check/mesh-single.json
"$bin" mesh pair > _build/check/mesh-pair.json
OPENBLAS_NUM_THREADS=1 python3 -B tests/mesh.py _build/check/mesh-single.json --mutate
OPENBLAS_NUM_THREADS=1 python3 -B tests/mesh.py _build/check/mesh-pair.json --mutate
node tests/stress.mjs
~~~

[stress.mjs](stress.mjs) checks Native, Wasm-GC and JS parity on both panel
benchmarks and rejects malformed requests. [browser.cjs](browser.cjs) and
[../scripts/browser_check.py](../scripts/browser_check.py) exercise dialog
cancellation, single/pair switching, refinement level switching, narrow
layouts (390 px and 320 px), editor isolation, byte-identical offline/HTTP
downloads (`mesh.json` and `mesh-pair.json`) and SciPy mutation audits.
See [the measurements](../docs/MESH.md) for full results and convergence limits.

## Nested solid verification and equal-area rounding

[remesh.py](remesh.py) reconstructs the closed rings, per-ring equal-area
rounded coordinates, optional junction exchanges, half-step mapped Q4 solves
and cellwise Galerkin work-gap decomposition using SciPy sparse LU. With
`--svg`, it parses the exported rounded SVG subpaths, matches every ring
against the independently computed simplified polygon and verifies the signed
Shoelace area. `--extra` additionally subdivides the frozen geometry to `4×`.
`--mutate` rejects altered reports and altered SVGs.

~~~sh
bash scripts/build.sh
bin=_build/native/release/build/cmd/forma/forma.exe
"$bin" remesh "$(cat examples/two-loads.json)" > _build/check/remesh.json
"$bin" remesh-svg "$(cat examples/two-loads.json)" > _build/check/remesh.svg
OPENBLAS_NUM_THREADS=1 python3 -B tests/remesh.py _build/check/remesh.json   --svg _build/check/remesh.svg --extra --mutate
OPENBLAS_NUM_THREADS=1 python3 -B tests/remesh_matrix.py > _build/check/remesh-matrix.json
OPENBLAS_NUM_THREADS=1 python3 -B tests/remesh_generalization.py > _build/check/remesh-generalization.json
node tests/stress.mjs
~~~

[remesh_matrix.py](remesh_matrix.py) evaluates the 24 fixed two-load designs
and [remesh_generalization.py](remesh_generalization.py) evaluates 12 unseen
`39×13` / `51×17` designs at `0.40` budget under the unchanged repair and
rounding policy. [stress.mjs](stress.mjs) asserts byte-identical `remesh-svg`
outputs across Native, Wasm-GC and JS, and rejects malformed, unmovable or
pinched requests. See [the experiment record](../docs/REMESH.md).
