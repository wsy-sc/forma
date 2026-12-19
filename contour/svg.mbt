///|
/// Export a filled vector contour of cell-centered, row-major densities.
/// Coordinates use one unit per cell and y increasing downwards. The field
/// extends constantly from outer cell centers to the rectangular boundary.
/// Thresholds are inclusive. A sample on the level belongs to the solid.
/// A bilinear saddle connects the stronger diagonal; ties separate solids.
/// Rings are closed before rounding to 1e-5 cell and dropping zero-area
/// loops. The bounded grid has at most 12000 cells.
pub fn svg(
  nx : Int32,
  ny : Int32,
  density : FixedArray[Double],
  threshold : Double,
) -> Result[String, String] {
  if nx < 1 || ny < 1 || nx > 12000 / ny || nx * ny != density.length() {
    return Err("Contour requires a matching grid of 1 to 12000 cells")
  }
  if !threshold.is_finite() || threshold < 0.0 || threshold > 1.0 {
    return Err("Contour threshold must be a finite fraction in [0, 1]")
  }
  for v in density {
    if !v.is_finite() || v < 0.0 || v > 1.0 {
      return Err("Contour densities must be finite fractions in [0, 1]")
    }
  }
  let w = nx + 2
  let h = ny + 2
  let values = FixedArray::makei(w * h, fn(i) {
    let x = (i % w - 1).max(0).min(nx - 1)
    let y = (i / w - 1).max(0).min(ny - 1)
    density[y * nx + x] - threshold
  })
  let next = trace_grid(w, h, values)
  let path = StringBuilder()
  for start in 0..<next.length() {
    if next[start] < 0 {
      continue
    }
    let ring : Array[Point] = []
    let mut i = start
    while true {
      let p = vertex(i, w, h, values)
      if ring.last() != Some(p) {
        ring.push(p)
      }
      let j = next[i]
      next[i] = -1
      if j == start {
        break
      }
      if j < 0 || next[j] < 0 {
        return Err("Open contour encountered")
      }
      i = j
    }
    write_ring(path, ring)
  }
  let out = StringBuilder()
  out.write_string(
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \{nx} \{ny}\">",
  )
  if !path.is_empty() {
    out.write_string("<path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"")
    out.write_string(path.to_string())
    out.write_string("\"/>")
  }
  out.write_string("</svg>")
  Ok(out.to_string())
}

///|
/// Each sample owns three vertex IDs for its corner, the crossing on the
/// edge to its right, and the crossing below it. Shared IDs close the graph
/// exactly, including when distinct edges intersect at the same level point.
fn trace_grid(
  w : Int32,
  h : Int32,
  v : FixedArray[Double],
) -> FixedArray[Int32] {
  let next = FixedArray::make(3 * w * h, -1)
  fn border(a : Int32, b : Int32, crossing : Int32) -> Unit {
    if v[a] >= 0.0 {
      next[3 * a] = if v[b] >= 0.0 { 3 * b } else { crossing }
    } else if v[b] >= 0.0 {
      next[crossing] = 3 * b
    }
  }
  for j in 0..<(h - 1) {
    for i in 0..<(w - 1) {
      let a = j * w + i
      let b = a + 1
      let c = b + w
      let d = a + w
      let top = 3 * a + 1
      let right = 3 * b + 2
      let bottom = 3 * d + 1
      let left = 3 * a + 2
      if j == 0 {
        border(a, b, top)
      }
      if i == w - 2 {
        border(b, c, right)
      }
      if j == h - 2 {
        border(c, d, bottom)
      }
      if i == 0 {
        border(d, a, left)
      }
      // Clockwise bits TL, TR, BR, BL. Every segment keeps solid on
      // its right. For alternating signs the asymptotic decider compares
      // opposite products, rather than using the cell's mean value.
      let bits = (if v[a] >= 0.0 { 1 } else { 0 }) +
        (if v[b] >= 0.0 { 2 } else { 0 }) +
        (if v[c] >= 0.0 { 4 } else { 0 }) +
        (if v[d] >= 0.0 { 8 } else { 0 })
      match bits {
        1 => next[top] = left
        2 => next[right] = top
        3 => next[right] = left
        4 => next[bottom] = right
        5 =>
          if v[a] * v[c] > v[b] * v[d] {
            next[top] = right
            next[bottom] = left
          } else {
            next[top] = left
            next[bottom] = right
          }
        6 => next[bottom] = top
        7 => next[bottom] = left
        8 => next[left] = bottom
        9 => next[top] = bottom
        10 =>
          if v[b] * v[d] > v[a] * v[c] {
            next[right] = bottom
            next[left] = top
          } else {
            next[right] = top
            next[left] = bottom
          }
        11 => next[right] = bottom
        12 => next[left] = right
        13 => next[top] = right
        14 => next[left] = top
        _ => ()
      }
    }
  }
  next
}

///|
#derive(Eq)
priv struct Point {
  x : Int32
  y : Int32
}

///|
fn coordinate(i : Int32, n : Int32) -> Double {
  if i == 0 {
    0.0
  } else if i == n - 1 {
    (n - 2).to_double()
  } else {
    i.to_double() - 0.5
  }
}

///|
fn vertex(id : Int32, w : Int32, h : Int32, v : FixedArray[Double]) -> Point {
  let a = id / 3
  let i = a % w
  let j = a / w
  let mut x = coordinate(i, w)
  let mut y = coordinate(j, h)
  if id % 3 == 1 {
    x += (coordinate(i + 1, w) - x) * (v[a] / (v[a] - v[a + 1]))
  } else if id % 3 == 2 {
    y += (coordinate(j + 1, h) - y) * (v[a] / (v[a] - v[a + w]))
  }
  { x: (x * 100000.0 + 0.5).to_int(), y: (y * 100000.0 + 0.5).to_int(), }
}

///|
/// Integer coordinates keep collinear tests exact. Products use Double to
/// avoid Int overflow. The area bound gives |x*y| <= 12000 * 1e10 < 2^53.
fn cross(a : Point, b : Point, c : Point) -> Double {
  (b.x - a.x).to_double() * (c.y - a.y).to_double() -
  (b.y - a.y).to_double() * (c.x - a.x).to_double()
}

///|
fn write_ring(path : StringBuilder, points : Array[Point]) -> Unit {
  let mut n = points.length()
  if n < 3 {
    return
  }
  if points[n - 1] == points[0] {
    n -= 1
  }
  let mut area = 0.0
  for i in 2..<n {
    area += cross(points[0], points[i - 1], points[i])
  }
  if area == 0.0 {
    return
  }
  let mut first = true
  for i in 0..<n {
    let p = points[i]
    if cross(points[(i + n - 1) % n], p, points[(i + 1) % n]) == 0.0 {
      continue
    }
    path.write_char(if first { 'M' } else { 'L' })
    path.write_object(p.x.to_double() / 100000.0)
    path.write_char(' ')
    path.write_object(p.y.to_double() / 100000.0)
    first = false
  }
  path.write_char('Z')
}
