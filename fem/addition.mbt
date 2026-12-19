///|
/// Takahashi recursion for A = Uᵀ D U with unit upper triangular U.
/// For Z = A⁻¹, (UZ)ᵢⱼ = δᵢⱼ/Dᵢ for j >= i. Process rows backwards,
/// evaluating Zᵢᵢ last. The trailing neighbors of i all lie within one
/// band of each other, so no off-band entries of Z are needed.
fn selected_inverse(f : Factor) -> Result[FixedArray[Double], String] {
  let b = f.stride
  let n = f.band.length() / b
  let z = FixedArray::make(f.band.length(), 0.0)
  for i = n - 1; i >= 0; i = i - 1 {
    let row = i * b
    let stop = b.min(n - i)
    // Symmetric product of the trailing inverse block and the U row.
    // Read its packed upper triangle once, updating both destinations.
    for k = 1; k < stop; k = k + 1 {
      let u = f.band[row + k]
      let start = row + k * (b - 1)
      let mut sum = u * z[start + k]
      for j = k + 1; j < stop; j = j + 1 {
        let v = z[start + j]
        z[row + j] -= u * v
        sum += f.band[row + j] * v
      }
      z[row + k] -= sum
    }
    let mut diag = f.band[row]
    for k = 1; k < stop; k = k + 1 {
      diag -= f.band[row + k] * z[row + k]
    }
    if !diag.is_finite() || diag <= 0.0 {
      return Err("invalid selected inverse of solid stiffness")
    }
    z[row] = diag
  }
  Ok(z)
}

///|
/// Exact five-row square root B of the unit Q4 stiffness, K₀ = BᵀB.
/// Rows encode the two coupled axial strains, engineering shear and the
/// two bilinear modes. See the independent energy integral in recover().
fn addition_basis() -> FixedArray[Double] {
  let b = FixedArray::make(40, 0.0)
  let sx = [-1.0, 1.0, 1.0, -1.0]
  let sy = [-1.0, -1.0, 1.0, 1.0]
  let scale = 1.0 / (1.0 - NU * NU)
  let shear = 0.5 * (1.0 - NU)
  let bend = (scale * (1.0 + shear) / 12.0).sqrt()
  for j in 0..<4 {
    let x = 2 * j
    let y = x + 1
    b[x] = 0.5 * scale.sqrt() * sx[j]
    b[y] = 0.5 * scale.sqrt() * NU * sy[j]
    b[8 + y] = 0.5 * sy[j]
    b[16 + x] = 0.5 * (scale * shear).sqrt() * sy[j]
    b[16 + y] = 0.5 * (scale * shear).sqrt() * sx[j]
    b[24 + x] = bend * sx[j] * sy[j]
    b[32 + y] = bend * sx[j] * sy[j]
  }
  b
}

///|
/// Givens QR of the columns belonging to new, unrestrained equations.
/// A shared edge leaves at most four such columns, independent since a
/// rigid Q4 motion vanishing at both edge nodes is identically zero.
/// At equilibrium their coordinates minimize ||B u||², cancelling the
/// eliminated rows. The remaining rows give the condensed square root.
fn eliminate_column(b : FixedArray[Double], col : Int32, pivot : Int32) -> Bool {
  let p = 8 * pivot
  for row = pivot + 1; row < 5; row = row + 1 {
    let q = 8 * row
    let x = b[p + col]
    let y = b[q + col]
    if y == 0.0 {
      continue
    }
    let r = (x * x + y * y).sqrt()
    let c = x / r
    let s = y / r
    for j in 0..<8 {
      let u = b[p + j]
      let v = b[q + j]
      b[p + j] = c * u + s * v
      b[q + j] = c * v - s * u
    }
  }
  b[p + col].abs() > 1.0e-12
}

///|
/// If P extracts old free equations into element order, H = P A⁻¹ Pᵀ.
/// With condensed rows S, adding the element gives A + PᵀSᵀSP.
/// Woodbury yields ΔG = (SPU)ᵀ (I + SHSᵀ)⁻¹ (SPU), where U here is the
/// matrix of displacement columns. Only a local system of order <= 5
/// is factored. Absent and supported equations have zero rows in P.
fn addition_block(
  f : Factor,
  z : FixedArray[Double],
  basis : FixedArray[Double],
  dof : FixedArray[Int32],
  fixed : FixedArray[Bool],
  cases : Array[FixedArray[Double]],
) -> Result[FixedArray[Double], String] {
  let b = basis.copy()
  let mut cut = 0
  for j, d in dof {
    // The binary factor eliminates both fixed and unused nodes. The
    // caller's original support mask distinguishes new free equations.
    if f.eq[d] < 0 && !fixed[d] {
      if cut >= 4 || !eliminate_column(b, j, cut) {
        return Err("singular new-node condensation")
      }
      cut += 1
    }
  }
  let rank = 5 - cut
  // Form H Sᵀ directly. Even across a void or between different bodies,
  // every pair of local free equations is within the original band.
  let hs = FixedArray::make(8 * rank, 0.0)
  for j, dj in dof {
    let r = f.eq[dj]
    if r < 0 {
      continue
    }
    for k, dk in dof {
      let c = f.eq[dk]
      if c < 0 {
        continue
      }
      let first = r.min(c)
      let distance = r.max(c) - first
      if distance >= f.stride {
        return Err("addition exceeds selected inverse band")
      }
      let h = z[first * f.stride + distance]
      for t in 0..<rank {
        hs[j * rank + t] += h * b[(t + cut) * 8 + k]
      }
    }
  }
  let small = FixedArray::make(rank * rank, 0.0)
  for i in 0..<rank {
    for j = i; j < rank; j = j + 1 {
      let mut v = if i == j { 1.0 } else { 0.0 }
      for k in 0..<8 {
        v += b[(i + cut) * 8 + k] * hs[k * rank + j]
      }
      small[i * rank + j - i] = v
    }
  }
  if !decompose(small, rank, rank) {
    return Err("invalid local addition factor")
  }
  // For the local UᵀDU factor, Y = D⁻¹ᐟ² U⁻ᵀ SPU. Form YᵀY by
  // construction so that opposite cases retain signed cross terms.
  let m = cases.length()
  let y = FixedArray::make(m * rank, 0.0)
  for a, u in cases {
    let base = a * rank
    for i in 0..<rank {
      let mut v = 0.0
      for j, d in dof {
        v += b[8 * (i + cut) + j] * u[d]
      }
      y[base + i] += v
      let yi = y[base + i]
      for j = i + 1; j < rank; j = j + 1 {
        y[base + j] -= small[i * rank + j - i] * yi
      }
      y[base + i] = yi * small[i * rank].sqrt()
    }
  }
  let gain = FixedArray::make(m * m, 0.0)
  for i in 0..<m {
    for j = i; j < m; j = j + 1 {
      let mut value = 0.0
      for k in 0..<rank {
        value += y[i * rank + k] * y[j * rank + k]
      }
      if !value.is_finite() {
        return Err("nonfinite addition gain")
      }
      gain[i * m + j] = value
      gain[j * m + i] = value
    }
  }
  Ok(gain)
}

///|
/// Exact one-square compliance reductions for a binary factor. Supply the
/// original support flags, including any at currently inactive nodes, and
/// one to eight solved full-grid displacements in load order. Each result
/// is the symmetric, row-major matrix ΔG = G_before − G_after. An existing
/// cell, a cell without a shared edge or a cell creating point contact has
/// no entry. Design masks and material budgets are applied by the caller.
/// Work is O(nb²) for the selected inverse plus bounded local work per cell.
pub fn Factor::addition_gains(
  self : Factor,
  fixed : FixedArray[Bool],
  displacements : Array[FixedArray[Double]],
) -> Result[FixedArray[FixedArray[Double]?], String] {
  guard self.mesh.owner is Some(owner) else {
    return Err("addition gains require an exact solid factor")
  }
  if fixed.length() != self.eq.length() {
    return Err("support dimensions do not match the grid")
  }
  for i, constrained in fixed {
    if owner[i / 2] >= 0 && constrained != self.mesh.fixed[i] {
      return Err("active supports differ from the solid factor")
    }
  }
  if displacements.length() == 0 || displacements.length() > 8 {
    return Err("expected one to eight displacement fields")
  }
  for u in displacements {
    if u.length() != self.eq.length() {
      return Err("displacement dimensions do not match the grid")
    }
    for i, v in u {
      if !v.is_finite() || (self.mesh.fixed[i] && v != 0.0) {
        return Err("invalid solid displacement")
      }
    }
  }
  let nx = self.mesh.nx
  let mat = self.mesh.modulus
  let results : FixedArray[FixedArray[Double]?] = FixedArray::make(
    mat.length(),
    None,
  )
  let basis = addition_basis()
  let mut inverse : FixedArray[Double]? = None
  let stride = 2 * (nx + 1)
  let offsets = [0, 1, 2, 3, stride + 2, stride + 3, stride, stride + 1]
  let dof = FixedArray::make(8, 0)
  for e, value in mat {
    if value != 0.0 {
      continue
    }
    let x = e % nx
    let a = e + e / nx
    // Label the four shared edges with their component IDs. The new
    // square can merge those components but no additional corner body.
    let top = if e >= nx && mat[e - nx] != 0.0 { owner[a] } else { -1 }
    let right = if x + 1 < nx && mat[e + 1] != 0.0 { owner[a + 1] } else { -1 }
    let bottom = if e + nx < mat.length() && mat[e + nx] != 0.0 {
      owner[a + nx + 1]
    } else {
      -1
    }
    let left = if x > 0 && mat[e - 1] != 0.0 { owner[a] } else { -1 }
    if top < 0 && right < 0 && bottom < 0 && left < 0 {
      continue
    }
    let mut contact = false
    for j, offset in offsets {
      dof[j] = 2 * a + offset
      if j % 2 == 0 {
        let id = owner[dof[j] / 2]
        if id >= 0 && id != top && id != right && id != bottom && id != left {
          contact = true
        }
      }
    }
    if contact {
      continue
    }
    let z = match inverse {
      Some(z) => z
      None =>
        match selected_inverse(self) {
          Ok(z) => {
            inverse = Some(z)
            z
          }
          Err(e) => return Err(e)
        }
    }
    match addition_block(self, z, basis, dof, fixed, displacements) {
      Ok(gain) => results[e] = Some(gain)
      Err(reason) => return Err(reason)
    }
  }
  Ok(results)
}
