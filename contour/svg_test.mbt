///|
fn expect_rings(s : String, count : Int32) -> Unit raise {
  assert_true(s.split("M").count() == count + 1)
  assert_true(s.split("Z").count() == count + 1)
  assert_false(
    s.contains("NaN") || s.contains("Infinity") || s.contains("<image"),
  )
}

///|
test "full and empty fields fill or clear exactly the original domain" {
  let full = @contour.svg(3, 2, FixedArray::make(6, 1.0), 0.5).unwrap()
  expect_rings(full, 1)
  assert_true(full.contains("viewBox=\"0 0 3 2\""))
  assert_true(full.contains("fill=\"#073c45\" fill-rule=\"evenodd\""))
  assert_true(full.contains("M0 0L3 0L3 2L0 2Z"))
  let empty = @contour.svg(3, 2, FixedArray::make(6, 0.0), 0.5).unwrap()
  expect_rings(empty, 0)
  assert_false(empty.contains("<path"))
  assert_true(empty.contains("viewBox=\"0 0 3 2\""))
}

///|
test "unit cells and straight edges interpolate from centers and clip to the box" {
  let column = @contour.svg(1, 2, [0.75, 0.25], 0.5).unwrap()
  assert_true(column.contains("M0 0L1 0L1 1L0 1Z"))
  let row = @contour.svg(2, 1, [0.25, 1.0], 0.5).unwrap()
  assert_true(row.contains("M0.83333 0L2 0L2 1L0.83333 1Z"))
  let one = @contour.svg(1, 1, [0.5], 0.5).unwrap()
  assert_true(one.contains("M0 0L1 0L1 1L0 1Z"))
}

///|
test "a center void cuts a diamond out of one compound path" {
  let rho = FixedArray::make(9, 1.0)
  rho[4] = 0.0
  let svg = @contour.svg(3, 3, rho, 0.5).unwrap()
  expect_rings(svg, 2)
  assert_true(svg.contains("M0 0L3 0L3 3L0 3ZM1.5 1L1 1.5L1.5 2L2 1.5Z"))
}

///|
test "a material island inside a hole has its own closed ring" {
  let rho = FixedArray::makei(5 * 5, fn(i) {
    let x = i % 5
    let y = i / 5
    if x == 0 || x == 4 || y == 0 || y == 4 || i == 12 {
      1.0
    } else {
      0.0
    }
  })
  let svg = @contour.svg(5, 5, rho, 0.5).unwrap()
  expect_rings(svg, 3)
  assert_true(svg.split("<path").count() == 2)
}

///|
test "asymptotic saddle decision and tie policy are invariant under reflection" {
  // Mean density favors solid, while the bilinear saddle favors void.
  for
    rho in [
      [0.99, 0.4, 0.4, 0.51],
      [0.4, 0.99, 0.51, 0.4],
      [1.0, 0.0, 0.0, 1.0],
      [0.0, 1.0, 1.0, 0.0],
    ] {
    expect_rings(
      @contour.svg(2, 2, [rho[0], rho[1], rho[2], rho[3]], 0.5).unwrap(),
      2,
    )
  }
  for rho in [[1.0, 0.4, 0.4, 1.0], [0.4, 1.0, 1.0, 0.4]] {
    expect_rings(
      @contour.svg(2, 2, [rho[0], rho[1], rho[2], rho[3]], 0.5).unwrap(),
      1,
    )
  }
}

///|
test "equality is inclusive and isolated zero-area level points disappear" {
  for level in [0.0, 0.5, 1.0] {
    let uniform = @contour.svg(3, 3, FixedArray::make(9, level), level).unwrap()
    assert_true(uniform.contains("M0 0L3 0L3 3L0 3Z"))
  }
  let isolated = FixedArray::make(9, 0.0)
  isolated[4] = 0.5
  expect_rings(@contour.svg(3, 3, isolated, 0.5).unwrap(), 0)
  let line = FixedArray::makei(9, fn(i) { if i % 3 == 1 { 0.5 } else { 0.0 } })
  expect_rings(@contour.svg(3, 3, line, 0.5).unwrap(), 0)
}

///|
test "all 81 low, level and high cases on a square close without invalid points" {
  for code in 0..<81 {
    let rho : FixedArray[Double] = [
      (code % 3).to_double() / 2.0,
      (code / 3 % 3).to_double() / 2.0,
      (code / 9 % 3).to_double() / 2.0,
      (code / 27).to_double() / 2.0,
    ]
    let svg = @contour.svg(2, 2, rho, 0.5).unwrap()
    assert_true(svg.split("M").count() == svg.split("Z").count())
    assert_false(svg.contains("NaN") || svg.contains("Infinity"))
  }
}

///|
test "12000 cells with a long boundary and 6000 disjoint pieces" {
  let wide = @contour.svg(12000, 1, FixedArray::make(12000, 1.0), 0.5).unwrap()
  assert_true(wide.contains("M0 0L12000 0L12000 1L0 1Z"))
  let checker = FixedArray::makei(12000, fn(i) {
    ((i % 200 + i / 200) % 2).to_double()
  })
  expect_rings(@contour.svg(200, 60, checker, 0.5).unwrap(), 6000)
}

///|
test "invalid shape, scale and non-finite fractions fail before tracing" {
  for (nx, ny) in [(0, 1), (1, 0), (-1, -1), (1, 2), (2147483647, 2147483647)] {
    assert_true(@contour.svg(nx, ny, [1.0], 0.5) is Err(_))
  }
  assert_true(
    @contour.svg(12001, 1, FixedArray::make(12001, 1.0), 0.5) is Err(_),
  )
  for v in [-0.1, 1.1, 0.0 / 0.0, 1.0 / 0.0, -1.0 / 0.0] {
    assert_true(@contour.svg(1, 1, [v], 0.5) is Err(_))
    assert_true(@contour.svg(1, 1, [0.5], v) is Err(_))
  }
}
