///|
/// Unit square, plane stress, unit thickness. Local order is top left, top
/// right, bottom right, bottom left, with interleaved x and y (down positive).
const NU : Double = 0.3

///|
const E_MIN : Double = 1.0e-9

///|
/// SIMP with fixed exponent 3. A void retains a small stiffness so its nodes
/// do not disappear as the optimization moves a boundary.
fn stiffness(rho : Double) -> Double {
  E_MIN + (1.0 - E_MIN) * rho * rho * rho
}

///|
/// Integrate Bᵀ D B using a tensor product of two Gauss points per axis.
/// The 1/2 side map supplies a Jacobian determinant of 1/4.
fn unit_element() -> FixedArray[Double] {
  let sx : FixedArray[Double] = [-1.0, 1.0, 1.0, -1.0]
  let sy : FixedArray[Double] = [-1.0, -1.0, 1.0, 1.0]
  let a = 1.0 / 3.0.sqrt()
  let k = FixedArray::make(64, 0.0)
  let ex = FixedArray::make(8, 0.0)
  let ey = FixedArray::make(8, 0.0)
  let g = FixedArray::make(8, 0.0)
  for xi in [-a, a] {
    for eta in [-a, a] {
      for node = 0; node < 4; node = node + 1 {
        let x = 2 * node
        let y = x + 1
        ex[x] = 0.5 * sx[node] * (1.0 + sy[node] * eta)
        ey[y] = 0.5 * sy[node] * (1.0 + sx[node] * xi)
        g[x] = ey[y]
        g[y] = ex[x]
      }
      for i = 0; i < 8; i = i + 1 {
        for j = i; j < 8; j = j + 1 {
          let normal = ex[i] * (ex[j] + NU * ey[j]) +
            ey[i] * (ey[j] + NU * ex[j])
          let shear = 0.5 * (1.0 - NU) * g[i] * g[j]
          k[8 * i + j] += 0.25 * (normal + shear) / (1.0 - NU * NU)
        }
      }
    }
  }
  for i = 0; i < 8; i = i + 1 {
    for j = 0; j < i; j = j + 1 {
      k[8 * i + j] = k[8 * j + i]
    }
  }
  k
}
