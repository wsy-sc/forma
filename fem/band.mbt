///|
/// Return packed indices for the free equations. Along each strip the
/// shorter dimension varies fastest. Eliminating the supported DOFs before
/// assembly can only reduce the maximum distance between neighbors.
fn numbering(
  nx : Int32,
  ny : Int32,
  fixed : FixedArray[Bool],
) -> (FixedArray[Int32], Int32) {
  let eq = FixedArray::make(fixed.length(), -1)
  let mut count = 0
  let short = nx.min(ny) + 1
  for i = 0; i < fixed.length() / 2; i = i + 1 {
    let node = if nx <= ny { i } else { i % short * (nx + 1) + i / short }
    for k = 2 * node; k <= 2 * node + 1; k = k + 1 {
      if !fixed[k] {
        eq[k] = count
        count += 1
      }
    }
  }
  (eq, count)
}

///|
/// Packed upper triangle. Row i stores (i,i), (i,i+1), ... contiguously.
/// Local and global node order can differ, so select by equation number.
fn assemble(
  nx : Int32,
  modulus : FixedArray[Double],
  eq : FixedArray[Int32],
  count : Int32,
  stride : Int32,
) -> FixedArray[Double] {
  let band = FixedArray::make(stride * count, 0.0)
  let ke = unit_element()
  let p = 2 * (nx + 1)
  let offsets : FixedArray[Int32] = [0, 1, 2, 3, p + 2, p + 3, p, p + 1]
  let rows = FixedArray::make(8, 0)
  for e = 0; e < modulus.length(); e = e + 1 {
    let top = 2 * (e + e / nx)
    let young = modulus[e]
    if young == 0.0 {
      continue
    }
    for j = 0; j < 8; j = j + 1 {
      rows[j] = eq[top + offsets[j]]
    }
    for i = 0; i < 8; i = i + 1 {
      let r = rows[i]
      if r >= 0 {
        let base = r * stride
        for j = 0; j < 8; j = j + 1 {
          let d = rows[j] - r
          if d >= 0 {
            band[base + d] += young * ke[8 * i + j]
          }
        }
      }
    }
  }
  band
}

///|
/// In-place UᵀDU factorization, unit upper triangular U. The diagonal
/// stores 1/D. A nonpositive pivot is a hard failure; never regularize
/// an unstable model by adding artificial supports.
fn decompose(a : FixedArray[Double], n : Int32, stride : Int32) -> Bool {
  for i = 0; i < n; i = i + 1 {
    let row = i * stride
    let stop = stride.min(n - i)
    let pivot = a[row]
    if pivot <= 0.0 || !pivot.is_finite() {
      return false
    }
    let inv = 1.0 / pivot
    if !inv.is_finite() {
      return false
    }
    a[row] = inv
    for j = 1; j < stop; j = j + 1 {
      let v = a[row + j]
      if v != 0.0 {
        let u = v * inv
        let start = row + j * (stride - 1)
        // Preserve a[row+j] until its original value is used for the
        // diagonal contribution of the rank-one update.
        for k = j; k < stop; k = k + 1 {
          a[start + k] -= u * a[row + k]
        }
        a[row + j] = u
      }
    }
  }
  true
}

///|
/// Overwrite the reduced RHS, leaving the packed factors reusable.
fn substitute(
  a : FixedArray[Double],
  stride : Int32,
  b : FixedArray[Double],
) -> Unit {
  let n = b.length()
  for i = 0; i < n; i = i + 1 {
    let row = i * stride
    let stop = stride.min(n - i)
    let v = b[i]
    if v != 0.0 {
      for j = 1; j < stop; j = j + 1 {
        b[i + j] -= a[row + j] * v
      }
    }
  }
  for i = n - 1; i >= 0; i = i - 1 {
    let row = i * stride
    let stop = stride.min(n - i)
    let mut v = b[i] * a[row]
    for j = 1; j < stop; j = j + 1 {
      v -= a[row + j] * b[i + j]
    }
    b[i] = v
  }
}
