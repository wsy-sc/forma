///|
/// Parse only the promised absolute integer M/L/Z syntax. Check area
/// on the exported geometry and reconstruct every cell by scanline parity.
fn check_solid_svg(
  nx : Int32,
  ny : Int32,
  mask : FixedArray[Bool],
) -> Int32 raise {
  let svg = @contour.solid_svg(nx, ny, mask).unwrap()
  assert_true(svg.contains("viewBox=\"0 0 \{nx} \{ny}\""))
  assert_false(
    svg.contains("transform") || svg.contains("href") || svg.contains("<image"),
  )
  let mut cells = 0
  let mut perimeter = 0
  for i, filled in mask {
    if filled {
      cells += 1
      perimeter += 4
      if i % nx > 0 && mask[i - 1] {
        perimeter -= 2
      }
      if i >= nx && mask[i - nx] {
        perimeter -= 2
      }
    }
  }
  if cells == 0 {
    assert_false(svg.contains("<path"))
    return 0
  }
  assert_true(svg.split("<path").count() == 2)
  assert_true(svg.contains("fill-rule=\"evenodd\""))
  let (_, tail) = svg.split_once(" d=\"").unwrap()
  let (s, _) = tail.split_once("\"").unwrap()
  let mut pos = 0
  fn number() -> Int32 raise {
    let mut value = 0
    let begin = pos
    while pos < s.length() {
      let digit = s[pos].to_int() - 48
      if digit < 0 || digit > 9 {
        break
      }
      value = value * 10 + digit
      pos += 1
    }
    assert_true(pos > begin)
    value
  }
  let w = nx + 1
  let crossing = FixedArray::make(w * ny, false)
  let visited = FixedArray::make(w * (ny + 1), -1)
  let mut rings = 0
  let mut twice_area = 0
  let mut length = 0
  while pos < s.length() {
    let corners : Array[(Int32, Int32)] = []
    while pos < s.length() && s[pos] != "Z"[0] {
      assert_true(s[pos] == (if corners.is_empty() { "M"[0] } else { "L"[0] }))
      pos += 1
      let x = number()
      assert_true(s[pos] == " "[0])
      pos += 1
      let y = number()
      assert_true(x <= nx && y <= ny)
      let vertex = y * w + x
      assert_true(visited[vertex] != rings)
      visited[vertex] = rings
      corners.push((x, y))
    }
    assert_true(pos < s.length() && s[pos] == "Z"[0])
    pos += 1
    let n = corners.length()
    assert_true(n >= 4)
    for i in 0..<n {
      let (x, y) = corners[i]
      let (a, b) = corners[(i + 1) % n]
      let (u, v) = corners[(i + 2) % n]
      assert_true((a == x) != (b == y))
      assert_true(x != u && y != v)
      twice_area += x * b - y * a
      length += (a - x).abs() + (b - y).abs()
      if x == a {
        for row in y.min(b)..<y.max(b) {
          let k = row * w + x
          assert_false(crossing[k])
          crossing[k] = true
        }
      }
    }
    rings += 1
  }
  assert_true(twice_area == 2 * cells)
  assert_true(length == perimeter)
  for y in 0..<ny {
    let mut inside = false
    for x in 0..<nx {
      inside = inside != crossing[y * w + x]
      assert_true(inside == mask[y * nx + x])
    }
    assert_true(inside == crossing[y * w + nx])
  }
  rings
}

///|
test "binary outline keeps full cells and removes internal and collinear edges" {
  assert_true(check_solid_svg(2, 1, [false, false]) == 0)
  assert_true(check_solid_svg(1, 1, [true]) == 1)
  let filled = FixedArray::make(12, true)
  let svg = @contour.solid_svg(4, 3, filled).unwrap()
  assert_true(svg.contains("M0 0L4 0L4 3L0 3Z"))
  assert_true(check_solid_svg(4, 3, filled) == 1)
  let elbow : FixedArray[Bool] = [true, false, true, true]
  assert_true(check_solid_svg(2, 2, elbow) == 1)
  assert_true(
    @contour.solid_svg(2, 2, elbow)
    .unwrap()
    .contains("M0 0L1 0L1 1L2 1L2 2L0 2Z"),
  )
}

///|
test "diagonal contacts do not bridge adjacent corners or create self-touching rings" {
  assert_true(check_solid_svg(2, 2, [true, false, false, true]) == 2)
  assert_true(check_solid_svg(2, 2, [false, true, true, false]) == 2)
  let touching = FixedArray::make(9, true)
  touching[0] = false
  touching[4] = false
  assert_true(check_solid_svg(3, 3, touching) == 2)
}

///|
test "binary rings retain a square hole and island" {
  let shape = FixedArray::makei(25, fn(i) {
    let x = i % 5
    let y = i / 5
    x == 0 || x == 4 || y == 0 || y == 4 || i == 12
  })
  assert_true(check_solid_svg(5, 5, shape) == 3)
}

///|
test "all 512 three-by-three configurations round trip exactly" {
  for code in 0..<512 {
    let mask = FixedArray::makei(9, fn(i) { ((code >> i) & 1) != 0 })
    ignore(check_solid_svg(3, 3, mask))
  }
}

///|
test "maximum binary grid handles long straight runs and many diagonal contacts" {
  assert_true(check_solid_svg(1, 12000, FixedArray::make(12000, true)) == 1)
  let checker = FixedArray::makei(12000, fn(i) { (i % 200 + i / 200) % 2 == 0 })
  assert_true(check_solid_svg(200, 60, checker) == 6000)
}

///|
test "invalid binary mesh sizes fail before allocating the edge graph" {
  for (nx, ny) in [(0, 1), (1, 0), (-1, -1), (1, 2), (2147483647, 2147483647)] {
    assert_true(@contour.solid_svg(nx, ny, [true]) is Err(_))
  }
  assert_true(
    @contour.solid_svg(12001, 1, FixedArray::make(12001, true)) is Err(_),
  )
}
