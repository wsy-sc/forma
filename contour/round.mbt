///|
/// Trace oriented closed boundary loops on a binary cell grid.
/// Returns (rings, solid_cell_count). Positive orientation has material on
/// the right in screen axes (clockwise outer rings, counter-clockwise holes).
/// Rejects diagonal corner contacts (pinched nodes) and open boundaries.
fn trace_solid_rings(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
) -> Result[(Array[Array[Int32]], Int32), String] {
  if nx < 1 || ny < 1 || nx > 3000 / ny || solid.length() != nx * ny {
    return Err("invalid corner grid")
  }
  let w = nx + 1
  let next = FixedArray::make(w * (ny + 1), -1)
  let mut count = 0
  for i, on in solid {
    if !on {
      continue
    }
    count += 1
    let a = i + i / nx
    let vertices : FixedArray[Int32] = [a, a + 1, a + 1 + w, a + w]
    let exposed : FixedArray[Bool] = [
      i < nx || !solid[i - nx],
      i % nx == nx - 1 || !solid[i + 1],
      i >= solid.length() - nx || !solid[i + nx],
      i % nx == 0 || !solid[i - 1],
    ]
    for k, edge in exposed {
      if !edge {
        continue
      }
      let j = vertices[k]
      if next[j] >= 0 {
        return Err("pinched boundary at a grid node")
      }
      next[j] = vertices[(k + 1) % 4]
    }
  }
  let rings = []
  for seed in 0..<next.length() {
    if next[seed] < 0 {
      continue
    }
    let ring = []
    let mut j = seed
    while true {
      let dest = next[j]
      if dest < 0 {
        return Err("open solid ring")
      }
      next[j] = -1
      ring.push(j)
      if dest == seed {
        break
      }
      j = dest
    }
    rings.push(ring)
  }
  Ok((rings, count))
}

///|
/// Double the logical resolution, leaving every edge midpoint fixed.
/// Move eligible right-angle corners toward their two neighbors.
/// On each ring a shift (±d,±d) transfers exactly d/2 units of area.
/// Pair opposite turns by total distance to keep each ring's signed area.
/// The caller pins load nodes, prescribed nodes and corners of locked cells.
pub fn round_grid(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  pin : FixedArray[Bool],
) -> Result[FixedArray[Double], String] {
  if nx < 1 ||
    ny < 1 ||
    nx > 3000 / ny ||
    solid.length() != nx * ny ||
    pin.length() != (nx + 1) * (ny + 1) {
    return Err("invalid corner grid")
  }
  let (rings, _) = match trace_solid_rings(nx, ny, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let w = nx + 1
  let width = 2 * nx + 1
  let xy = FixedArray::makei(2 * width * (2 * ny + 1), fn(i) {
    (if i % 2 == 0 { i / 2 % width } else { i / 2 / width }).to_double() * 0.5
  })
  for ring in rings {
    let turns : Array[(Int32, Int32, Int32, Int32)] = []
    let mut positive = 0
    let mut negative = 0
    let n = ring.length()
    for k, b in ring {
      let x = b % w
      let y = b / w
      if pin[b] || x == 0 || x == nx || y == 0 || y == ny {
        continue
      }
      let a = ring[(k + n - 1) % n]
      let c = ring[(k + 1) % n]
      let dx = x - a % w
      let dy = y - a / w
      let ex = c % w - x
      let ey = c / w - y
      let turn = dx * ey - dy * ex
      if turn == 0 {
        continue
      }
      if turn > 0 {
        positive += 1
      } else {
        negative += 1
      }
      turns.push((4 * (y * width + x), ex - dx, ey - dy, turn))
    }
    if positive == 0 || negative == 0 {
      continue
    }
    let amount = 0.1875 * positive.min(negative).to_double()
    for (i, dx, dy, turn) in turns {
      let d = amount / (if turn > 0 { positive } else { negative }).to_double()
      xy[i] += dx.to_double() * d
      xy[i + 1] += dy.to_double() * d
    }
  }
  Ok(xy)
}

///|
fn write_scaled(out : StringBuilder, q : Int64) -> Unit {
  if q == 0L {
    out.write_char('0')
    return
  }
  let mag = if q < 0L {
    out.write_char('-')
    -q
  } else {
    q
  }
  out.write_object(mag / 1_000_000L)
  let frac = mag % 1_000_000L
  if frac != 0L {
    out.write_char('.')
    let digits = FixedArray::make(6, '0')
    let mut rem = frac
    for i = 5; i >= 0; i = i - 1 {
      digits[i] = (48L + rem % 10L).to_int().unsafe_to_char()
      rem /= 10L
    }
    let mut end = 5
    while end > 0 && digits[end] == '0' {
      end -= 1
    }
    for i in 0..<(end + 1) {
      out.write_char(digits[i])
    }
  }
}

///|
fn collinear_q(
  ax : Int64,
  ay : Int64,
  bx : Int64,
  by : Int64,
  cx : Int64,
  cy : Int64,
) -> Bool {
  let dx1 = bx - ax
  let dy1 = by - ay
  let dx2 = cx - bx
  let dy2 = cy - by
  if dx1.abs() > 2_000_000_000L ||
    dy1.abs() > 2_000_000_000L ||
    dx2.abs() > 2_000_000_000L ||
    dy2.abs() > 2_000_000_000L {
    return false
  }
  dx1 * dy2 - dy1 * dx2 == 0L
}

///|
/// Export the exact doubled-grid polygon boundary implied by `solid` and
/// rounded coordinates `xy`. Coordinates are quantized deterministically to
/// 1e-6 so all backends emit byte-identical SVG. Collinear vertices are
/// dropped and both continuous and quantized signed areas are checked.
pub fn rounded_svg(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  xy : FixedArray[Double],
) -> Result[String, String] {
  if nx < 1 || ny < 1 || nx > 3000 / ny || solid.length() != nx * ny {
    return Err("invalid corner grid")
  }
  let width = 2 * nx + 1
  if xy.length() != 2 * width * (2 * ny + 1) {
    return Err("rounded coordinate length mismatch")
  }
  for v in xy {
    if !v.is_finite() || v.abs() > 1.0e5 {
      return Err("invalid rounded coordinate")
    }
  }
  let (rings, count) = match trace_solid_rings(nx, ny, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let out = StringBuilder()
  out.write_string(
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \{nx} \{ny}\">",
  )
  if count == 0 {
    out.write_string("</svg>")
    return Ok(out.to_string())
  }
  let w = nx + 1
  let path = StringBuilder()
  let mut area_c = 0.0
  let mut area_q = 0.0
  for ring in rings {
    let n = ring.length()
    let m = 2 * n
    let qx = FixedArray::make(m, 0L)
    let qy = FixedArray::make(m, 0L)
    let cx = FixedArray::make(m, 0.0)
    let cy = FixedArray::make(m, 0.0)
    for k, a in ring {
      let b = ring[(k + 1) % n]
      let da = 2 * (a / w * width + a % w)
      let db = 2 * (b / w * width + b % w)
      let mid = (da + db) / 2
      for j in 0..<2 {
        let node = if j == 0 { da } else { mid }
        let x = xy[2 * node]
        let y = xy[2 * node + 1]
        cx[2 * k + j] = x
        cy[2 * k + j] = y
        qx[2 * k + j] = (x * 1_000_000.0).round().to_int64()
        qy[2 * k + j] = (y * 1_000_000.0).round().to_int64()
      }
    }
    let mut ring_c = 0.0
    for i in 1..<(m - 1) {
      ring_c += (cx[i] - cx[0]) * (cy[i + 1] - cy[0]) -
        (cy[i] - cy[0]) * (cx[i + 1] - cx[0])
    }
    area_c += 0.5 * ring_c
    let ux = []
    let uy = []
    for i in 0..<m {
      if ux.is_empty() ||
        ux[ux.length() - 1] != qx[i] ||
        uy[uy.length() - 1] != qy[i] {
        ux.push(qx[i])
        uy.push(qy[i])
      }
    }
    if ux.length() > 1 &&
      ux[ux.length() - 1] == ux[0] &&
      uy[uy.length() - 1] == uy[0] {
      ignore(ux.pop())
      ignore(uy.pop())
    }
    let kept_x = []
    let kept_y = []
    let ulen = ux.length()
    for i in 0..<ulen {
      let prev = (i + ulen - 1) % ulen
      let next = (i + 1) % ulen
      if !collinear_q(ux[prev], uy[prev], ux[i], uy[i], ux[next], uy[next]) {
        kept_x.push(ux[i])
        kept_y.push(uy[i])
      }
    }
    let klen = kept_x.length()
    if klen < 3 {
      return Err("degenerate rounded boundary ring")
    }
    let mut ring_q = 0.0
    for i in 1..<(klen - 1) {
      ring_q += (kept_x[i] - kept_x[0]).to_double() *
        (kept_y[i + 1] - kept_y[0]).to_double() -
        (kept_y[i] - kept_y[0]).to_double() *
        (kept_x[i + 1] - kept_x[0]).to_double()
    }
    area_q += 0.5 * ring_q / 1.0e12
    for i in 0..<klen {
      path.write_char(if i == 0 { 'M' } else { 'L' })
      write_scaled(path, kept_x[i])
      path.write_char(' ')
      write_scaled(path, kept_y[i])
    }
    path.write_char('Z')
  }
  let target = count.to_double()
  if !area_c.is_finite() || (area_c - target).abs() > 1.0e-8 * target {
    return Err("rounded boundary area disagrees with cell count")
  }
  if !area_q.is_finite() || (area_q - target).abs() > 1.0e-5 * target {
    return Err("quantized rounded boundary area disagrees with cell count")
  }
  out.write_string("<path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"")
  out.write_string(path.to_string())
  out.write_string("\"/></svg>")
  Ok(out.to_string())
}
