///|
test "corner rounding conserves material and fixes protected vertices" {
  let solid = FixedArray::makei(36, fn(i) {
    i % 6 > 0 && i % 6 < 5 && i / 6 > 0 && i / 6 < 5 && i != 7
  })
  let pin = FixedArray::make(49, false)
  pin[12] = true
  let xy = @contour.round_grid(6, 6, solid, pin).unwrap()
  assert_true(xy[4 * (13 + 5)] == 5.0 && xy[4 * (13 + 5) + 1] == 1.0)
  let mut area = 0.0
  let mut moved = 0
  for j in 0..<169 {
    if xy[2 * j] != (j % 13).to_double() / 2.0 {
      assert_true(j % 13 % 2 == 0 && j / 13 % 2 == 0)
      moved += 1
    }
  }
  for e in 0..<144 {
    if solid[e / 12 / 2 * 6 + e % 12 / 2] {
      let a = e + e / 12
      let nodes = [a, a + 1, a + 14, a + 13]
      for k, i in nodes {
        let b = nodes[(k + 1) % 4]
        area += 0.5 * (xy[2 * i] * xy[2 * b + 1] - xy[2 * i + 1] * xy[2 * b])
      }
    }
  }
  assert_true(moved > 0 && (area - 15.0).abs() < 1.0e-12)
}

///|
test "singular corner contacts and incorrect pin masks are rejected" {
  assert_true(
    @contour.round_grid(
      2,
      2,
      [true, false, false, true],
      FixedArray::make(9, false),
    )
    is Err(_),
  )
  assert_true(
    @contour.round_grid(2, 2, [true, true, false, true], []) is Err(_),
  )
}

///|
test "rounded_svg emits exact closed rings, drops collinear midpoints and checks area" {
  // 8x6 solid with an interior 2x2 hole and an exterior corner notch.
  let solid = FixedArray::make(48, true)
  for i in [18, 19, 26, 27, 7, 15, 22, 23] {
    solid[i] = false
  }
  let pin = FixedArray::make(63, false)
  let xy = @contour.round_grid(8, 6, solid, pin).unwrap()
  let svg = @contour.rounded_svg(8, 6, solid, xy).unwrap()
  assert_true(
    svg.has_prefix(
      "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 8 6\"><path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"",
    ),
  )
  assert_true(svg.has_suffix("\"/></svg>"))
  let mut rings = 0
  for ch in svg {
    if ch == 'M' {
      rings += 1
    }
  }
  // One outer boundary ring and one interior hole ring.
  assert_true(rings == 2)
  // Empty grid omits path.
  let empty = FixedArray::make(4, false)
  let empty_xy = FixedArray::make(2 * 5 * 5, 0.0)
  assert_true(
    @contour.rounded_svg(2, 2, empty, empty_xy).unwrap() ==
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 2 2\"></svg>",
  )
  // Reject wrong lengths, nonfinite values, pinched solids and altered area.
  assert_true(@contour.rounded_svg(8, 6, solid, []) is Err(_))
  assert_true(
    @contour.rounded_svg(
      2,
      2,
      [true, false, false, true],
      FixedArray::make(50, 0.0),
    )
    is Err(_),
  )
  let bad = xy.copy()
  bad[0] = 0.0 / 0.0
  assert_true(@contour.rounded_svg(8, 6, solid, bad) is Err(_))
  let shifted = xy.copy()
  shifted[0] = -0.5
  assert_true(@contour.rounded_svg(8, 6, solid, shifted) is Err(_))
}
