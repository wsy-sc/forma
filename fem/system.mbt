///|
/// Opaque snapshot of a density field and its reduced stiffness factor.
/// Caller-owned input buffers may be mutated after factorization.
struct Factor {
  nx : Int32
  rho : FixedArray[Double]
  fixed : FixedArray[Bool]
  eq : FixedArray[Int32]
  stride : Int32
  band : FixedArray[Double]
}

///|
/// All vectors use row-major screen coordinates. Reaction stores Ku-f
/// including free-DOF residuals. ce is unscaled uₑᵀK₀uₑ per cell. Stress
/// is the center von Mises stress using the physical SIMP modulus.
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
fn validate_mesh(
  nx : Int32,
  ny : Int32,
  rho : FixedArray[Double],
  fixed : FixedArray[Bool],
) -> String? {
  if nx < 1 || ny < 1 || nx > 32768 / ny || nx.min(ny) > 128 {
    return Some("invalid or oversized Q4 grid")
  }
  if rho.length() != nx * ny || fixed.length() != 2 * (nx + 1) * (ny + 1) {
    return Some("density or support dimensions do not match the grid")
  }
  for d in rho {
    if !d.is_finite() || d < 0.0 || d > 1.0 {
      return Some("physical density must be finite and in [0, 1]")
    }
  }
  // A rigid mode is u = a - w*y, v = b + w*x. Two horizontal
  // supports at distinct y or two vertical ones at distinct x remove
  // the rotation. One constraint of each kind removes translations.
  let mut first_y = -1
  let mut first_x = -1
  let mut anchored = false
  let mut free = false
  for i = 0; i < fixed.length() / 2; i = i + 1 {
    if fixed[2 * i] {
      let y = i / (nx + 1)
      if first_y >= 0 && first_y != y {
        anchored = true
      }
      first_y = y
    } else {
      free = true
    }
    if fixed[2 * i + 1] {
      let x = i % (nx + 1)
      if first_x >= 0 && first_x != x {
        anchored = true
      }
      first_x = x
    } else {
      free = true
    }
  }
  if first_y < 0 || first_x < 0 || !anchored {
    return Some("supports leave a rigid translation or rotation free")
  }
  if !free {
    return Some("all degrees of freedom are constrained")
  }
  None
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
  if validate_mesh(nx, ny, rho, fixed) is Some(reason) {
    return Err(reason)
  }
  let (eq, count) = numbering(nx, ny, fixed)
  let stride = count.min(2 * (nx.min(ny) + 3))
  let band = assemble(nx, rho, eq, count, stride)
  if !decompose(band, count, stride) {
    return Err("stiffness factor has a nonpositive or nonfinite pivot")
  }
  Ok({ nx, rho: rho.copy(), fixed: fixed.copy(), eq, stride, band, })
}

///|
fn validate_load(
  fixed : FixedArray[Bool],
  force : FixedArray[Double],
) -> String? {
  if force.length() != fixed.length() {
    return Some("force dimensions do not match the grid")
  }
  let mut active = false
  for i = 0; i < force.length(); i = i + 1 {
    if !force[i].is_finite() {
      return Some("nonfinite force")
    }
    if !fixed[i] && force[i] != 0.0 {
      active = true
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
  if validate_load(self.fixed, force) is Some(reason) {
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
  match recover(self.nx, self.rho, self.fixed, force, u) {
    Ok(s) if s.compliance <= 0.0 || s.energy <= 0.0 =>
      Err("nonpositive work or energy at working precision")
    result => result
  }
}
