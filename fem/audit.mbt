///|
/// Audit any candidate displacement without assembling or solving a matrix.
/// Preconditions are checked, but an out-of-equilibrium candidate returns
/// its measured residual so the caller can explain the rejection.
pub fn audit(
  nx : Int32,
  ny : Int32,
  rho : FixedArray[Double],
  fixed : FixedArray[Bool],
  force : FixedArray[Double],
  u : FixedArray[Double],
) -> Result[Solution, String] {
  match simp_mesh(nx, ny, rho, fixed) {
    Err(reason) => Err(reason)
    Ok(mesh) => audit_mesh(mesh, force, u)
  }
}

///|
fn audit_mesh(
  mesh : Mesh,
  force : FixedArray[Double],
  u : FixedArray[Double],
) -> Result[Solution, String] {
  if validate_load(mesh, force) is Some(reason) {
    return Err(reason)
  }
  if u.length() != mesh.fixed.length() {
    return Err("displacement dimensions do not match the grid")
  }
  recover(mesh, force, u.copy())
}

///|
/// Closed-form verification for a unit square, independent of quadrature,
/// packed numbering and the linear solver. Each displacement component
/// has the form a + b*x + c*y + h*x*y in centered coordinates. The cross
/// term averages to zero and its squared derivatives integrate to h²/12.
/// Differentiating the resulting energy gives the four corner forces.
fn recover(
  mesh : Mesh,
  force : FixedArray[Double],
  u : FixedArray[Double],
  tensor? : FixedArray[Double],
) -> Result[Solution, String] {
  let nx = mesh.nx
  let fixed = mesh.fixed
  let residual_force = FixedArray::make(u.length(), 0.0)
  let mut work = 0.0
  let mut peak = 0.0
  for i = 0; i < u.length(); i = i + 1 {
    if !u[i].is_finite() {
      return Err("nonfinite displacement")
    }
    if fixed[i] && u[i] != 0.0 {
      return Err("prescribed displacement is not zero")
    }
    if !fixed[i] {
      peak = peak.max(force[i].abs())
    }
    work += force[i] * u[i]
  }
  let ce = FixedArray::make(mesh.modulus.length(), 0.0)
  let stress = FixedArray::make(mesh.modulus.length(), 0.0)
  let mut energy = 0.0
  let shear = 0.5 * (1.0 - NU)
  let scale = 1.0 / (1.0 - NU * NU)
  let bend = (1.0 + shear) / 12.0
  for e = 0; e < mesh.modulus.length(); e = e + 1 {
    let modulus = mesh.modulus[e]
    if modulus == 0.0 {
      continue
    }
    let a = 2 * (e + e / nx)
    let b = a + 2
    let d = a + 2 * (nx + 1)
    let c = d + 2
    let dx_top = u[b] - u[a]
    let dx_bottom = u[c] - u[d]
    let dy_left = u[d + 1] - u[a + 1]
    let dy_right = u[c + 1] - u[b + 1]
    let ex = 0.5 * (dx_top + dx_bottom)
    let ey = 0.5 * (dy_left + dy_right)
    let g = 0.5 *
      (
        u[d] -
        u[a] +
        (u[c] - u[b]) +
        (u[b + 1] - u[a + 1]) +
        (u[c + 1] - u[d + 1])
      )
    let hx = dx_bottom - dx_top
    let hy = dy_right - dy_left
    let xx = ex + NU * ey
    let yy = ey + NU * ex
    let xy = shear * g
    let k = modulus * scale
    ce[e] = scale * (xx * ex + yy * ey + xy * g + bend * (hx * hx + hy * hy))
    energy += modulus * ce[e]
    stress[e] = k * (xx * xx - xx * yy + yy * yy + 3.0 * xy * xy).sqrt()
    if tensor is Some(t) {
      t[3 * e] = k * xx
      t[3 * e + 1] = k * yy
      t[3 * e + 2] = k * xy
    }
    if !ce[e].is_finite() || !stress[e].is_finite() {
      return Err("nonfinite element energy or stress")
    }
    let rx = bend * hx
    let ry = bend * hy
    let left_x = 0.5 * (xx + xy)
    let left_y = 0.5 * (xy + yy)
    let right_x = 0.5 * (xx - xy)
    let right_y = 0.5 * (xy - yy)
    residual_force[a] += k * (rx - left_x)
    residual_force[a + 1] += k * (ry - left_y)
    residual_force[b] += k * (right_x - rx)
    residual_force[b + 1] += k * (right_y - ry)
    residual_force[c] += k * (rx + left_x)
    residual_force[c + 1] += k * (ry + left_y)
    residual_force[d] -= k * (right_x + rx)
    residual_force[d + 1] -= k * (right_y + ry)
  }
  let mut f2 = 0.0
  let mut r2 = 0.0
  for i = 0; i < u.length(); i = i + 1 {
    residual_force[i] -= force[i]
    if !residual_force[i].is_finite() {
      return Err("nonfinite internal force")
    }
    if !fixed[i] {
      let fs = force[i] / peak
      let rs = residual_force[i] / peak
      f2 += fs * fs
      r2 += rs * rs
    }
  }
  let residual = (r2 / f2).sqrt()
  if !residual.is_finite() || !work.is_finite() || !energy.is_finite() {
    return Err("nonfinite equilibrium diagnostic")
  }
  Ok({
    displacement: u,
    reaction: residual_force,
    ce,
    stress,
    compliance: work,
    energy,
    residual,
  })
}
