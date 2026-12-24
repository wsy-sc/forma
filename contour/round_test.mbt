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
