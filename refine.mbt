///|
/// One accepted equal-material move. Both objectives and the maximum
/// equilibrium residual refer to a full solve after the two edits.
#derive(ToJson)
pub struct Exchange {
  out_cell : Int32
  in_cell : Int32
  peak : Double
  compliance : Double
  residual : Double
}

///|
/// Starting from a mechanically admissible cut, remove cells until the
/// budget is met, then relocate cells without changing volume. Only
/// feasible and finish are guaranteed to satisfy the material budget.
#derive(ToJson)
pub struct Refinement {
  problem : Problem
  density : FixedArray[Double]
  threshold : Double
  source_iteration : Int32
  limit : Int32
  initial : FixedArray[Bool]
  start : CutSolution
  removed : Array[Int32]
  feasible : CutSolution
  swaps : Array[Exchange]
  finish : CutSolution
}

///|
/// Recover the energy of each cell under the current worst direction.
/// These values only screen removals. A cell carrying little work can
/// still be a critical bridge, so every trial requires refactorization.
fn removal_work(
  p : Problem,
  solid : FixedArray[Bool],
  current : CutSolution,
) -> Result[FixedArray[Double], String] {
  let force = FixedArray::make(p.fixed.length(), 0.0)
  for j, a in current.envelope.coefficients {
    for i, f in p.loads[j].force {
      force[i] += a * f
    }
  }
  let audit = match
    @fem.audit_solid(
      p.nx,
      p.ny,
      solid,
      p.fixed,
      force,
      current.mixed_displacement,
    ) {
    Err(e) => return Err(e)
    Ok(s) => s
  }
  if check_equilibrium(audit) is Err(e) {
    return Err(e)
  }
  let work = audit.ce
  let w = p.nx
  for i, full in solid {
    if !full ||
      p.mask[i] != 0 ||
      (
        i >= w &&
        i + w < solid.length() &&
        i % w != 0 &&
        i % w + 1 < w &&
        solid[i - 1] &&
        solid[i + 1] &&
        solid[i - w] &&
        solid[i + w]
      ) {
      work[i] = -1.0
    } else {
      work[i] = work[i].max(0.0)
    }
  }
  Ok(work)
}

///|
/// Extract in increasing energy order with row-major near ties. This
/// bounded scan avoids a non-transitive comparator on floating values.
fn take_removal(work : FixedArray[Double], tol : Double) -> Int32 {
  let mut minimum = -1.0
  for v in work {
    if v >= 0.0 && (minimum < 0.0 || v < minimum) {
      minimum = v
    }
  }
  for i, v in work {
    if v >= 0.0 && v <= minimum + tol {
      work[i] = -1.0
      return i
    }
  }
  -1
}

///|
/// The first admissible deletion is used for budget repair. An internal
/// candidate may still exceed the budget, so only the mechanical gates
/// apply here. Locked cells are excluded in removal_work.
fn trim_one(
  p : Problem,
  solid : FixedArray[Bool],
  current : CutSolution,
) -> Result[(Int32, CutSolution), String] {
  let work = match removal_work(p, solid, current) {
    Err(e) => return Err(e)
    Ok(w) => w
  }
  // Scan more boundary sites than expensive trial solves. Thin struts
  // often offer many low-work cells whose deletion leaves only a corner.
  let mut trials = 0
  for _ in 0..<256 {
    if trials >= 32 {
      break
    }
    let i = take_removal(work, current.envelope.compliance * 1.0e-12)
    if i < 0 {
      break
    }
    solid[i] = false
    if @fem.point_contacts(p.nx, p.ny, solid) is Ok(nodes) && !nodes.is_empty() {
      solid[i] = true
      continue
    }
    trials += 1
    if @fem.factor_solid(p.nx, p.ny, solid, p.fixed) is Ok(f) {
      if evaluate_loads(p, f, solid) is Ok(s) {
        return Ok((i, s))
      }
    }
    solid[i] = true
  }
  Err("no checked boundary removal found within the search limit")
}

///|
/// Delete first, so no exchange can borrow material from outside the
/// budget. For each of at most four stable reductions score every legal
/// addition, including restoration of the removed cell where eligible.
/// A rejected trial never mutates the incumbent geometry.
fn propose_exchange(
  p : Problem,
  solid : FixedArray[Bool],
  current : CutSolution,
) -> Result[(Exchange, CutSolution)?, String] {
  let work = match removal_work(p, solid, current) {
    Err(e) => return Err(e)
    Ok(w) => w
  }
  let peak = current.envelope.compliance
  let mut best : (Exchange, CutSolution)? = None
  let mut screened = 0
  // Scan more boundary sites than expensive trial solves. Thin struts
  // often offer many low-work cells whose deletion leaves only a corner.
  let mut trials = 0
  for _ in 0..<256 {
    if trials >= 32 {
      break
    }
    if screened == 4 {
      break
    }
    let out_cell = take_removal(work, peak * 1.0e-12)
    if out_cell < 0 {
      break
    }
    let trial = solid.copy()
    trial[out_cell] = false
    if @fem.point_contacts(p.nx, p.ny, trial) is Ok(nodes) && !nodes.is_empty() {
      continue
    }
    trials += 1
    guard @fem.factor_solid(p.nx, p.ny, trial, p.fixed) is Ok(f) else {
      continue
    }
    guard evaluate_loads(p, f, trial) is Ok(reduced) else { continue }
    screened += 1
    let gains = match reinforcement_gains(p, f, reduced) {
      Err(e) => return Err(e)
      Ok(g) => g
    }
    let in_cell = choose_gain(gains, reduced.envelope.compliance)
    if in_cell < 0 || in_cell == out_cell {
      continue
    }
    if trial[in_cell] || p.mask[in_cell] != 0 {
      return Err("invalid relocation site")
    }
    let predicted = reduced.envelope.compliance - gains[in_cell]
    trial[in_cell] = true
    guard @fem.factor_solid(p.nx, p.ny, trial, p.fixed) is Ok(next) else {
      continue
    }
    guard evaluate_loads(p, next, trial) is Ok(s) else { continue }
    if (predicted / s.envelope.compliance - 1.0).abs() > 1.0e-8 {
      return Err("predicted relocation peak differs from fresh solve")
    }
    if s.envelope.compliance / peak >= 1.0 - 1.0e-8 ||
      s.compliance / current.compliance > 1.0 + 1.0e-8 {
      continue
    }
    if best is Some((prior, _)) {
      if s.envelope.compliance >= prior.peak {
        continue
      }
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
  Ok(best)
}

///|
/// Try to restore the budget of a solvable threshold cut by at most
/// 128 checked deletions. At a feasible volume, accept up to limit
/// equal-volume relocations that decrease worst-load compliance by
/// more than 1e-8 relatively and do not degrade the weighted objective
/// beyond relative roundoff tolerance 1e-8. This is a local search.
/// Failure to trim a cut does not prove infeasibility of the problem.
pub fn refine(
  p : Problem,
  density : FixedArray[Double],
  threshold : Double,
  source_iteration~ : Int32 = 0,
  limit~ : Int32 = 6,
) -> Result[Refinement, String] {
  if limit < 0 || limit > 12 {
    return Err("expected refinement limit in 0..12")
  }
  let checked = match
    study(p, density, source_iteration~, thresholds=[threshold]) {
    Err(e) => return Err(e)
    Ok(s) => s
  }
  let cut = checked.cuts[0]
  guard cut.result is Some(first) else { return Err(cut.error) }
  let p = checked.problem
  let solid = cut.solid.copy()
  let budget = (p.budget * solid.length().to_double() + 1.0e-9).to_int()
  let excess = (cut.cells - budget).max(0)
  if excess > 128 {
    return Err("refinement requires more than 128 removals")
  }
  let mut current = first
  let removed = []
  for _ in 0..<excess {
    match trim_one(p, solid, current) {
      Err(e) => return Err(e)
      Ok((cell, s)) => {
        removed.push(cell)
        current = s
      }
    }
  }
  let feasible = current
  let swaps = []
  for _ in 0..<limit {
    match propose_exchange(p, solid, current) {
      Err(e) => return Err(e)
      Ok(None) => break
      Ok(Some((edit, s))) => {
        solid[edit.out_cell] = false
        solid[edit.in_cell] = true
        swaps.push(edit)
        current = s
      }
    }
  }
  Ok({
    problem: p,
    density: checked.density,
    threshold,
    source_iteration,
    limit,
    initial: cut.solid,
    start: first,
    removed,
    feasible,
    swaps,
    finish: current,
  })
}
