///|
test "translations and rotation are ruled out geometrically" {
  let fixed = FixedArray::make(8, false)
  assert_true(@fem.factor(1, 1, [1.0], fixed) is Err(_))
  // More than two entries does not guarantee enough support: here a
  // rigid rotation about node 0 still satisfies all four constraints.
  fixed[0] = true
  fixed[1] = true
  fixed[2] = true
  fixed[5] = true
  assert_true(@fem.factor(1, 1, [1.0], fixed) is Err(_))
  fixed[7] = true
  assert_true(@fem.factor(1, 1, [1.0], fixed) is Ok(_))
  fixed.fill(true)
  assert_true(@fem.factor(1, 1, [1.0], fixed) is Err(_))
}

///|
test "reject dimensions before any oversized multiplication or allocation" {
  let (fixed, _) = mbb(1, 1)
  assert_true(@fem.factor(0, 1, [], fixed) is Err(_))
  assert_true(@fem.factor(1, 0, [], fixed) is Err(_))
  assert_true(@fem.factor(-1, -1, [], fixed) is Err(_))
  assert_true(@fem.factor(2147483647, 2147483647, [1.0], fixed) is Err(_))
  assert_true(@fem.factor(129, 129, [], []) is Err(_))
  assert_true(@fem.factor(1, 1, [], fixed) is Err(_))
  assert_true(@fem.factor(1, 1, [1.0], []) is Err(_))
}

///|
test "invalid densities never reach the sparse assembly" {
  let (fixed, _) = mbb(1, 1)
  for r in [-0.001, 1.001, 1.0 / 0.0, 0.0 / 0.0, -1.0 / 0.0] {
    assert_true(@fem.factor(1, 1, [r], fixed) is Err(_))
  }
}

///|
test "reject inactive loads, unsupported displacements and nonfinite data" {
  let (fixed, force) = mbb(1, 1)
  let p = @fem.factor(1, 1, [0.8], fixed).unwrap()
  assert_true(p.solve([]) is Err(_))
  let f = FixedArray::make(8, 0.0)
  assert_true(p.solve(f) is Err(_))
  f[0] = 1.0
  assert_true(p.solve(f) is Err(_))
  f[1] = 0.0 / 0.0
  assert_true(p.solve(f) is Err(_))
  f[1] = 1.0e-290
  assert_true(p.solve(f) is Err(_))
  f[1] = 1.0e290
  assert_true(p.solve(f) is Err(_))
  let u = FixedArray::make(8, 0.0)
  assert_true(@fem.audit(1, 1, [0.8], fixed, force, []) is Err(_))
  u[0] = 0.01
  assert_true(@fem.audit(1, 1, [0.8], fixed, force, u) is Err(_))
  u[0] = 0.0
  u[2] = 1.0 / 0.0
  assert_true(@fem.audit(1, 1, [0.8], fixed, force, u) is Err(_))
}
