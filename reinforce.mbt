///|
/// Gains are absolute decreases of the largest compliance over the unit
/// coefficient sphere, evaluated BEFORE this addition. -1 marks ineligible
/// cells. All other metrics except predicted come from a fresh solve AFTER it.
#derive(ToJson)
pub struct Addition {
  cell : Int32
  gains : FixedArray[Double]
  predicted : Double
  peak : Double
  compliance : Double
  residual : Double
}

///|
/// Accepted edits are relative to initial, always in chronological order.
/// Baseline uses descending physical density subject to the same geometry
/// rules. If it runs out of legal moves its partial path has no comparable
/// solution. The limit bounds work, not the total material budget.
#derive(ToJson)
pub struct Reinforcement {
  problem : Problem
  density : FixedArray[Double]
  source_iteration : Int32
  threshold : Double
  initial : FixedArray[Bool]
  start : CutSolution
  limit : Int32
  steps : Array[Addition]
  finish : CutSolution
  baseline_cells : Array[Int32]
  baseline : CutSolution?
}

///|
/// Compute single-addition scores for all legal cells. The load direction
/// is allowed to change independently at every candidate. Freezing the
/// initial eigenvector would solve a different optimization problem.
fn reinforcement_gains(
  p : Problem,
  f : @fem.Factor,
  current : CutSolution,
) -> Result[FixedArray[Double], String] {
  let drops = match f.addition_gains(p.fixed, current.displacements) {
    Err(reason) => return Err(reason)
    Ok(a) => a
  }
  let n = p.loads.length()
  let gram = FixedArray::make(n * n, 0.0)
  for i in 0..<n {
    gram[i * n + i] = current.cases[i]
    for j in 0..<i {
      let a = mutual_work(p.loads[i].force, current.displacements[j])
      let b = mutual_work(p.loads[j].force, current.displacements[i])
      let v = 0.5 * a + 0.5 * b
      gram[i * n + j] = v
      gram[j * n + i] = v
    }
  }
  let peak = current.envelope.compliance
  let gains = FixedArray::make(drops.length(), -1.0)
  let g = FixedArray::make(n * n, 0.0)
  for i, drop in drops {
    if p.mask[i] != 0 {
      continue
    }
    guard drop is Some(d) else { continue }
    let mut scale = 0.0
    for j in 0..<(n * n) {
      g[j] = gram[j] - d[j]
      if !g[j].is_finite() {
        return Err("nonfinite candidate work")
      }
      if j % (n + 1) == 0 {
        scale = scale.max(g[j])
      }
    }
    if scale <= 0.0 {
      return Err("nonpositive candidate work")
    }
    for j in 0..<(n * n) {
      g[j] /= scale
    }
    let next = match principal_work(g, n, scale) {
      Err(e) => return Err(e)
      Ok(env) => env.compliance
    }
    if next / peak > 1.0 + 1.0e-9 {
      return Err("predicted increase after adding material")
    }
    gains[i] = (peak - next).max(0.0)
  }
  Ok(gains)
}

///|
/// Select the first row-major candidate in the near-tie band of the
/// global maximum, using one relative tolerance for every candidate.
fn choose_gain(gains : FixedArray[Double], peak : Double) -> Int32 {
  let tol = peak * 1.0e-10
  let mut best = 0.0
  for gain in gains {
    best = best.max(gain)
  }
  for i, gain in gains {
    if gain > tol && gain >= best - tol {
      return i
    }
  }
  -1
}

///|
/// Use the original scalar field as a control. Rank only edge neighbors.
/// Retest skipped point contacts after each new addition because two
/// components can become joined by an intervening bridge.
fn density_control(
  p : Problem,
  rho : FixedArray[Double],
  initial : FixedArray[Bool],
  count : Int32,
) -> Result[(Array[Int32], CutSolution?), String] {
  let solid = initial.copy()
  let path = []
  let w = p.nx
  let size = solid.length()
  for _ in 0..<count {
    let blocked = FixedArray::make(size, false)
    while true {
      let mut best = -1
      for i, v in solid {
        if v ||
          p.mask[i] != 0 ||
          blocked[i] ||
          (best >= 0 && rho[i] <= rho[best]) {
          continue
        }
        if (i >= w && solid[i - w]) ||
          (i + w < size && solid[i + w]) ||
          (i % w != 0 && solid[i - 1]) ||
          (i % w + 1 < w && solid[i + 1]) {
          best = i
        }
      }
      if best < 0 {
        return Ok((path, None))
      }
      solid[best] = true
      let contacts = match @fem.point_contacts(w, p.ny, solid) {
        Err(e) => return Err(e)
        Ok(a) => a
      }
      if contacts.is_empty() {
        path.push(best)
        break
      }
      solid[best] = false
      blocked[best] = true
    }
  }
  let f = match @fem.factor_solid(w, p.ny, solid, p.fixed) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  match evaluate_loads(p, f, solid) {
    Err(e) => Err(e)
    Ok(s) => Ok((path, Some(s)))
  }
}

///|
/// Strengthen a verified threshold cut one whole cell at a time. Each
/// selected move must pass a separate refactorization and mixed-load
/// equilibrium audit. This is a local greedy search with no removals.
pub fn reinforce(
  p : Problem,
  density : FixedArray[Double],
  threshold : Double,
  source_iteration~ : Int32 = 0,
  limit~ : Int32 = 32,
) -> Result[Reinforcement, String] {
  if limit < 1 || limit > 64 {
    return Err("expected reinforcement limit in 1..64")
  }
  let checked = match
    study(p, density, source_iteration~, thresholds=[threshold]) {
    Err(e) => return Err(e)
    Ok(r) => r
  }
  let cut = checked.cuts[0]
  if !cut.within_budget {
    return Err("initial cut exceeds material budget")
  }
  guard cut.result is Some(first) else { return Err(cut.error) }
  let p = checked.problem
  let solid = cut.solid.copy()
  let allowance = (p.budget * solid.length().to_double() + 1.0e-9).to_int() -
    cut.cells
  let steps : Array[Addition] = []
  let mut current = first
  let mut factor = match @fem.factor_solid(p.nx, p.ny, solid, p.fixed) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  for _ in 0..<limit.min(allowance) {
    let peak = current.envelope.compliance
    let gains = match reinforcement_gains(p, factor, current) {
      Err(e) => return Err(e)
      Ok(a) => a
    }
    let cell = choose_gain(gains, peak)
    if cell < 0 {
      break
    }
    let predicted = peak - gains[cell]
    if solid[cell] || p.mask[cell] != 0 {
      return Err("invalid reinforcement site")
    }
    solid[cell] = true
    factor = match @fem.factor_solid(p.nx, p.ny, solid, p.fixed) {
      Err(e) => return Err(e)
      Ok(k) => k
    }
    let next = match evaluate_loads(p, factor, solid) {
      Err(e) => return Err(e)
      Ok(s) => s
    }
    if (predicted / next.envelope.compliance - 1.0).abs() > 1.0e-8 {
      return Err("predicted peak differs from fresh solve")
    }
    if next.envelope.compliance >= peak ||
      next.compliance / current.compliance > 1.0 + 1.0e-8 {
      return Err("fresh solve failed the reinforcement descent test")
    }
    steps.push({
      cell,
      gains,
      predicted,
      compliance: next.compliance,
      peak: next.envelope.compliance,
      residual: next.residual.max(next.mixed_residual),
    })
    current = next
  }
  let (baseline_cells, baseline) = if steps.is_empty() {
    ([], Some(first))
  } else {
    match density_control(p, checked.density, cut.solid, steps.length()) {
      Err(e) => return Err(e)
      Ok(pair) => pair
    }
  }
  Ok({
    problem: p,
    density: checked.density,
    source_iteration,
    threshold,
    initial: cut.solid,
    start: first,
    limit,
    steps,
    finish: current,
    baseline_cells,
    baseline,
  })
}
