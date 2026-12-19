///|
/// Exact union of closed unit squares in a row-major binary Q4 mesh.
/// Coordinates are integer node positions with y increasing downwards.
/// Only exposed edges are emitted. Contours meeting at a single corner
/// have separate closed subpaths. The even-odd fill retains nested holes.
/// An empty mesh of material produces an SVG without a path.
pub fn solid_svg(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
) -> Result[String, String] {
  if nx < 1 || ny < 1 || nx > 12000 / ny || nx * ny != solid.length() {
    return Err("Solid outline requires a matching grid of 1 to 12000 cells")
  }
  let w = nx + 1
  let nodes = w * (ny + 1)
  // Per node, store directed unit edges east, south, west and north.
  // Orient every exposed edge with the material on its right.
  let edges = FixedArray::make(4 * nodes, false)
  let mut count = 0
  for k, filled in solid {
    if !filled {
      continue
    }
    count += 1
    let x = k % nx
    let y = k / nx
    let a = y * w + x
    if y == 0 || !solid[k - nx] {
      edges[4 * a] = true
    }
    if x == nx - 1 || !solid[k + 1] {
      edges[4 * (a + 1) + 1] = true
    }
    if y == ny - 1 || !solid[k + nx] {
      edges[4 * (a + w + 1) + 2] = true
    }
    if x == 0 || !solid[k - 1] {
      edges[4 * (a + w) + 3] = true
    }
  }
  let step : FixedArray[Int32] = [1, w, -1, -w]
  let trail = FixedArray::make(nodes, 0)
  let position = FixedArray::make(nodes, -1)
  let path = StringBuilder()
  let mut twice_area = 0
  for start in 0..<edges.length() {
    if !edges[start] {
      continue
    }
    let mut edge = start
    let mut n = 1
    trail[0] = start / 4
    position[trail[0]] = 0
    while true {
      edges[edge] = false
      let direction = edge % 4
      let dest = edge / 4 + step[direction]
      let first = position[dest]
      if first >= 0 {
        // Splitting at a repeated vertex also separates a hole touching
        // the exterior at a point from the enclosing ring.
        twice_area += write_solid_ring(path, trail, first, n, w)
        for i in (first + 1)..<n {
          position[trail[i]] = -1
        }
        if first == 0 {
          position[dest] = -1
          break
        }
        n = first + 1
      } else {
        trail[n] = dest
        position[dest] = n
        n += 1
      }
      // At a diagonal contact the right turn stays on the same square.
      let right = 4 * dest + (direction + 1) % 4
      let straight = 4 * dest + direction
      let left = 4 * dest + (direction + 3) % 4
      edge = if edges[right] {
        right
      } else if edges[straight] {
        straight
      } else if edges[left] {
        left
      } else {
        return Err("Open solid boundary")
      }
    }
  }
  if twice_area != 2 * count {
    return Err("Solid boundary area disagrees with cell count")
  }
  let out = StringBuilder()
  out.write_string(
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \{nx} \{ny}\">",
  )
  if count > 0 {
    out.write_string("<path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"")
    out.write_string(path.to_string())
    out.write_string("\"/>")
  }
  out.write_string("</svg>")
  Ok(out.to_string())
}

///|
/// Keep only corners, including at the closing seam. Signed area is
/// accumulated in integer arithmetic, with clockwise rings positive.
fn write_solid_ring(
  out : StringBuilder,
  trail : FixedArray[Int32],
  start : Int32,
  end : Int32,
  width : Int32,
) -> Int32 {
  let mut first = true
  let mut area = 0
  let mut prev = trail[end - 1]
  for i in start..<end {
    let point = trail[i]
    let next = if i + 1 == end { trail[start] } else { trail[i + 1] }
    let x = point % width
    let y = point / width
    area += x * (next / width) - y * (next % width)
    if prev % width != next % width && prev / width != next / width {
      out.write_char(if first { 'M' } else { 'L' })
      out.write_object(x)
      out.write_char(' ')
      out.write_object(y)
      first = false
    }
    prev = point
  }
  out.write_char('Z')
  area
}
