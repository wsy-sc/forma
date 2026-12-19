///|
/// A snapshot measured before an OC update. For multiple load cases,
/// compliance and energy are weighted sums, stress is the envelope, and
/// displacement and reaction correspond to the first case. Further
/// displacement vectors are in input order under other_displacements.
#derive(ToJson)
pub struct Frame {
  nx : Int32
  ny : Int32
  iteration : Int32
  volume : Double
  capacity : Double
  minimum : Double
  compliance : Double
  energy : Double
  residual : Double
  change : Double
  density : FixedArray[Double]
  design : FixedArray[Double]
  gradient : FixedArray[Double]
  work : FixedArray[Double]
  displacement : FixedArray[Double]
  other_displacements : Array[FixedArray[Double]]
  reaction : FixedArray[Double]
  stress : FixedArray[Double]
  case_compliance : Array[Double]
  converged : Bool
}

///|
struct Session {
  problem : Problem
  domain : @design.Domain
  reference : Bool
  mut x : FixedArray[Double]
  mut count : Int32
  mut done : Bool
}

///|
/// Prepare a detached copy of an editable problem. The reference switch
/// changes the OC bisection tolerance only, never the equilibrium gates.
pub fn start(p : Problem, reference~ : Bool = false) -> Result[Session, String] {
  if !valid_mesh(p.nx, p.ny) || p.mask.length() != p.nx * p.ny {
    return Err("invalid mesh or mask")
  }
  if !p.budget.is_finite() || p.budget <= 0.0 || p.budget > 1.0 {
    return Err("invalid material budget")
  }
  let ndof = (p.nx + 1) * (p.ny + 1) * 2
  if p.fixed.length() != ndof || p.loads.length() == 0 || p.loads.length() > 8 {
    return Err("invalid boundary dimensions")
  }
  let loads : Array[Load] = []
  for load in p.loads {
    if load.force.length() != ndof ||
      !load.weight.is_finite() ||
      load.weight <= 0.0 {
      return Err("invalid load case")
    }
    let mut free = false
    for i, v in load.force {
      if !v.is_finite() {
        return Err("non-finite force")
      }
      if !p.fixed[i] && v != 0.0 {
        free = true
      }
    }
    if !free {
      return Err("load has no free component")
    }
    loads.push({ weight: load.weight, force: load.force.copy(), })
  }
  let problem = { ..p, mask: p.mask.copy(), fixed: p.fixed.copy(), loads, }
  if !connected(problem) {
    return Err("load disconnected from supports")
  }
  let domain = match
    @design.prepare(p.nx, p.ny, p.radius, p.budget, problem.mask) {
    Err(e) => return Err(e)
    Ok(d) => d
  }
  Ok({ problem, domain, reference, x: domain.initial(), count: 0, done: false, })
}

///|
/// The same acceptance rule protects the optimizer and clients auditing an
/// external displacement. A small work gap alone does not imply equilibrium.
pub fn check_equilibrium(s : @fem.Solution) -> Result[Unit, String] {
  if !s.residual.is_finite() || s.residual > 1.0e-8 {
    return Err("equilibrium residual exceeds 1e-8")
  }
  if !s.compliance.is_finite() ||
    s.compliance <= 0.0 ||
    !s.energy.is_finite() ||
    (s.energy - s.compliance).abs() > 1.0e-7 * s.compliance {
    return Err("energy and external work disagree")
  }
  Ok(())
}

///|
/// One transactional step. All fallible work precedes the state change.
pub fn Session::step(self : Session) -> Result[Frame, String] {
  if self.done {
    return Err("session already converged")
  }
  let p = self.problem
  let x = self.x
  let rho = self.domain.physical(x)
  let n = rho.length()
  let mut total = 0.0
  for i, v in rho {
    if !v.is_finite() ||
      v < -1.0e-12 ||
      v > 1.0 + 1.0e-12 ||
      (p.mask[i] == 1 && v != 0.0) ||
      (p.mask[i] == 2 && v != 1.0) {
      return Err("physical material outside bounds")
    }
    total += v
  }
  let volume = total / n.to_double()
  if !self.reference && volume > p.budget + 1.0e-9 {
    return Err("material budget exceeded")
  }
  if !connected(p, density=rho) {
    return Err("physical load disconnected from supports")
  }
  let factor = match @fem.factor(p.nx, p.ny, rho, p.fixed) {
    Err(e) => return Err(e)
    Ok(f) => f
  }
  let mut compliance = 0.0
  let mut energy = 0.0
  let mut residual = 0.0
  let mut displacement : FixedArray[Double] = []
  let other_displacements = []
  let mut reaction : FixedArray[Double] = []
  let stress = FixedArray::make(n, 0.0)
  let work = FixedArray::make(n, 0.0)
  let drho = FixedArray::make(n, 0.0)
  let cases : Array[Double] = []
  for l, load in p.loads {
    let sol = match factor.solve(load.force) {
      Err(e) => return Err(e)
      Ok(s) => s
    }
    match check_equilibrium(sol) {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    if l == 0 {
      displacement = sol.displacement
      reaction = sol.reaction
    } else {
      other_displacements.push(sol.displacement)
    }
    if sol.residual > residual {
      residual = sol.residual
    }
    cases.push(sol.compliance)
    compliance += load.weight * sol.compliance
    energy += load.weight * sol.energy
    for i = 0; i < n; i = i + 1 {
      let r = rho[i]
      let ce = load.weight * sol.ce[i]
      if !ce.is_finite() || !sol.stress[i].is_finite() {
        return Err("non-finite element result")
      }
      let positive = if ce < 0.0 { 0.0 } else { ce }
      work[i] += positive * (1.0e-9 + (1.0 - 1.0e-9) * r * r * r)
      drho[i] -= 3.0 * (1.0 - 1.0e-9) * r * r * positive
      if sol.stress[i] > stress[i] {
        stress[i] = sol.stress[i]
      }
    }
  }
  if !compliance.is_finite() || !energy.is_finite() {
    return Err("non-finite weighted energy")
  }
  let gradient = self.domain.adjoint(drho)
  let proposal = match self.domain.propose(x, gradient, self.reference) {
    Err(e) => return Err(e)
    Ok(u) => u
  }
  let frame : Frame = {
    nx: p.nx,
    ny: p.ny,
    iteration: self.count + 1,
    volume,
    capacity: self.domain.capacity,
    minimum: self.domain.minimum,
    compliance,
    energy,
    residual,
    change: proposal.change,
    density: rho,
    design: x,
    gradient,
    work,
    displacement,
    other_displacements,
    reaction,
    stress,
    case_compliance: cases,
    converged: proposal.change <= 0.01,
  }
  self.x = proposal.x
  self.count += 1
  self.done = frame.converged
  Ok(frame)
}
