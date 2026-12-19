# wsy-sc/forma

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

Apache-2.0. See LICENSE and THIRD_PARTY_NOTICES.
