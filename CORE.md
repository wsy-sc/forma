# wsy-sc/forma

[Source and examples](https://github.com/wsy-sc/forma) · [Offline workbench](https://github.com/wsy-sc/forma/blob/main/Forma.html) · [Validation](https://github.com/wsy-sc/forma/blob/main/docs/COMPASS.md)

A zero-dependency MoonBit library for 2D plane-stress topology optimization. Use Native, Wasm-GC or JS. No foreign solver, package registry download, browser or service is needed to run the library with an installed MoonBit toolchain.

## Start a design

Import `"wsy-sc/forma"` in your `moon.pkg`. This example uses an input with known dimensions and boundary conditions. Handle each `Err` for inputs supplied by an editor.

~~~mbt
let p = @forma.preset(1, 60, 20, 0.4, 1.5).unwrap()
let session = @forma.start(p).unwrap()
for _ in 0..<300 {
  let frame = session.step().unwrap()
  println(frame.compliance)
  if frame.converged { break }
}
~~~

Preset 0 is half an MBB beam, 1 a left-clamped cantilever, 2 a pin and roller. Cells are row-major with y increasing downwards. Nodal vectors interleave x and y. The weight of each independent load contributes directly to compliance. A session copies the problem on creation. Edit the input and start a new session to change a design.

`mask` values 0, 1 and 2 denote editable material, void and solid. The normalized density filter acts on locked inputs, locks outputs again, and uses the exact transpose for gradients. Budget is an upper bound on mean physical density in the full rectangle. A returned frame pairs the current field with the current solve. Its change is the largest proposed update. The OC convergence tolerance is 0.01. Use the reference switch only for DTU comparisons with loose volume bisection.

The `fem` subpackage integrates Q4 elements under small-strain plane stress with unit thickness, unit element size, Poisson ratio 0.3 and SIMP modulus 10⁻⁹ + (1 − 10⁻⁹)ρ³. `design` provides the filter and OC update. `contour` exports SVG. Numerical checks cannot establish global optimality, peak stress, manufacturability or real structural safety.

## From a density field to an exact cell union

~~~mbt
let p = @forma.preset(1, 60, 20, 0.4, 1.5).unwrap()
let session = @forma.start(p).unwrap()
for _ in 0..<300 {
  let frame = session.step().unwrap()
  if frame.converged {
    let report = @forma.study(p, frame.density, source_iteration=frame.iteration).unwrap()
    if report.recommended >= 0 {
      let cut = report.cuts[report.recommended]
      println(cut.result.unwrap().envelope.compliance)
    }
    break
  }
}
~~~

`study` re-solves the supplied physical density and checks its masks and budget. The default threshold list consists of 0.05 to 0.95 in steps of 0.05 plus the most inclusive attainable positive level within budget when distinct. Pass `thresholds=[0.4, 0.5, 0.6]` for custom strictly increasing values. Equal densities stay together. The first minimum weighted compliance over eligible samples wins. An index of −1 means there was no such sample.

Each binary solve drops all void cells and inactive equations. Distinct components touching only at a corner, insufficiently anchored bodies and loads on unused nodes are rejected. `@contour.solid_svg` traces the exact integer boundary. The interpolated `@contour.svg` describes a different shape. Use `@fem.audit_solid` to recheck equilibrium without the assembled stiffness matrix.

For verified displacements U and the input load columns F, `envelope` finds a unit vector a maximizing aᵀFᵀUa. The weights in the design objective do not enter this calculation. The basis is unnormalized, and coefficients may be negative. The Jacobi residual and a floating-point upper estimate accompany the result. Every solved cut also checks the reconstructed mixed displacement against the combined force. This calculation only covers the supplied load subspace.

## Spend unused material one cell at a time

This external physical field has six solid cells at the chosen level. Use the same API on a session frame, with `source_iteration=frame.iteration` for provenance. The candidate mask always uses the unrounded threshold.

~~~mbt
let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
let rho = FixedArray::makei(18, fn(i) { if i < 6 { 0.9 } else { 0.1 } })
let path = @forma.reinforce(p, rho, 0.7, limit=3).unwrap()
let solid = path.initial.copy()
for step in path.steps {
  solid[step.cell] = true
}
let checked = @forma.solve_solid(p, solid).unwrap()
println(path.steps.length())
println(checked.envelope.compliance)
~~~

`reinforce` accepts a verified budget-feasible cut. A move adds an editable edge neighbor without creating point contact between distinct bodies. Each move maximizes the predicted decrease in worst-case compliance with a relative tie band of 10⁻¹⁰. Every choice is refactored and audited. The method is greedy. Its default limit is 32 moves, configurable from 1 through 64. A full budget or no useful legal move returns an empty path. `baseline` gives a second solution built by taking the highest-density legal cell at each step, or `None` if that path cannot match the material count.

`step.gains` stores absolute decreases evaluated before a step. An unavailable cell has gain −1. `step.peak` and `step.compliance` are the worst and weighted compliances after accepting that step. The original and final solutions retain every displacement. `solve_solid` accepts any proposed binary layout satisfying the problem's masks, supports, loads and budget. It performs a fresh solve, independent of the saved path.

The lower-level `@fem.Factor::addition_gains` requires a binary factor, original supports and already verified load-case displacements. It returns row-major matrices of compliance reductions for individual additions. Masks and material budgets are applied in the higher-level API.

## Repair a cut or redistribute a fixed amount of material

Call `@forma.refine(p, frame.density, cut.threshold, source_iteration=frame.iteration)` on a mechanically solvable cut. A cut exceeding the budget can serve as the seed. The search removes at most 128 editable boundary cells, one at a time, using energy in the current worst load direction to order trials. If no checked deletion is found within the search limits it returns `Err`. This does not establish infeasibility.

`feasible` is the first result within budget. Up to six exchanges are then attempted by default. Set `limit=0` for repair alone or use a limit through 12. Every accepted exchange preserves the cell count, reduces worst compliance by more than 10⁻⁸ relatively and keeps the weighted objective within 10⁻⁸ relative tolerance of its previous value or better. An already feasible input never grows to fill unused budget in this mode.

To reconstruct the final cells, copy `initial`, clear each index in `removed`, then replay `swaps` in order by clearing `out_cell` and setting `in_cell`. The pre-repair `start` may exceed budget. Both `feasible` and `finish` pass the material and mechanics checks. `finish.stress` is the cellwise maximum across individual load cases. `finish.mixed_displacement` uses the worst combination.

## Which combination maximizes stress at a cell?

`load_space` solves the binary structure once per input load using one shared factorization. The example combines two loads, obtains the continuous stress bound at every cell, then probes one direction. Valid input uses a unit vector of coefficients. The combined force must have a nonzero free component.

~~~mbt
let p = @forma.preset(1, 6, 3, 1.0, 1.0).unwrap()
let b = FixedArray::make(p.fixed.length(), 0.0)
b[7] = 1.0
p.loads.push({ force: b, weight: 1.0 })
let space = @forma.load_space(p, FixedArray::make(18, true)).unwrap()
let report = space.stress_map().unwrap()
let response = space.probe([0.6, -0.8]).unwrap()
println(response.stress[report.critical_cell] <= report.critical_peak)
~~~

For `m` basis loads, read the maximizing coefficients of cell `e` from the `m` entries of `directions` starting at `e * m`. Zero-stress cells have zero entries. The largest stress at different cells generally occurs at different directions. The maximum of the individual cases in `base.stress` may underestimate `max_stress`. These values describe cell centers on this mesh only. They do not bound stress concentrations between centers.

`probe` superposes the signed displacement fields and independently reintegrates element forces. It returns an error for a cancelled load or a failed equilibrium or energy check. Reuse the same space for other directions. Both exported reports and caller inputs are detached from the basis.

Apache-2.0. See LICENSE and THIRD_PARTY_NOTICES.

## Refine a panel and recheck a fitted opening

~~~mbt
let panel = @forma.panel_example()
let series = @forma.mesh_study(panel).unwrap()
println(series.fitted[2].peak)
~~~

Supply a `PanelInput` with a row-major Boolean `solid`, dimensions `nx`, `ny` and `levels` of 2 or 3. A unit-height plate with square source cells has width nx/ny. Keep all exterior cells solid and at least one internal opening. The left edge is clamped. The right edge carries uniform downward and rightward tractions with unit resultants. This independent study uses its own boundary conditions. Do not pass a design expecting the editor's supports or point loads to be transferred.

The finest dimensions are the originals times 2^levels. Both axes are bounded (240 by 120), with at most 12,000 cells and short side at most 72. Pinches, islands and invalid fitted cells fail the study. `stepped` and `fitted` are separate sequences. Each uses one fixed geometry. `change` gives fractional changes in worst compliance and peak edge stress since the preceding level. A peak is the maximum of the opening edge midpoint envelope over unit load coefficients. It can vary considerably with discretization. See [the experiment](https://github.com/wsy-sc/forma/blob/main/docs/MESH.md).

## Recheck a verified cut at half spacing

~~~mbt
let p = @forma.preset(1, 10, 6, 1.0, 1.0).unwrap()
let solid = FixedArray::makei(60, fn(i) {
  let x = i % 10
  let y = i / 10
  !(x >= 1 && x <= 4 && y >= 1 && y <= 3) && i != 41 && i != 42
})
let check = @forma.remesh(p, solid).unwrap()
let svg = @forma.remesh_svg(p, solid).unwrap()
println(check.gap.closure < 1.0e-8 && svg.has_prefix("<svg"))
~~~

`remesh` re-solves a verified binary cut at half element spacing (`2×` in each axis) while preserving the original physical loads, supports and locked cells. Point forces and isolated pins stay at their physical nodes; adjacent prescribed components along the outer frame also constrain the intervening midpoint. `gap` uses Galerkin orthogonality in a single shared worst-gap load direction to decompose the compliance increase into non-negative parent-cell contributions whose sum closes to `fine_work - coarse_work`.

When a ring has movable corners of both turn signs, `@contour.round_grid` moves right-angle turns inward along their bisectors while fixing every edge midpoint, load node, support node and locked-cell corner so each ring preserves its signed area. `rounded` solves the area-matched mapped Q4 mesh at the same doubled cell count; `None` indicates no movable paired turns. `remesh_svg` enforces the same mechanical and pinning checks and exports deterministic `1e-6`-quantized polygons via `@contour.rounded_svg`.

By default, diagonal corner contacts (`pinches`) are rejected. Pass `repair=true` to opt into up to 16 equal-area junction exchanges (local 8-neighbor bypass check, worst-load compliance rise capped at `2%` per exchange and `5%` cumulatively). Lower compliance after rounding does not imply converged local stress: cell-center peaks can rise slightly on rounding or substantially under further fixed-geometry refinement. See [the experiment](https://github.com/wsy-sc/forma/blob/main/docs/REMESH.md).
