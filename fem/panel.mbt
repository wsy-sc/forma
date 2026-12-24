///|
/// A fitted rectangular grid with internal holes. Coordinates are physical,
/// including those inside holes (used to check the embedding only).
struct Panel {
  mesh : Mesh
  xy : FixedArray[Double]
  eq : FixedArray[Int32]
  stride : Int32
  band : FixedArray[Double]
  area : Double
  quality : Double
}

///|
/// Material area and minimum corner Jacobian divided by nominal h² on
/// the full grid, including the continuation through holes.
pub fn Panel::geometry(self : Panel) -> (Double, Double) {
  (self.area, self.quality)
}

///|
fn corners(nx : Int32, e : Int32) -> FixedArray[Int32] {
  let a = 2 * (e + e / nx)
  let d = a + 2 * (nx + 1)
  [a, a + 2, d + 2, d]
}

///|
/// Map [0,1]² to the physical Q4. The four gradients are interleaved.
fn gradients(
  xy : FixedArray[Double],
  nodes : FixedArray[Int32],
  s : Double,
  t : Double,
  grad : FixedArray[Double],
) -> Double {
  let a = nodes[0]
  let b = nodes[1]
  let c = nodes[2]
  let d = nodes[3]
  let xs = (1.0 - t) * (xy[b] - xy[a]) + t * (xy[c] - xy[d])
  let ys = (1.0 - t) * (xy[b + 1] - xy[a + 1]) + t * (xy[c + 1] - xy[d + 1])
  let xt = (1.0 - s) * (xy[d] - xy[a]) + s * (xy[c] - xy[b])
  let yt = (1.0 - s) * (xy[d + 1] - xy[a + 1]) + s * (xy[c + 1] - xy[b + 1])
  let det = xs * yt - xt * ys
  if det <= 0.0 {
    return det
  }
  for i in 0..<4 {
    let ds = match i {
      0 => t - 1.0
      1 => 1.0 - t
      2 => t
      _ => -t
    }
    let dt = match i {
      0 => s - 1.0
      1 => -s
      2 => s
      _ => 1.0 - s
    }
    grad[2 * i] = (yt * ds - ys * dt) / det
    grad[2 * i + 1] = (xs * dt - xt * ds) / det
  }
  det
}

///|
fn gauss_pair() -> FixedArray[Double] {
  let r = 0.5 / 3.0.sqrt()
  [0.5 - r, 0.5 + r]
}

///|
/// Unit-height panel with equally spaced outer nodes and a fully clamped
/// left edge. For an axial patch, roller=true releases vertical movement
/// except at the origin. The outer contour must remain solid.
pub fn factor_panel(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  xy : FixedArray[Double],
  roller~ : Bool = false,
) -> Result[Panel, String] {
  if !panel_size(nx, ny, solid, xy) {
    return Err("invalid fitted panel dimensions")
  }
  let fixed = FixedArray::make(xy.length(), false)
  for y in 0..<(ny + 1) {
    let k = 2 * y * (nx + 1)
    fixed[k] = true
    fixed[k + 1] = !roller || y == 0
  }
  for i, on in solid {
    if !on &&
      (i % nx == 0 || i % nx == nx - 1 || i / nx == 0 || i / nx == ny - 1) {
      return Err("panel openings must be internal")
    }
  }
  factor_mapped(nx, ny, solid, xy, fixed, 1.0 / ny.to_double())
}

///|
fn panel_size(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  xy : FixedArray[Double],
) -> Bool {
  nx >= 1 &&
  ny >= 1 &&
  nx <= 240 &&
  ny <= 120 &&
  nx.min(ny) <= 72 &&
  nx * ny <= 12000 &&
  solid.length() == nx * ny &&
  xy.length() == 2 * (nx + 1) * (ny + 1)
}

///|
/// Physical Q4s on a regular logical grid with a fixed rectangular frame.
/// Cells outside the solid carry no stiffness. Prescribed nodes must stay
/// on their nominal lattice sites so the rigid-mode test remains exact.
pub fn factor_mapped(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  xy : FixedArray[Double],
  fixed : FixedArray[Bool],
  h : Double,
) -> Result[Panel, String] {
  if !panel_size(nx, ny, solid, xy) ||
    fixed.length() != xy.length() ||
    !h.is_finite() ||
    h < 1.0e-8 ||
    h > 1.0e8 {
    return Err("invalid mapped grid or spacing")
  }
  for i in 0..<(xy.length() / 2) {
    let x = i % (nx + 1)
    let y = i / (nx + 1)
    if !xy[2 * i].is_finite() || !xy[2 * i + 1].is_finite() {
      return Err("nonfinite panel coordinate")
    }
    let outer = x == 0 || x == nx || y == 0 || y == ny
    if outer || fixed[2 * i] || fixed[2 * i + 1] {
      if (xy[2 * i] - x.to_double() * h).abs() > 1.0e-12 * h ||
        (xy[2 * i + 1] - y.to_double() * h).abs() > 1.0e-12 * h {
        return Err("moved outer frame or support")
      }
    }
    if !outer {
      let a = i - y - 1 - nx
      if solid[a] == solid[a + nx + 1] &&
        solid[a + 1] == solid[a + nx] &&
        solid[a] != solid[a + 1] {
        return Err("pinched panel boundary")
      }
    }
  }
  let mesh = match solid_mesh(nx, ny, solid, fixed) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let (eq, count) = numbering(nx, ny, mesh.fixed)
  let stride = count.min(2 * (nx.min(ny) + 3))
  let band = FixedArray::make(count * stride, 0.0)
  let g = FixedArray::make(8, 0.0)
  let points = gauss_pair()
  let mut area = 0.0
  let mut quality = 1.0
  for e, on in solid {
    let nodes = corners(nx, e)
    // det J is affine. Checking all four corners bounds it everywhere.
    for k in 0..<4 {
      let q = gradients(xy, nodes, (k % 2).to_double(), (k / 2).to_double(), g) /
        (h * h)
      if !q.is_finite() || q < 0.025 {
        return Err("folded or thin panel element")
      }
      quality = quality.min(q)
    }
    if !on {
      continue
    }
    for s in points {
      for t in points {
        let weight = 0.25 * gradients(xy, nodes, s, t, g)
        area += weight
        for i in 0..<8 {
          let r = eq[nodes[i / 2] + i % 2]
          if r < 0 {
            continue
          }
          for j in 0..<8 {
            let delta = eq[nodes[j / 2] + j % 2] - r
            if delta < 0 {
              continue
            }
            let normal = if i % 2 == j % 2 { 1.0 } else { NU }
            band[r * stride + delta] += weight *
              (normal * g[i] * g[j] + 0.5 * (1.0 - NU) * g[i ^ 1] * g[j ^ 1]) /
              (1.0 - NU * NU)
          }
        }
      }
    }
  }
  if !decompose(band, count, stride) {
    return Err("invalid panel pivot")
  }
  Ok({ mesh, xy: xy.copy(), eq, stride, band, area, quality, })
}

///|
/// Signed physical stress from a displacement and physical shape gradients.
fn panel_stress(
  nodes : FixedArray[Int32],
  g : FixedArray[Double],
  u : FixedArray[Double],
) -> (Double, Double, Double) {
  let mut ex = 0.0
  let mut ey = 0.0
  let mut shear = 0.0
  for k, i in nodes {
    let dx = g[2 * k]
    let dy = g[2 * k + 1]
    ex += dx * u[i]
    ey += dy * u[i + 1]
    shear += dy * u[i] + dx * u[i + 1]
  }
  (
    (ex + NU * ey) / (1.0 - NU * NU),
    (ey + NU * ex) / (1.0 - NU * NU),
    0.5 * shear / (1.0 + NU),
  )
}

///|
/// Solve one load and independently integrate Bᵀσ to check free residuals.
/// Returns center tensors (xx, yy, xy), in physical stress units.
pub fn Panel::solve_tensor(
  self : Panel,
  force : FixedArray[Double],
) -> Result[(Solution, FixedArray[Double]), String] {
  if validate_load(self.mesh, force) is Some(e) {
    return Err(e)
  }
  let b = FixedArray::make(self.band.length() / self.stride, 0.0)
  for i, r in self.eq {
    if r >= 0 {
      b[r] = force[i]
    }
  }
  substitute(self.band, self.stride, b)
  let u = FixedArray::makei(force.length(), fn(i) {
    let r = self.eq[i]
    if r >= 0 {
      b[r]
    } else {
      0.0
    }
  })
  let reaction = FixedArray::makei(force.length(), fn(i) { -force[i] })
  let n = self.mesh.modulus.length()
  let ce = FixedArray::make(n, 0.0)
  let stress = FixedArray::make(n, 0.0)
  let tensor = FixedArray::make(3 * n, 0.0)
  let g = FixedArray::make(8, 0.0)
  let points = gauss_pair()
  let mut energy = 0.0
  for e, on in self.mesh.modulus {
    if on == 0.0 {
      continue
    }
    let nodes = corners(self.mesh.nx, e)
    for s in points {
      for t in points {
        let w = 0.25 * gradients(self.xy, nodes, s, t, g)
        let (x, y, z) = panel_stress(nodes, g, u)
        for k, i in nodes {
          let fx = w * (g[2 * k] * x + g[2 * k + 1] * z)
          let fy = w * (g[2 * k + 1] * y + g[2 * k] * z)
          reaction[i] += fx
          reaction[i + 1] += fy
          ce[e] += fx * u[i] + fy * u[i + 1]
        }
      }
    }
    energy += ce[e]
    ignore(gradients(self.xy, nodes, 0.5, 0.5, g))
    let (x, y, z) = panel_stress(nodes, g, u)
    tensor[3 * e] = x
    tensor[3 * e + 1] = y
    tensor[3 * e + 2] = z
    stress[e] = (x * x - x * y + y * y + 3.0 * z * z).sqrt()
    if !stress[e].is_finite() {
      return Err("nonfinite panel stress")
    }
  }
  let mut f2 = 0.0
  let mut r2 = 0.0
  let mut compliance = 0.0
  for i, r in self.eq {
    if !reaction[i].is_finite() {
      return Err("nonfinite panel reaction")
    }
    compliance += u[i] * force[i]
    if r >= 0 {
      f2 += force[i] * force[i]
      r2 += reaction[i] * reaction[i]
    }
  }
  let residual = (r2 / f2).sqrt()
  if !residual.is_finite() ||
    residual > 1.0e-8 ||
    !f2.is_finite() ||
    !energy.is_finite() ||
    !compliance.is_finite() ||
    compliance <= 0.0 ||
    (energy / compliance - 1.0).abs() > 1.0e-7 {
    return Err("panel equilibrium or work check failed")
  }
  Ok(
    (
      { displacement: u, reaction, ce, stress, compliance, energy, residual, },
      tensor,
    ),
  )
}

///|
/// One-sided tensors evaluated at edge midpoints. Edge 4e + k denotes
/// top, right, bottom, left for k = 0, 1, 2, 3 of solid element e.
pub fn Panel::edge_tensors(
  self : Panel,
  u : FixedArray[Double],
  edges : Array[Int32],
) -> Result[FixedArray[Double], String] {
  if u.length() != self.xy.length() {
    return Err("wrong panel displacement length")
  }
  let g = FixedArray::make(8, 0.0)
  let result = FixedArray::make(3 * edges.length(), 0.0)
  for i, edge in edges {
    let e = edge / 4
    if edge < 0 ||
      e >= self.mesh.modulus.length() ||
      self.mesh.modulus[e] == 0.0 {
      return Err("invalid panel edge")
    }
    let (s, t) = match edge % 4 {
      0 => (0.5, 0.0)
      1 => (1.0, 0.5)
      2 => (0.5, 1.0)
      _ => (0.0, 0.5)
    }
    let nodes = corners(self.mesh.nx, e)
    ignore(gradients(self.xy, nodes, s, t, g))
    let (x, y, z) = panel_stress(nodes, g, u)
    if !x.is_finite() || !y.is_finite() || !z.is_finite() {
      return Err("nonfinite edge stress")
    }
    result[3 * i] = x
    result[3 * i + 1] = y
    result[3 * i + 2] = z
  }
  Ok(result)
}
