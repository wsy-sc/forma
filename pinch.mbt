///|
/// Top-left cell IDs of 2x2 checkerboards. This also detects two
/// diagonally meeting arms that connect elsewhere in the same body.
fn pinches(nx : Int32, solid : FixedArray[Bool]) -> Array[Int32] {
  let out = []
  for a in 0..<(solid.length() - nx - 1) {
    if a % nx != nx - 1 &&
      solid[a] == solid[a + nx + 1] &&
      solid[a + 1] == solid[a + nx] &&
      solid[a] != solid[a + 1] {
      out.push(a)
    }
  }
  out
}

///|
/// A local sufficient condition for deletion without severing a strut.
/// Every edge neighbor must remain connected by a solid path within
/// the eight sites around the donor, even when the donor is removed.
fn bypass(nx : Int32, solid : FixedArray[Bool], e : Int32) -> Bool {
  let x = e % nx
  let y = e / nx
  let around : FixedArray[Bool] = [
    y > 0 && solid[e - nx],
    y > 0 && x + 1 < nx && solid[e - nx + 1],
    x + 1 < nx && solid[e + 1],
    e + nx < solid.length() && x + 1 < nx && solid[e + nx + 1],
    e + nx < solid.length() && solid[e + nx],
    e + nx < solid.length() && x > 0 && solid[e + nx - 1],
    x > 0 && solid[e - 1],
    y > 0 && x > 0 && solid[e - nx - 1],
  ]
  let mut runs = 0
  for k in [0, 2, 4, 6] {
    if around[k] && !(around[(k + 7) % 8] && around[(k + 6) % 8]) {
      runs += 1
    }
  }
  runs == 1
}

///|
/// Repair one pinched junction by moving an editable boundary cell to
/// either empty quadrant. Continue past the first two donors when a
/// move would cost over 1% in work. Reject proposals beyond 2% per
/// exchange or 5% cumulatively. Never introduce another pinch.
fn mend(
  p : Problem,
  solid : FixedArray[Bool],
  current : CutSolution,
  sites : Array[Int32],
  original_peak : Double,
) -> Result[(Exchange, CutSolution), String] {
  let costs = match removal_work(p, solid, current) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let existing = FixedArray::make(solid.length(), false)
  for a in sites {
    existing[a] = true
  }
  for a in sites {
    let mut best : (Exchange, CutSolution)? = None
    let adjacent = [a, a + 1, a + p.nx, a + p.nx + 1]
    for in_cell in adjacent {
      if solid[in_cell] || p.mask[in_cell] != 0 {
        continue
      }
      let work = costs.copy()
      let trial = solid.copy()
      trial[in_cell] = true
      let mut adequate = 0
      let mut attempts = 0
      for _ in 0..<96 {
        let out_cell = take_removal(work, current.envelope.compliance * 1.0e-12)
        if out_cell < 0 || adequate >= 2 || attempts >= 12 {
          break
        }
        if !bypass(p.nx, trial, out_cell) {
          continue
        }
        trial[out_cell] = false
        let after = pinches(p.nx, trial)
        trial[out_cell] = true
        if after.length() >= sites.length() ||
          after.any(fn(i) { !existing[i] || i == a }) {
          continue
        }
        attempts += 1
        trial[out_cell] = false
        let solved = match @fem.factor_solid(p.nx, p.ny, trial, p.fixed) {
          Err(e) => Err(e)
          Ok(f) => evaluate_loads(p, f, trial)
        }
        trial[out_cell] = true
        guard solved is Ok(s) else { continue }
        let peak = s.envelope.compliance
        if peak > 1.02 * current.envelope.compliance ||
          peak > 1.05 * original_peak {
          continue
        }
        if peak <= 1.01 * current.envelope.compliance {
          adequate += 1
        }
        if best is Some((prior, _)) &&
          s.envelope.compliance >= prior.peak * (1.0 - 1.0e-12) {
          continue
        }
        best = Some(
          (
            {
              out_cell,
              in_cell,
              peak: s.envelope.compliance,
              compliance: s.compliance,
              residual: s.residual.max(s.mixed_residual),
            },
            s,
          ),
        )
      }
    }
    if best is Some(record) {
      return Ok(record)
    }
  }
  Err("no legal equal-area junction repair found")
}
