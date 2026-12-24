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
  let w = nx + 1
  let width = 2 * nx + 1
  let xy = FixedArray::makei(2 * width * (2 * ny + 1), fn(i) {
    (if i % 2 == 0 { i / 2 % width } else { i / 2 / width }).to_double() * 0.5
  })
  let next = FixedArray::make(pin.length(), -1)
  for i, on in solid {
    if !on {
      continue
    }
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
