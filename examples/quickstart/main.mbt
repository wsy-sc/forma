///|
/// Each unwrap here is for a known, tested example.
fn main {
  let p = @forma.preset(1, 30, 10, 0.4, 1.5).unwrap()
  let session = @forma.start(p).unwrap()
  for _ in 0..<300 {
    let f = session.step().unwrap()
    if !f.converged {
      continue
    }
    println(
      "Design: step=\{f.iteration} compliance=\{f.compliance} volume=\{f.volume}",
    )
    // Repair the 0.2 cut before checking its material budget.
    let path = @forma.refine(p, f.density, 0.2, limit=0).unwrap()
    let solid = path.initial.copy()
    for e in path.removed {
      solid[e] = false
    }
    let verified = @forma.solve_solid(p, solid).unwrap()
    println(
      "Solid: removed=\{path.removed.length()} compliance=\{verified.compliance} residual=\{verified.residual}",
    )
    let check = @forma.remesh(p, solid, repair=true).unwrap()
    println(
      "Remesh: exchanges=\{check.exchanges.length()} gap=\{check.gap.total} closure=\{check.gap.closure}",
    )
    if check.rounded is Some(grid) {
      println(
        "Matched area: stepped=\{check.fine.envelope.compliance} rounded=\{grid.envelope.compliance} area=\{grid.area}",
      )
    }
    let panel = @forma.mesh_study(@forma.panel_example()).unwrap()
    for i, level in panel.stepped {
      println(
        "Opening \{level.nx}x\{level.ny}: stepped=\{level.peak} fitted=\{panel.fitted[i].peak}",
      )
    }
    return
  }
  abort("design did not converge")
}
