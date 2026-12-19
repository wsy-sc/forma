///|
/// Physical element moduli and homogeneous constraints for one analysis.
/// A SIMP rectangle has a single component. Exact solids label each node
/// with its component index, reserving -1 for nodes outside the geometry.
priv struct Mesh {
  nx : Int32
  modulus : FixedArray[Double]
  fixed : FixedArray[Bool]
  owner : FixedArray[Int32]?
}

///|
/// Opaque snapshot of a mesh and its reduced stiffness factor.
/// Caller-owned input buffers may be mutated after factorization.
struct Factor {
  mesh : Mesh
  eq : FixedArray[Int32]
  stride : Int32
  band : FixedArray[Double]
}

///|
/// All vectors use row-major screen coordinates. Reaction stores Ku-f
/// including free-DOF residuals. ce is unscaled uₑᵀK₀uₑ per cell. Stress
/// is the center von Mises stress using the physical element modulus.
/// Energy here means uᵀKu (twice stored strain energy).
pub struct Solution {
  displacement : FixedArray[Double]
  reaction : FixedArray[Double]
  ce : FixedArray[Double]
  stress : FixedArray[Double]
  compliance : Double
  energy : Double
  residual : Double
}

///|
fn validate_cells(nx : Int32, ny : Int32, n : Int32) -> String? {
  if nx < 1 || ny < 1 || nx > 32768 / ny || nx.min(ny) > 128 {
    return Some("invalid or oversized Q4 grid")
  }
  if n != nx * ny {
    return Some("cell dimensions do not match the grid")
  }
  None
}

///|
fn validate_shape(
  nx : Int32,
  ny : Int32,
  n : Int32,
  fixed : FixedArray[Bool],
) -> String? {
  if validate_cells(nx, ny, n) is Some(reason) {
    return Some(reason)
  }
  if fixed.length() != 2 * (nx + 1) * (ny + 1) {
    return Some("support dimensions do not match the grid")
  }
  None
}

///|
/// For each body a rigid mode is u = a - w*y, v = b + w*x. Two horizontal
/// supports at distinct y or two vertical ones at distinct x remove the
/// rotation. One constraint of each kind removes translations.
fn validate_supports(
  nx : Int32,
  fixed : FixedArray[Bool],
  owner : FixedArray[Int32]?,
  count : Int32,
) -> String? {
  let first_y = FixedArray::make(count, -1)
  let first_x = FixedArray::make(count, -1)
  let anchored = FixedArray::make(count, false)
  let mut free = false
  for i = 0; i < fixed.length() / 2; i = i + 1 {
    let id = match owner {
      None => 0
      Some(ids) => ids[i]
    }
    if id < 0 {
      continue
    }
    if fixed[2 * i] {
      let y = i / (nx + 1)
      if first_y[id] >= 0 && first_y[id] != y {
        anchored[id] = true
      }
      first_y[id] = y
    } else {
      free = true
    }
    if fixed[2 * i + 1] {
      let x = i % (nx + 1)
      if first_x[id] >= 0 && first_x[id] != x {
        anchored[id] = true
      }
      first_x[id] = x
    } else {
      free = true
    }
  }
  for id = 0; id < count; id = id + 1 {
    if first_y[id] < 0 || first_x[id] < 0 || !anchored[id] {
      return match owner {
        None => Some("supports leave a rigid translation or rotation free")
        Some(_) => Some("unanchored solid component has a free rigid mode")
      }
    }
  }
  if !free {
    return Some("all degrees of freedom are constrained")
  }
  None
}

///|
fn simp_mesh(
  nx : Int32,
  ny : Int32,
  rho : FixedArray[Double],
  fixed : FixedArray[Bool],
) -> Result[Mesh, String] {
  if validate_shape(nx, ny, rho.length(), fixed) is Some(reason) {
    return Err(reason)
  }
  let modulus = FixedArray::make(rho.length(), 0.0)
  for i, d in rho {
    if !d.is_finite() || d < 0.0 || d > 1.0 {
      return Err("physical density must be finite and in [0, 1]")
    }
    modulus[i] = stiffness(d)
  }
  if validate_supports(nx, fixed, None, 1) is Some(reason) {
    return Err(reason)
  }
  Ok({ nx, modulus, fixed: fixed.copy(), owner: None, })
}

///|
/// Assemble and factor one unit-cell Q4 plane-stress problem. A maximum
/// of 32768 cells and 128 cells along the shorter side bounds memory.
pub fn factor(
  nx : Int32,
  ny : Int32,
  rho : FixedArray[Double],
  fixed : FixedArray[Bool],
) -> Result[Factor, String] {
  match simp_mesh(nx, ny, rho, fixed) {
    Err(reason) => Err(reason)
    Ok(mesh) => factor_mesh(mesh, ny)
  }
}

///|
fn factor_mesh(mesh : Mesh, ny : Int32) -> Result[Factor, String] {
  let (eq, count) = numbering(mesh.nx, ny, mesh.fixed)
  let stride = count.min(2 * (mesh.nx.min(ny) + 3))
  let band = assemble(mesh.nx, mesh.modulus, eq, count, stride)
  if !decompose(band, count, stride) {
    return Err("stiffness factor has a nonpositive or nonfinite pivot")
  }
  Ok({ mesh, eq, stride, band, })
}

///|
fn validate_load(mesh : Mesh, force : FixedArray[Double]) -> String? {
  if force.length() != mesh.fixed.length() {
    return Some("force dimensions do not match the grid")
  }
  let mut active = false
  for i = 0; i < force.length(); i = i + 1 {
    if !force[i].is_finite() {
      return Some("nonfinite force")
    }
    if force[i] != 0.0 {
      if mesh.owner is Some(ids) && ids[i / 2] < 0 {
        return Some("inactive load at a node outside solid geometry")
      }
      if !mesh.fixed[i] {
        active = true
      }
    }
  }
  if !active {
    return Some("no load on a free degree of freedom")
  }
  None
}

///|
/// Solve one load case and recover its independent equilibrium diagnostics.
pub fn Factor::solve(
  self : Factor,
  force : FixedArray[Double],
) -> Result[Solution, String] {
  self.solve_field(force, None)
}

///|
/// Solve once and retain the signed center stresses in triples
/// (sigma_x, sigma_y, tau_xy). Void cells have three zero entries.
/// Unlike equivalent stress, these components superpose linearly.
pub fn Factor::solve_tensor(
  self : Factor,
  force : FixedArray[Double],
) -> Result[(Solution, FixedArray[Double]), String] {
  let tensor = FixedArray::make(3 * self.mesh.modulus.length(), 0.0)
  match self.solve_field(force, Some(tensor)) {
    Err(e) => Err(e)
    Ok(s) => Ok((s, tensor))
  }
}

///|
fn Factor::solve_field(
  self : Factor,
  force : FixedArray[Double],
  tensor : FixedArray[Double]?,
) -> Result[Solution, String] {
  if validate_load(self.mesh, force) is Some(reason) {
    return Err(reason)
  }
  let reduced = FixedArray::make(self.band.length() / self.stride, 0.0)
  for i = 0; i < self.eq.length(); i = i + 1 {
    if self.eq[i] >= 0 {
      reduced[self.eq[i]] = force[i]
    }
  }
  substitute(self.band, self.stride, reduced)
  let u = FixedArray::make(self.eq.length(), 0.0)
  for i = 0; i < self.eq.length(); i = i + 1 {
    if self.eq[i] >= 0 {
      u[i] = reduced[self.eq[i]]
    }
  }
  match recover(self.mesh, force, u, tensor?) {
    Ok(s) if s.compliance <= 0.0 || s.energy <= 0.0 =>
      Err("nonpositive work or energy at working precision")
    result => result
  }
}
