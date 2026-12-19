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

Apache-2.0. See LICENSE and THIRD_PARTY_NOTICES.
