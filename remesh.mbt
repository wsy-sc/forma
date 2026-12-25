///|
/// One physical half-step grid. Each parent has four child elements.
/// residual covers every input load and the worst work and stress mixtures.
#derive(ToJson)
pub struct SolidGrid {
  xy : FixedArray[Double]
  area : Double
  quality : Double
  displacements : Array[FixedArray[Double]]
  envelope : Envelope
  center : FixedArray[Double]
  critical : Int32
  direction : FixedArray[Double]
  residual : Double
  work_error : Double
  balance : Double
}

///|
/// The load direction maximizes the absolute compliance increase on
/// refinement of the unchanged solid. The sum of cell contributions
/// equals fine_work - coarse_work to the reported relative closure.
#derive(ToJson)
pub struct GridGap {
  direction : FixedArray[Double]
  coarse_work : Double
  fine_work : Double
  contribution : FixedArray[Double]
  total : Double
  closure : Double
  residual : Double
}

///|
#derive(ToJson)
pub struct Remesh {
  original : FixedArray[Bool]
  original_peak : Double
  exchanges : Array[Exchange]
  problem : Problem
  solid : FixedArray[Bool]
  coarse : CutSolution
  fine : SolidGrid
  rounded : SolidGrid?
  moved : Int32
  gap : GridGap
}

///|
priv struct Subgrid {
  nx : Int32
  ny : Int32
  solid : FixedArray[Bool]
  fixed : FixedArray[Bool]
  loads : Array[Load]
  pin : FixedArray[Bool]
  area : Double
}

///|
/// Preserve point forces at their physical nodes. Adjacent prescribed
/// components along the outer frame constrain the intervening midpoint.
/// Other constraints are nodal, including isolated pins and rollers.
fn split_grid(p : Problem, solid : FixedArray[Bool]) -> Subgrid {
  let nx = 2 * p.nx
  let ny = 2 * p.ny
  let w = nx + 1
  let n = 2 * w * (ny + 1)
  let fixed = FixedArray::make(n, false)
  let pin = FixedArray::make(p.fixed.length() / 2, false)
  fn vertex(i : Int32) -> Int32 {
    2 * (i / (p.nx + 1) * w + i % (p.nx + 1))
  }
  for i, v in p.fixed {
    if !v {
      continue
    }
    let j = i / 2
    let x = j % (p.nx + 1)
    let y = j / (p.nx + 1)
    let k = 2 * vertex(j) + i % 2
    fixed[k] = true
    pin[j] = true
    if (x == 0 || x == p.nx) && y < p.ny && p.fixed[i + 2 * (p.nx + 1)] {
      fixed[k + 2 * w] = true
    }
    if (y == 0 || y == p.ny) && x < p.nx && p.fixed[i + 2] {
      fixed[k + 2] = true
    }
  }
  let loads : Array[Load] = []
  for load in p.loads {
    let force = FixedArray::make(n, 0.0)
    for i, v in load.force {
      if v != 0.0 {
        force[2 * vertex(i / 2) + i % 2] = v
        pin[i / 2] = true
      }
    }
    loads.push({ force, weight: load.weight, })
  }
  let mut area = 0.0
  for e, on in solid {
    if on {
      area += 1.0
    }
    if p.mask[e] != 0 {
      let a = e + e / p.nx
      for j in [a, a + 1, a + p.nx + 1, a + p.nx + 2] {
        pin[j] = true
      }
    }
  }
  let children = FixedArray::makei(nx * ny, fn(e) {
    solid[e / nx / 2 * p.nx + e % nx / 2]
  })
  { nx, ny, solid: children, fixed, loads, pin, area, }
}

///|
fn mix_vectors(
  fields : Array[FixedArray[Double]],
  a : FixedArray[Double],
) -> FixedArray[Double] {
  let out = FixedArray::make(fields[0].length(), 0.0)
  for j, v in a {
    for i, x in fields[j] {
      out[i] += v * x
    }
  }
  out
}

///|
/// Resultant and moment about the upper left corner, normalized by
/// the L1 load and the larger frame dimension.
fn support_balance(
  g : Subgrid,
  force : FixedArray[Double],
  s : @fem.Solution,
) -> Double {
  let mut x = 0.0
  let mut y = 0.0
  let mut torque = 0.0
  let mut scale = 0.0
  for i, f in force {
    scale += f.abs()
    let v = if g.fixed[i] { f + s.reaction[i] } else { f }
    if i % 2 == 0 {
      x += v
      torque -= v * (i / 2 / (g.nx + 1)).to_double()
    } else {
      y += v
      torque += v * (i / 2 % (g.nx + 1)).to_double()
    }
  }
  x.abs().max(y.abs()).max(torque.abs() / g.nx.max(g.ny).to_double()) / scale
}

///|
fn solve_grid(
  g : Subgrid,
  xy : FixedArray[Double],
) -> Result[SolidGrid, String] {
  let fac = match @fem.factor_mapped(g.nx, g.ny, g.solid, xy, g.fixed, 0.5) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let (area, quality) = fac.geometry()
  if (area - g.area).abs() > 1.0e-10 * g.area {
    return Err("remesh material mismatch")
  }
  let mut residual = 0.0
  let mut work_error = 0.0
  let mut balance = 0.0
  fn solve(
    f : FixedArray[Double],
  ) -> Result[(@fem.Solution, FixedArray[Double]), String] {
    let (s, t) = match fac.solve_tensor(f) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    if check_equilibrium(s) is Err(e) {
      return Err(e)
    }
    let b = support_balance(g, f, s)
    if !b.is_finite() || b > 1.0e-8 {
      return Err("remesh force or moment mismatch")
    }
    balance = balance.max(b)
    residual = residual.max(s.residual)
    work_error = work_error.max((s.energy / s.compliance - 1.0).abs())
    Ok((s, t))
  }
  let displacements = []
  let tensors = []
  let forces = []
  for load in g.loads {
    match solve(load.force) {
      Err(e) => return Err(e)
      Ok((s, t)) => {
        displacements.push(s.displacement)
        tensors.push(t)
        forces.push(load.force)
      }
    }
  }
  let envelope = match envelope(g.loads, displacements) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let m = g.loads.length()
  let modes = FixedArray::make(m * g.solid.length(), 0.0)
  let center = FixedArray::make(g.solid.length(), 0.0)
  let mut critical = 0
  for i, on in g.solid {
    if !on {
      continue
    }
    match stress_direction(tensors, i, modes) {
      Err(e) => return Err(e)
      Ok((v, _)) => center[i] = v
    }
    if center[i] > center[critical] {
      critical = i
    }
  }
  let direction = FixedArray::makei(m, fn(j) { modes[critical * m + j] })
  for k, a in [envelope.coefficients, direction] {
    let (s, _) = match solve(mix_vectors(forces, a)) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    let ratio = if k == 0 {
      s.compliance / envelope.compliance
    } else {
      s.stress[critical] / center[critical]
    }
    if !ratio.is_finite() || (ratio - 1.0).abs() > 1.0e-8 {
      return Err("remesh extreme mismatch")
    }
  }
  Ok({
    xy,
    area,
    quality,
    displacements,
    envelope,
    center,
    critical,
    direction,
    residual,
    work_error,
    balance,
  })
}

///|
/// Prolongate a coarse displacement with Q4 shape functions on active
/// parents only, leaving all unused child nodes at zero.
fn difference(
  g : Subgrid,
  coarse : FixedArray[Double],
  fine : FixedArray[Double],
) -> FixedArray[Double] {
  let delta = fine.copy()
  let w = g.nx / 2 + 1
  for e, on in g.solid {
    if !on || e % 2 != 0 || e / g.nx % 2 != 0 {
      continue
    }
    let parent = e / g.nx / 2 * w + e % g.nx / 2
    let child = e + e / g.nx
    for j in 0..<3 {
      for i in 0..<3 {
        let a = parent + j / 2 * w + i / 2
        let b = a + i % 2
        let offset = j % 2 * w
        for k in 0..<2 {
          let p = 2 * a + k
          let q = 2 * b + k
          let index = 2 * (child + j * (g.nx + 1) + i) + k
          delta[index] = fine[index] -
            0.25 *
            (
              coarse[p] +
              coarse[q] +
              coarse[p + 2 * offset] +
              coarse[q + 2 * offset]
            )
        }
      }
    }
  }
  delta
}

///|
/// Galerkin orthogonality makes the compliance difference a positive
/// quadratic form. Assemble it from displacement differences, avoiding
/// subtraction of nearly equal compliances in the spectral solve.
fn grid_gap(
  p : Problem,
  solid : FixedArray[Bool],
  coarse : CutSolution,
  g : Subgrid,
  fine : SolidGrid,
) -> Result[GridGap, String] {
  let m = p.loads.length()
  let gram = FixedArray::make(m * m, 0.0)
  let errors = []
  let mut scale = 0.0
  for i, load in g.loads {
    let d = difference(g, coarse.displacements[i], fine.displacements[i])
    let audit = match
      @fem.audit_solid(g.nx, g.ny, g.solid, g.fixed, load.force, d) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    let kd = audit.reaction
    for k, v in load.force {
      kd[k] += v
    }
    errors.push(d)
    for j in 0..<(i + 1) {
      let v = mutual_work(errors[j], kd)
      gram[i * m + j] = v
      gram[j * m + i] = v
      let work = mutual_work(load.force, fine.displacements[j]) -
        mutual_work(p.loads[i].force, coarse.displacements[j])
      if !v.is_finite() || (v - work).abs() > 1.0e-8 * fine.envelope.compliance {
        return Err("two-grid work identity failed")
      }
    }
    scale = scale.max(gram[i * m + i])
  }
  let direction = if scale <= 1.0e-13 * fine.envelope.compliance {
    fine.envelope.coefficients.copy()
  } else {
    for i in 0..<gram.length() {
      gram[i] /= scale
    }
    match principal_work(gram, m, scale) {
      Err(e) => return Err(e)
      Ok(v) => v.coefficients
    }
  }
  let c = match
    @fem.audit_solid(
      p.nx,
      p.ny,
      solid,
      p.fixed,
      mix_vectors(p.loads.map(fn(l) { l.force }), direction),
      mix_vectors(coarse.displacements, direction),
    ) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let force = mix_vectors(g.loads.map(fn(l) { l.force }), direction)
  let f = match
    @fem.audit_solid(
      g.nx,
      g.ny,
      g.solid,
      g.fixed,
      force,
      mix_vectors(fine.displacements, direction),
    ) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  if check_equilibrium(c) is Err(e) {
    return Err(e)
  }
  if check_equilibrium(f) is Err(e) {
    return Err(e)
  }
  let d = match
    @fem.audit_solid(
      g.nx,
      g.ny,
      g.solid,
      g.fixed,
      force,
      mix_vectors(errors, direction),
    ) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let contribution = FixedArray::make(solid.length(), 0.0)
  for e, v in d.ce {
    contribution[e / g.nx / 2 * p.nx + e % g.nx / 2] += v
  }
  let total = d.energy
  let closure = (total - (f.compliance - c.compliance)).abs() / f.compliance
  if !closure.is_finite() || closure > 1.0e-8 {
    return Err("local work closure failed")
  }
  Ok({
    direction,
    coarse_work: c.compliance,
    fine_work: f.compliance,
    contribution,
    total,
    closure,
    residual: c.residual.max(f.residual),
  })
}

///|
/// Recheck the actual cut at half spacing. Confirm the fine work gap
/// before changing shape. A missing rounded result means no ring had
/// both signs of eligible turns. Loads and supports use original units.
/// With repair=true, first try up to 16 equal-area exchanges to remove
/// pinches. All subsequent comparisons use the repaired cut.
pub fn remesh(
  p : Problem,
  solid : FixedArray[Bool],
  repair~ : Bool = false,
) -> Result[Remesh, String] {
  if !valid_mesh(p.nx, p.ny) || !valid_mesh(2 * p.nx, 2 * p.ny) {
    return Err("doubled solid exceeds grid limits")
  }
  let (model, fac) = match checked_binary(p, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let mut coarse = match evaluate_loads(model, fac, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let original = solid.copy()
  let original_peak = coarse.envelope.compliance
  let solid = solid.copy()
  let exchanges = []
  let mut sites = pinches(p.nx, solid)
  if !sites.is_empty() && !repair {
    return Err("pinched boundary at a grid node")
  }
  if sites.length() > 16 {
    return Err("more than 16 pinched junctions")
  }
  while !sites.is_empty() {
    let (record, sol) = match mend(model, solid, coarse, sites, original_peak) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    solid[record.out_cell] = false
    solid[record.in_cell] = true
    exchanges.push(record)
    coarse = sol
    sites = pinches(p.nx, solid)
  }
  let g = split_grid(model, solid)
  let xy = match @contour.round_grid(p.nx, p.ny, solid, g.pin) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let regular = FixedArray::makei(xy.length(), fn(i) {
    (if i % 2 == 0 { i / 2 % (g.nx + 1) } else { i / 2 / (g.nx + 1) }).to_double() *
    0.5
  })
  let fine = match solve_grid(g, regular) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let gap = match grid_gap(model, solid, coarse, g, fine) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let mut moved = 0
  for i in 0..<(xy.length() / 2) {
    if xy[2 * i] != regular[2 * i] || xy[2 * i + 1] != regular[2 * i + 1] {
      moved += 1
    }
  }
  let rounded = if moved == 0 {
    None
  } else {
    match solve_grid(g, xy) {
      Err(e) => return Err(e)
      Ok(v) => Some(v)
    }
  }
  Ok({
    original,
    original_peak,
    exchanges,
    problem: model,
    solid,
    coarse,
    fine,
    rounded,
    moved,
    gap,
  })
}

///|
/// Export the equal-area rounded boundary SVG implied by the same checks
/// and pinning rules as `remesh`. Rejects pinched layouts and solids with
/// no movable paired corner turns.
pub fn remesh_svg(
  p : Problem,
  solid : FixedArray[Bool],
) -> Result[String, String] {
  if !valid_mesh(p.nx, p.ny) || !valid_mesh(2 * p.nx, 2 * p.ny) {
    return Err("doubled solid exceeds grid limits")
  }
  let (model, _) = match checked_binary(p, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let g = split_grid(model, solid)
  let xy = match @contour.round_grid(model.nx, model.ny, solid, g.pin) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let width = g.nx + 1
  let mut moved = false
  for i in 0..<(xy.length() / 2) {
    let gx = (i % width).to_double() * 0.5
    let gy = (i / width).to_double() * 0.5
    if xy[2 * i] != gx || xy[2 * i + 1] != gy {
      moved = true
      break
    }
  }
  if !moved {
    return Err("no rounded corners to export")
  }
  @contour.rounded_svg(model.nx, model.ny, solid, xy)
}
