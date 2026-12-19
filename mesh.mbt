///|
/// A binary unit-height plate. A true cell is material. Two or three
/// levels use 2, 4 and optionally 8 subdivisions per original cell.
#derive(ToJson, FromJson)
pub(all) struct PanelInput {
  nx : Int32
  ny : Int32
  solid : FixedArray[Bool]
  levels : Int32
}

///|
#derive(ToJson)
pub struct Balance {
  compliance : Double
  energy : Double
  residual : Double
  reaction : FixedArray[Double]
  moment : Double
}

///|
/// The four checks correspond to vertical, horizontal, maximum compliance
/// and maximum opening stress. Only the two independent solutions need
/// displacement storage. All other responses are linear combinations.
#derive(ToJson)
pub struct MeshLevel {
  nx : Int32
  ny : Int32
  xy : FixedArray[Double]
  area : Double
  quality : Double
  checks : Array[Balance]
  displacement : Array[FixedArray[Double]]
  envelope : Envelope
  edges : Array[Int32]
  rim : FixedArray[Double]
  peak : Double
  critical : Int32
  direction : FixedArray[Double]
  center : FixedArray[Double]
  change : FixedArray[Double]?
}

///|
#derive(ToJson)
pub struct MeshStudy {
  input : PanelInput
  stepped : Array[MeshLevel]
  fitted : Array[MeshLevel]
}

///|
/// A stepped opening, or a pair of openings to exercise ring separation.
pub fn panel_example(pair~ : Bool = false) -> PanelInput {
  let solid = FixedArray::makei(160, fn(i) {
    let x = i % 20
    let y = i / 20
    let dx = if pair {
      (2 * x - 11).abs().min((2 * x - 27).abs())
    } else {
      (2 * x - 19).abs()
    }
    let dy = (2 * y - 7).abs()
    dx > 3 || dy > 3 || dx + dy > 4
  })
  { nx: 20, ny: 8, solid, levels: 3, }
}

///|
/// Refine the original embedding, never refit a different curve per level.
fn panel_grid(
  p : PanelInput,
  grid : FixedArray[Double]?,
  factor : Int32,
) -> FixedArray[Double] {
  let nx = p.nx * factor
  let ny = p.ny * factor
  let step = factor / 2
  let w = 2 * p.nx + 1
  FixedArray::makei(2 * (nx + 1) * (ny + 1), fn(i) {
    let x = i / 2 % (nx + 1)
    let y = i / 2 / (nx + 1)
    guard grid is Some(q) else {
      return (if i % 2 == 0 { x } else { y }).to_double() / ny.to_double()
    }
    let a = (x / step).min(2 * p.nx - 1)
    let b = (y / step).min(2 * p.ny - 1)
    let s = (x - a * step).to_double() / step.to_double()
    let t = (y - b * step).to_double() / step.to_double()
    let k = 2 * (b * w + a) + i % 2
    let l = k + 2 * w
    (
      (1.0 - t) * ((1.0 - s) * q[k] + s * q[k + 2]) +
      t * ((1.0 - s) * q[l] + s * q[l + 2])
    ) /
    p.ny.to_double()
  })
}

///|
fn panel_force(
  nx : Int32,
  ny : Int32,
  down : Double,
  right : Double,
) -> FixedArray[Double] {
  let f = FixedArray::make(2 * (nx + 1) * (ny + 1), 0.0)
  for j in 0..<(ny + 1) {
    let w = (if j == 0 || j == ny { 0.5 } else { 1.0 }) / ny.to_double()
    let i = 2 * (j * (nx + 1) + nx)
    f[i] = w * right
    f[i + 1] = w * down
  }
  f
}

///|
fn panel_balance(
  sol : @fem.Solution,
  nx : Int32,
  ny : Int32,
  down : Double,
  right : Double,
) -> Result[Balance, String] {
  if check_equilibrium(sol) is Err(e) {
    return Err(e)
  }
  let reaction = FixedArray::make(2 * (ny + 1), 0.0)
  let mut mx = 0.0
  let mut my = 0.0
  let mut moment = 0.0
  for j in 0..<(ny + 1) {
    let i = 2 * j * (nx + 1)
    reaction[2 * j] = sol.reaction[i]
    reaction[2 * j + 1] = sol.reaction[i + 1]
    mx += sol.reaction[i]
    my += sol.reaction[i + 1]
    moment -= sol.reaction[i] * j.to_double() / ny.to_double()
  }
  let torque = nx.to_double() / ny.to_double() * down - 0.5 * right
  if (mx + right).abs() > 1.0e-8 ||
    (my + down).abs() > 1.0e-8 ||
    (moment + torque).abs() > 1.0e-8 * torque.abs().max(1.0) {
    return Err("panel force or moment imbalance")
  }
  Ok({
    compliance: sol.compliance,
    energy: sol.energy,
    residual: sol.residual,
    reaction,
    moment,
  })
}

///|
fn rim_edges(nx : Int32, ny : Int32, solid : FixedArray[Bool]) -> Array[Int32] {
  let edges = []
  for e, on in solid {
    if !on {
      continue
    }
    if e >= nx && !solid[e - nx] {
      edges.push(4 * e)
    }
    if e % nx < nx - 1 && !solid[e + 1] {
      edges.push(4 * e + 1)
    }
    if e < nx * (ny - 1) && !solid[e + nx] {
      edges.push(4 * e + 2)
    }
    if e % nx > 0 && !solid[e - 1] {
      edges.push(4 * e + 3)
    }
  }
  edges
}

///|
fn solve_panel(
  p : PanelInput,
  grid : FixedArray[Double]?,
  factor : Int32,
  previous : MeshLevel?,
) -> Result[MeshLevel, String] {
  let nx = p.nx * factor
  let ny = p.ny * factor
  let xy = panel_grid(p, grid, factor)
  let solid = FixedArray::makei(nx * ny, fn(i) {
    p.solid[i / nx / factor * p.nx + i % nx / factor]
  })
  let fac = match @fem.factor_panel(nx, ny, solid, xy) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let (area, quality) = fac.geometry()
  let mut cells = 0
  for on in p.solid {
    if on {
      cells += 1
    }
  }
  if (area - cells.to_double() / (p.ny * p.ny).to_double()).abs() > 1.0e-10 {
    return Err("panel material area changed")
  }
  let edges = rim_edges(nx, ny, solid)
  let loads : Array[Load] = []
  let checks = []
  let displacement = []
  let fields = []
  let mut center : FixedArray[Double] = []
  for (down, right) in [(1.0, 0.0), (0.0, 1.0)] {
    let force = panel_force(nx, ny, down, right)
    loads.push({ force, weight: 1.0, })
    let (sol, _) = match fac.solve_tensor(force) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    match panel_balance(sol, nx, ny, down, right) {
      Err(e) => return Err(e)
      Ok(v) => checks.push(v)
    }
    if down == 1.0 {
      center = sol.stress
    }
    displacement.push(sol.displacement)
    match fac.edge_tensors(sol.displacement, edges) {
      Err(e) => return Err(e)
      Ok(t) => fields.push(t)
    }
  }
  let envelope = match envelope(loads, displacement) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let rim = FixedArray::make(edges.length(), 0.0)
  let modes = FixedArray::make(2 * edges.length(), 0.0)
  let mut critical = 0
  for j in 0..<edges.length() {
    match stress_direction(fields, j, modes) {
      Err(e) => return Err(e)
      Ok((v, _)) => rim[j] = v
    }
    if rim[j] > rim[critical] {
      critical = j
    }
  }
  if edges.is_empty() || rim[critical] <= 0.0 {
    return Err("no opening response")
  }
  let peak = rim[critical]
  let direction : FixedArray[Double] = [
    modes[2 * critical],
    modes[2 * critical + 1],
  ]
  // Re-solve both maximizing combinations using the same factors.
  for k, a in [envelope.coefficients, direction] {
    let (sol, _) = match fac.solve_tensor(panel_force(nx, ny, a[0], a[1])) {
      Err(e) => return Err(e)
      Ok(v) => v
    }
    match panel_balance(sol, nx, ny, a[0], a[1]) {
      Err(e) => return Err(e)
      Ok(v) => checks.push(v)
    }
    if k == 0 {
      if (sol.compliance / envelope.compliance - 1.0).abs() > 1.0e-8 {
        return Err("panel work mismatch")
      }
    } else {
      let t = match fac.edge_tensors(sol.displacement, [edges[critical]]) {
        Err(e) => return Err(e)
        Ok(v) => v
      }
      let vm = (t[0] * t[0] - t[0] * t[1] + t[1] * t[1] + 3.0 * t[2] * t[2]).sqrt()
      if (vm / peak - 1.0).abs() > 1.0e-8 {
        return Err("panel rim mismatch")
      }
    }
  }
  let change : FixedArray[Double]? = match previous {
    None => None
    Some(prev) =>
      Some([
        envelope.compliance / prev.envelope.compliance - 1.0,
        peak / prev.peak - 1.0,
      ])
  }
  Ok({
    nx,
    ny,
    xy,
    area,
    quality,
    checks,
    displacement,
    envelope,
    edges,
    rim,
    peak,
    critical,
    direction,
    center,
    change,
  })
}

///|
/// Compare a binary panel with a separately meshed, area-matched shape.
/// All levels clamp the left edge and apply uniform unit tractions on
/// the right. Load coefficients are ordered down, right.
pub fn mesh_study(input : PanelInput) -> Result[MeshStudy, String] {
  if !valid_mesh(input.nx, input.ny) ||
    input.solid.length() != input.nx * input.ny ||
    input.levels < 2 ||
    input.levels > 3 {
    return Err("invalid panel input")
  }
  let scale = 1 << input.levels
  if !valid_mesh(input.nx * scale, input.ny * scale) {
    return Err("refined panel exceeds grid limits")
  }
  let p = { ..input, solid: input.solid.copy(), }
  let grid = match @contour.opening_grid(p.nx, p.ny, p.solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let stepped = []
  let fitted = []
  for i in 0..<p.levels {
    for grid_index, q in [None, Some(grid)] {
      let series = if grid_index == 0 { stepped } else { fitted }
      let previous = if i == 0 { None } else { Some(series[i - 1]) }
      match solve_panel(p, q, 2 << i, previous) {
        Err(e) => return Err(e)
        Ok(v) => series.push(v)
      }
    }
  }
  Ok({ input: p, stepped, fitted, })
}
