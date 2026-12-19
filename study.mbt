///|
/// All cases share one binary factor. Stresses are an envelope and the
/// displacements retain the input order, including the first case.
#derive(ToJson)
pub struct CutSolution {
  compliance : Double
  energy : Double
  residual : Double
  envelope : Envelope
  mixed_residual : Double
  mixed_displacement : FixedArray[Double]
  cases : Array[Double]
  displacements : Array[FixedArray[Double]]
  stress : FixedArray[Double]
}

///|
/// Rejected geometries retain their occupancy for diagnosis. They carry no
/// numerical solution and can never participate in the recommendation.
#derive(ToJson)
pub struct Cut {
  threshold : Double
  solid : FixedArray[Bool]
  cells : Int32
  contacts : Array[Int32]
  within_budget : Bool
  error : String
  result : CutSolution?
}

///|
/// Auditable binary threshold study. recommended is a zero-based index or
/// -1 when no sampled shape passes the mechanical and volume checks.
#derive(ToJson)
pub struct Study {
  problem : Problem
  density : FixedArray[Double]
  source_iteration : Int32
  source_volume : Double
  source_compliance : Double
  cuts : Array[Cut]
  recommended : Int32
}

///|
fn evaluate_loads(
  p : Problem,
  factor : @fem.Factor,
  solid : FixedArray[Bool],
  tensors? : Array[FixedArray[Double]],
) -> Result[CutSolution, String] {
  let cases = []
  let displacements = []
  let stress = FixedArray::make(p.nx * p.ny, 0.0)
  let mut c = 0.0
  let mut energy = 0.0
  let mut residual = 0.0
  for load in p.loads {
    let s = if tensors is Some(fields) {
      match factor.solve_tensor(load.force) {
        Err(e) => return Err(e)
        Ok((solution, tensor)) => {
          fields.push(tensor)
          solution
        }
      }
    } else {
      match factor.solve(load.force) {
        Err(e) => return Err(e)
        Ok(solution) => solution
      }
    }
    if check_equilibrium(s) is Err(e) {
      return Err(e)
    }
    cases.push(s.compliance)
    displacements.push(s.displacement)
    for i, v in s.stress {
      stress[i] = stress[i].max(v)
    }
    c += s.compliance * load.weight
    energy += s.energy * load.weight
    residual = residual.max(s.residual)
  }
  if !c.is_finite() || !energy.is_finite() || c <= 0.0 || energy <= 0.0 {
    return Err("invalid weighted field")
  }
  // Mix unweighted loads and their independently solved displacements.
  // Reintegrate internal forces on the binary geometry, with no new factor.
  let worst = match envelope(p.loads, displacements) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let force = FixedArray::make(p.fixed.length(), 0.0)
  let mixed_displacement = FixedArray::make(force.length(), 0.0)
  for j, a in worst.coefficients {
    for i in 0..<force.length() {
      force[i] += a * p.loads[j].force[i]
      mixed_displacement[i] += a * displacements[j][i]
    }
  }
  let audit = match
    @fem.audit_solid(p.nx, p.ny, solid, p.fixed, force, mixed_displacement) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if check_equilibrium(audit) is Err(e) {
    return Err(e)
  }
  if (audit.compliance / worst.compliance - 1.0).abs() > 1.0e-8 {
    return Err("spectral compliance and work disagree")
  }
  Ok({
    compliance: c,
    energy,
    residual,
    cases,
    displacements,
    stress,
    envelope: worst,
    mixed_residual: audit.residual,
    mixed_displacement,
  })
}

///|
/// Reassemble a user-proposed binary layout from scratch. Check its own
/// supports, locks, material, forces and mixed-load equilibrium. There is
/// no density interpolation, saved stiffness or assumed ranking.
pub fn solve_solid(
  p : Problem,
  solid : FixedArray[Bool],
) -> Result[CutSolution, String] {
  match checked_binary(p, solid) {
    Err(e) => Err(e)
    Ok((model, f)) => evaluate_loads(model, f, solid)
  }
}

///|
fn checked_binary(
  p : Problem,
  solid : FixedArray[Bool],
) -> Result[(Problem, @fem.Factor), String] {
  let session = match start(p) {
    Err(e) => return Err(e)
    Ok(s) => s
  }
  let p = session.problem
  if solid.length() != p.mask.length() {
    return Err("invalid solid dimensions")
  }
  let mut count = 0
  for i, full in solid {
    if (full && p.mask[i] == 1) || (!full && p.mask[i] == 2) {
      return Err("solid violates locked cells")
    }
    if full {
      count += 1
    }
  }
  if count.to_double() > p.budget * solid.length().to_double() + 1.0e-9 {
    return Err("solid exceeds material budget")
  }
  match @fem.factor_solid(p.nx, p.ny, solid, p.fixed) {
    Err(e) => Err(e)
    Ok(f) => Ok((p, f))
  }
}

///|
fn sample_cut(p : Problem, rho : FixedArray[Double], threshold : Double) -> Cut {
  let mut cells = 0
  let solid = FixedArray::makei(rho.length(), fn(i) {
    if rho[i] >= threshold {
      cells += 1
      true
    } else {
      false
    }
  })
  let within_budget = cells.to_double() <=
    p.budget * rho.length().to_double() + 1.0e-9
  let measured = match @fem.factor_solid(p.nx, p.ny, solid, p.fixed) {
    Err(reason) => Err(reason)
    Ok(k) => evaluate_loads(p, k, solid)
  }
  let (error, result) = match measured {
    Err(reason) => (reason, None)
    Ok(s) => ("", Some(s))
  }
  // Only failing shapes need a second component pass for marker positions.
  let contacts = if result is None {
    match @fem.point_contacts(p.nx, p.ny, solid) {
      Ok(nodes) => nodes
      Err(_) => []
    }
  } else {
    []
  }
  { threshold, solid, cells, contacts, within_budget, error, result, }
}

///|
/// Add the densest budget-feasible level to a regular sweep. Equal-valued
/// cells must be kept or discarded together. No positional tie-breaking.
fn levels(p : Problem, rho : FixedArray[Double]) -> Array[Double] {
  let values : Array[Double] = []
  for v in rho {
    if v > 0.0 {
      values.push(v)
    }
  }
  values.sort()
  let max_cells = (p.budget * rho.length().to_double() + 1.0e-9).to_int()
  let mut k = (values.length() - max_cells).max(0)
  while k > 0 && k < values.length() && values[k] == values[k - 1] {
    k += 1
  }
  let thresholds = Array::makei(19, fn(i) { (i + 1).to_double() / 20.0 })
  if k < values.length() && !thresholds.contains(values[k]) {
    thresholds.push(values[k])
    thresholds.sort()
  }
  thresholds
}

///|
/// Re-solve a supplied physical density on its original model, then solve
/// exact cell unions with absent cells removed from the equations. Optional
/// levels are strictly increasing, finite and in (0, 1]. A source iteration
/// of zero denotes an external physical field. The algorithm never trusts
/// an objective, stiffness or displacement supplied by the caller.
pub fn study(
  p : Problem,
  density : FixedArray[Double],
  source_iteration~ : Int32 = 0,
  thresholds~ : Array[Double] = [],
) -> Result[Study, String] {
  let session = match start(p) {
    Err(e) => return Err(e)
    Ok(s) => s
  }
  let p = session.problem
  if source_iteration < 0 || density.length() != p.nx * p.ny {
    return Err("invalid study input")
  }
  let rho = density.copy()
  let mut sum = 0.0
  for i, v in rho {
    if !v.is_finite() ||
      v < 0.0 ||
      v > 1.0 ||
      (p.mask[i] == 1 && v != 0.0) ||
      (p.mask[i] == 2 && v != 1.0) {
      return Err("invalid study density or locked cell")
    }
    sum += v
  }
  let source_volume = sum / rho.length().to_double()
  if source_volume > p.budget + 1.0e-9 {
    return Err("source material budget exceeded")
  }
  if !connected(p, density=rho) {
    return Err("physical load disconnected from supports")
  }
  let ts = if thresholds.is_empty() { levels(p, rho) } else { thresholds }
  if ts.length() > 32 {
    return Err("at most 32 cut levels")
  }
  let mut prev = 0.0
  for t in ts {
    if !t.is_finite() || t <= prev || t > 1.0 {
      return Err("expected increasing thresholds in (0,1]")
    }
    prev = t
  }
  let factor = match @fem.factor(p.nx, p.ny, rho, p.fixed) {
    Err(e) => return Err(e)
    Ok(k) => k
  }
  let mut source_compliance = 0.0
  for load in p.loads {
    let s = match factor.solve(load.force) {
      Err(e) => return Err(e)
      Ok(s) => s
    }
    if check_equilibrium(s) is Err(e) {
      return Err(e)
    }
    source_compliance += s.compliance * load.weight
  }
  if !source_compliance.is_finite() || source_compliance <= 0.0 {
    return Err("invalid source objective")
  }
  let cuts : Array[Cut] = []
  let mut recommended = -1
  let mut best = 0.0
  for t in ts {
    let cut = sample_cut(p, rho, t)
    if cut.result is Some(result) {
      if cut.within_budget && (recommended < 0 || result.compliance < best) {
        best = result.compliance
        recommended = cuts.length()
      }
    }
    cuts.push(cut)
  }
  Ok({
    problem: p,
    density: rho,
    source_iteration,
    source_volume,
    source_compliance,
    cuts,
    recommended,
  })
}
