///|
test "unit element is symmetric with three rigid null vectors" {
  let k = unit_element()
  let modes : Array[FixedArray[Double]] = [
    [1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0],
    [0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0],
    [0.0, 0.0, 0.0, 1.0, -1.0, 1.0, -1.0, 0.0],
  ]
  for i = 0; i < 8; i = i + 1 {
    for mode in modes {
      let mut v = 0.0
      for j = 0; j < 8; j = j + 1 {
        assert_true(k[8 * i + j] == k[8 * j + i])
        v += k[8 * i + j] * mode[j]
      }
      assert_true(v.abs() < 1.0e-14)
    }
  }
}

///|
test "packed LDL solves a tridiagonal system with shortened end rows" {
  // diag(2), off-diag(-1), x=[1,2,3,4].
  let band : FixedArray[Double] = [2.0, -1.0, 2.0, -1.0, 2.0, -1.0, 2.0, 0.0]
  assert_true(decompose(band, 4, 2))
  let b : FixedArray[Double] = [0.0, 0.0, 0.0, 5.0]
  substitute(band, 2, b)
  for i = 0; i < 4; i = i + 1 {
    assert_true((b[i] - (i + 1).to_double()).abs() < 1.0e-13)
  }
}

///|
test "factorization rejects zero, negative and nonfinite pivots" {
  assert_false(decompose([1.0, 1.0, 1.0, 0.0], 2, 2))
  assert_false(decompose([-1.0], 1, 1))
  assert_false(decompose([1.0 / 0.0], 1, 1))
}

///|
test "short-side numbering bounds factor width for both orientations" {
  for (nx, ny) in [(27, 4), (4, 27)] {
    let fixed = FixedArray::make(2 * (nx + 1) * (ny + 1), false)
    fixed[0] = true
    fixed[1] = true
    fixed[2 * nx + 1] = true
    let system = factor(nx, ny, FixedArray::make(nx * ny, 1.0), fixed).unwrap()
    assert_true(system.stride == 14)
    assert_true(system.band.length() == 14 * (fixed.length() - 3))
  }
}
