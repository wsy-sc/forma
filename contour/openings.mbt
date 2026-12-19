///|
/// Moments of a closed polygon with implicit last-to-first edge.
/// Positive orientation has the opening on the right in screen axes.
fn moments(points : FixedArray[Double]) -> (Double, Double, Double) {
  let mut area = 0.0
  let mut mx = 0.0
  let mut my = 0.0
  for i in 0..<(points.length() / 2) {
    let a = 2 * i
    let b = (a + 2) % points.length()
    let cross = points[a] * points[b + 1] - points[b] * points[a + 1]
    area += cross
    mx += cross * (points[a] + points[b])
    my += cross * (points[a + 1] + points[b + 1])
  }
  (0.5 * area, mx / (3.0 * area), my / (3.0 * area))
}

///|
/// Evaluate the periodic uniform cubic B-spline at knots and half knots.
/// Restore area and centroid on the *sampled polygon* that will be meshed.
fn fit_ring(ring : Array[Int32], width : Int32) -> FixedArray[Double] {
  let n = ring.length()
  let raw = FixedArray::makei(2 * n, fn(i) {
    let p = ring[i / 2]
    (if i % 2 == 0 { p % width } else { p / width }).to_double()
  })
  // One cyclic averaging pass suppresses the alternating staircase mode.
  let controls = FixedArray::makei(2 * n, fn(k) {
    (raw[(k + 2 * n - 2) % (2 * n)] + 6.0 * raw[k] + raw[(k + 2) % (2 * n)]) /
    8.0
  })
  let curve = FixedArray::makei(4 * n, fn(i) {
    let k = 2 * (i / 4) + i % 2
    let p = controls[(k + 2 * n - 2) % (2 * n)]
    let a = controls[k]
    let b = controls[(k + 2) % (2 * n)]
    let c = controls[(k + 4) % (2 * n)]
    if i % 4 < 2 {
      (p + 4.0 * a + b) / 6.0
    } else {
      (p + 23.0 * (a + b) + c) / 48.0
    }
  })
  let (area, x, y) = moments(raw)
  let (sample, u, v) = moments(curve)
  let scale = (area / sample).sqrt()
  for i, p in curve {
    curve[i] = if i % 2 == 0 {
      x + scale * (p - u)
    } else {
      y + scale * (p - v)
    }
  }
  curve
}

///|
/// Return interleaved coordinates on a doubled logical grid, in units
/// of the original cell size. The outer rim must be solid. Topological
/// validity of the resulting embedding still requires a Jacobian check.
pub fn opening_grid(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
) -> Result[FixedArray[Double], String] {
  if nx < 3 || ny < 3 || nx > 3000 / ny || nx * ny != solid.length() {
    return Err("invalid opening grid")
  }
  let w = nx + 1
  let next = FixedArray::make(w * (ny + 1), -1)
  let mut count = 0
  for i, on in solid {
    if on {
      continue
    }
    if i % nx == 0 || i % nx == nx - 1 || i / nx == 0 || i / nx == ny - 1 {
      return Err("opening meets exterior")
    }
    let a = i + i / nx
    let corners : FixedArray[Int32] = [a, a + 1, a + 1 + w, a + w]
    let offsets : FixedArray[Int32] = [-nx, 1, nx, -1]
    for k, j in offsets {
      if solid[i + j] {
        let from = corners[k]
        if next[from] >= 0 {
          return Err("openings touch at a point")
        }
        next[from] = corners[(k + 1) % 4]
        count += 1
      }
    }
  }
  if count == 0 {
    return Err("expected an internal opening")
  }
  let width = 2 * nx + 1
  let xy = FixedArray::makei(2 * width * (2 * ny + 1), fn(i) {
    (if i % 2 == 0 { i / 2 % width } else { i / 2 / width }).to_double() * 0.5
  })
  let rim = FixedArray::make(xy.length() / 2, false)
  fn doubled(p : Int32) -> Int32 {
    2 * (p / w * width + p % w)
  }
  for seed in 0..<next.length() {
    if next[seed] < 0 {
      continue
    }
    let ring = []
    let mut p = seed
    while true {
      ring.push(p)
      let dest = next[p]
      if dest < 0 {
        return Err("open ring")
      }
      next[p] = -1
      if dest == seed {
        break
      }
      p = dest
    }
    let curve = fit_ring(ring, w)
    let (area, _, _) = moments(curve)
    if !area.is_finite() || area <= 0.0 {
      return Err("invalid or nested opening")
    }
    for i, a in ring {
      let left = doubled(a)
      let right = doubled(ring[(i + 1) % ring.length()])
      for j in 0..<2 {
        let node = if j == 0 { left } else { (left + right) / 2 }
        rim[node] = true
        xy[2 * node] = curve[4 * i + 2 * j]
        xy[2 * node + 1] = curve[4 * i + 2 * j + 1]
      }
    }
  }
  // Share one midpoint per interior edge. Fill centers from the two
  // horizontal edges, including any displaced boundary midpoints.
  for stride in [1, width] {
    for j in 0..<rim.length() {
      if rim[j] ||
        (if stride == 1 { j % width } else { j / width }) % 2 == 0 ||
        (stride == 1 && j / width % 2 != 0) {
        continue
      }
      for k in 0..<2 {
        xy[2 * j + k] = 0.5 *
          (xy[2 * (j - stride) + k] + xy[2 * (j + stride) + k])
      }
    }
  }
  Ok(xy)
}
