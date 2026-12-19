///|
/// The attainable volumes are fractions of the full rectangular design space.
/// The filter is stored once, as the free-to-free part of an affine map.
/// Private arrays belong to the domain. Callers may edit their original mask.
pub struct Domain {
  minimum : Double
  capacity : Double
  target : Double
  priv mask : FixedArray[Int32]
  priv row : FixedArray[Int32]
  priv col : FixedArray[Int32]
  priv weight : FixedArray[Double]
  priv offset : FixedArray[Double]
  priv dv : FixedArray[Double]
  priv allowance : Double
  priv fill : Double
}

///|
/// Row-major cell mask: 0 = free, 1 = void, 2 = solid. Radius in unit cells.
/// The material budget is an upper bound on the *physical* density mean.
/// A budget above capacity is allowed, and the unused fraction can be reported
/// by the host. A solid region can force nearby designable cells to contain
/// material too. That contribution is included in the feasibility check.
pub fn prepare(
  nx : Int32,
  ny : Int32,
  radius : Double,
  budget : Double,
  mask : FixedArray[Int32],
) -> Result[Domain, String] {
  if nx < 1 || ny < 1 || nx > mask.length() / ny || nx * ny != mask.length() {
    return Err("Mask length must equal nx * ny on a non-empty grid")
  }
  if !radius.is_finite() || radius < 1.0 || radius > 5.0 {
    return Err("Filter radius must be finite and between 1 and 5")
  }
  if !budget.is_finite() || budget < 0.0 || budget > 1.0 {
    return Err("Material budget must be a finite fraction in [0, 1]")
  }
  let n = mask.length()
  let reach = radius.to_int()
  let side = 2 * reach + 1
  let upper = side * side
  if n > 2147483647 / upper {
    return Err("Filter connectivity exceeds the index range")
  }
  let stencil = FixedArray::makei(upper, fn(k) {
    let dx = k % side - reach
    let dy = k / side - reach
    (radius - (dx * dx + dy * dy).to_double().sqrt()).max(0.0)
  })
  // Count nonzeros first. Neither fixed rows nor fixed columns need storage.
  let row = FixedArray::make(n + 1, 0)
  let offset = FixedArray::make(n, 0.0)
  let normal = FixedArray::make(n, 0.0)
  for i in 0..<n {
    row[i + 1] = row[i]
    match mask[i] {
      1 => continue
      2 => {
        offset[i] = 1.0
        continue
      }
      0 => ()
      _ => return Err("Unknown mask value at cell \{i}")
    }
    let x = i % nx
    let y = i / nx
    for k in 0..<upper {
      let w = stencil[k]
      if w == 0.0 {
        continue
      }
      let u = x + k % side - reach
      let v = y + k / side - reach
      if u < 0 || u >= nx || v < 0 || v >= ny {
        continue
      }
      // A permanent void still contributes to the normalization denominator.
      normal[i] += w
      match mask[v * nx + u] {
        0 => row[i + 1] += 1
        2 => offset[i] += w
        _ => ()
      }
    }
    offset[i] /= normal[i]
  }
  let col = FixedArray::make(row[n], 0)
  let weight = FixedArray::make(row[n], 0.0)
  let dv = FixedArray::make(n, 0.0)
  for i in 0..<n {
    if mask[i] != 0 {
      continue
    }
    let x = i % nx
    let y = i / nx
    let mut p = row[i]
    for k in 0..<upper {
      if stencil[k] == 0.0 {
        continue
      }
      let u = x + k % side - reach
      let v = y + k / side - reach
      if u < 0 || u >= nx || v < 0 || v >= ny {
        continue
      }
      let j = v * nx + u
      if mask[j] == 0 {
        let w = stencil[k] / normal[i]
        col[p] = j
        weight[p] = w
        dv[j] += w
        p += 1
      }
    }
  }
  let floor = sum(offset)
  let span = sum(dv)
  let minimum = floor / n.to_double()
  let capacity = ((floor + span) / n.to_double()).min(1.0)
  if budget < minimum {
    return Err(
      "Budget \{budget} is below the minimum physical fraction \{minimum}",
    )
  }
  let target = budget.min(capacity)
  let allowance = if target == capacity {
    span
  } else {
    (target * n.to_double() - floor).max(0.0)
  }
  let fill = if span > 0.0 { (allowance / span).min(1.0) } else { 0.0 }
  Ok({
    minimum,
    capacity,
    target,
    mask: mask.copy(),
    row,
    col,
    weight,
    offset,
    dv,
    allowance,
    fill,
  })
}

///|
/// Compensated sums keep all-solid and mixed-domain budget comparisons stable.
fn sum(values : FixedArray[Double]) -> Double {
  let mut total = 0.0
  let mut lost = 0.0
  for v in values {
    let corrected = v - lost
    let next = total + corrected
    lost = next - total - corrected
    total = next
  }
  total
}

///|
/// A feasible uniform free-field initialization, including affine offsets.
pub fn Domain::initial(self : Domain) -> FixedArray[Double] {
  FixedArray::makei(self.mask.length(), fn(i) {
    match self.mask[i] {
      1 => 0.0
      2 => 1.0
      _ => self.fill
    }
  })
}

///|
/// Physical density for a design of exactly nx * ny elements.
/// All designable entries must be in [0,1]. Masked input entries are ignored.
pub fn Domain::physical(
  self : Domain,
  x : FixedArray[Double],
) -> FixedArray[Double] {
  guard x.length() == self.mask.length() else { abort("Wrong design length") }
  let rho = self.offset.copy()
  for i in 0..<rho.length() {
    let mut r = rho[i]
    for p in self.row[i]..<self.row[i + 1] {
      r += self.weight[p] * x[self.col[p]]
    }
    // In exact arithmetic a convex average cannot exceed one.
    rho[i] = r.min(1.0)
  }
  rho
}

///|
/// Pull back a physical gradient with the exact transpose of the normalized
/// filter. Its fixed output rows and fixed input columns have zero derivative.
/// Input length must be nx * ny.
pub fn Domain::adjoint(
  self : Domain,
  g : FixedArray[Double],
) -> FixedArray[Double] {
  guard g.length() == self.mask.length() else { abort("Wrong gradient length") }
  let grad = FixedArray::make(g.length(), 0.0)
  for i in 0..<g.length() {
    for p in self.row[i]..<self.row[i + 1] {
      grad[self.col[p]] += self.weight[p] * g[i]
    }
  }
  grad
}
