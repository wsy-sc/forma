///|
/// A unit-thick 5x5 square ring around a 3x3 opening. Uniform axial
/// stress produces tractions on the outer and inner vertical edges.
/// The continuum field is affine, so Q4 must reproduce it exactly.
test "ring traction patch, analytic displacement, reactions and empty interior" {
  let solid = FixedArray::makei(25, fn(i) {
    i < 5 || i >= 20 || i % 5 == 0 || i % 5 == 4
  })
  let fixed = FixedArray::make(72, false)
  let force = FixedArray::make(72, 0.0)
  let expected = FixedArray::make(72, 0.0)
  fixed[1] = true
  for y = 0; y <= 5; y = y + 1 {
    let row = y * 12
    fixed[row] = true
    force[row + 10] = if y == 0 || y == 5 { 0.5 } else { 1.0 }
    if y > 0 && y < 5 {
      let traction = if y == 1 || y == 4 { 0.5 } else { 1.0 }
      force[row + 2] = traction
      force[row + 8] = -traction
    }
    for x = 0; x <= 5; x = x + 1 {
      if x <= 1 || x >= 4 || y <= 1 || y >= 4 {
        expected[row + 2 * x] = x.to_double()
        expected[row + 2 * x + 1] = -0.3 * y.to_double()
      }
    }
  }
  // Audit the analytical field before invoking any numerical solve.
  let check = @fem.audit_solid(5, 5, solid, fixed, force, expected).unwrap()
  let p = @fem.factor_solid(5, 5, solid, fixed).unwrap()
  let sol = p.solve(force).unwrap()
  for s in [sol, check] {
    assert_true((s.energy - 16.0).abs() < 1.0e-11)
    assert_true((s.compliance - 16.0).abs() < 1.0e-11)
    assert_true(s.residual < 1.0e-12)
    for i, active in solid {
      let value = if active { 1.0 } else { 0.0 }
      assert_true((s.ce[i] - value).abs() < 1.0e-12)
      assert_true((s.stress[i] - value).abs() < 1.0e-12)
    }
    for i, value in expected {
      let reaction = if i % 12 == 0 { -force[i + 10] } else { 0.0 }
      assert_true((s.displacement[i] - value).abs() < 1.0e-11)
      assert_true((s.reaction[i] - reaction).abs() < 1.0e-12)
    }
    for i in [28, 29, 30, 31, 40, 41, 42, 43] {
      assert_true(s.displacement[i] == 0.0 && s.reaction[i] == 0.0)
    }
  }
  expected[10] += 0.1
  let wrong = @fem.audit_solid(5, 5, solid, fixed, force, expected).unwrap()
  assert_true(wrong.residual > 1.0e-3)
  assert_true(check.displacement[10] == 5.0)
}

///|
test "an absent element with four active nodes transmits exactly zero force" {
  // The intervening cell has no unused nodes. Eliminating only isolated
  // nodes would leave an artificial spring between the two squares.
  let solid : FixedArray[Bool] = [true, false, true]
  let fixed = FixedArray::make(16, false)
  for i in [0, 1, 8, 4, 5, 12] {
    fixed[i] = true
  }
  let p = @fem.factor_solid(3, 1, solid, fixed).unwrap()
  solid.fill(true)
  fixed.fill(false)
  let f = FixedArray::make(16, 0.0)
  f[2] = 0.5
  f[10] = 0.5
  let left = p.solve(f).unwrap()
  assert_true((left.compliance - 1.0).abs() < 1.0e-13)
  assert_true(left.stress[1] == 0.0 && left.ce[1] == 0.0)
  assert_true(left.stress[2] == 0.0 && left.ce[2] == 0.0)
  for i in [4, 5, 6, 7, 12, 13, 14, 15] {
    assert_true(left.displacement[i] == 0.0 && left.reaction[i] == 0.0)
  }
  f[6] = -1.0
  f[14] = -1.0
  let both = p.solve(f).unwrap()
  assert_true((both.compliance - 5.0).abs() < 1.0e-13)
  assert_true((both.stress[2] - 2.0).abs() < 1.0e-13)
  assert_true(both.stress[1] == 0.0 && both.ce[1] == 0.0)
  for i in [0, 1, 2, 3, 8, 9, 10, 11] {
    assert_true(both.displacement[i] == left.displacement[i])
  }
}

///|
test "empty input, disconnected point contacts and unsupported islands" {
  let fixed = FixedArray::make(18, false)
  assert_true(
    @fem.factor_solid(2, 2, [false, false, false, false], fixed)
    is Err("empty solid geometry"),
  )
  let diagonals : Array[FixedArray[Bool]] = [
    [true, false, false, true],
    [false, true, true, false],
  ]
  for solid in diagonals {
    assert_true(
      @fem.factor_solid(2, 2, solid, fixed)
      is Err("point contact between distinct solid components"),
    )
    let f = FixedArray::make(18, 0.0)
    assert_true(
      @fem.audit_solid(2, 2, solid, fixed, f, f)
      is Err("point contact between distinct solid components"),
    )
  }
  // Each body must eliminate its own rigid modes, even if unloaded.
  let supports = FixedArray::make(16, false)
  let bodies : FixedArray[Bool] = [true, false, true]
  for i in [0, 1, 8] {
    supports[i] = true
  }
  assert_true(
    @fem.factor_solid(3, 1, bodies, supports)
    is Err("unanchored solid component has a free rigid mode"),
  )
  // Four constraints on the second body still allow rotation around (2,0).
  for i in [4, 5, 6, 13] {
    supports[i] = true
  }
  assert_true(
    @fem.factor_solid(3, 1, bodies, supports)
    is Err("unanchored solid component has a free rigid mode"),
  )
  supports[7] = true
  assert_true(@fem.factor_solid(3, 1, bodies, supports) is Ok(_))
}

///|
test "a diagonal pair in the same edge-connected body is allowed" {
  // .###   Cells at (1,1) and (2,2) touch at a point locally, but there
  // .#.#   is a complete edge path between them around the upper right.
  // ..##
  let solid : FixedArray[Bool] = [
    false, true, true, true, false, true, false, true, false, false, true, true,
  ]
  let fixed = FixedArray::make(40, false)
  fixed[2] = true
  fixed[3] = true
  fixed[9] = true
  let force = FixedArray::make(40, 0.0)
  force[39] = 1.0
  assert_true(@fem.point_contacts(4, 3, solid).unwrap().length() == 0)
  let p = @fem.factor_solid(4, 3, solid, fixed).unwrap()
  assert_true(p.solve(force).unwrap().residual < 1.0e-11)
}

///|
test "inactive prescribed and free nodes never accept force or motion" {
  let solid : FixedArray[Bool] = [true, false]
  let fixed = FixedArray::make(12, false)
  for i in [0, 1, 6, 4] {
    fixed[i] = true
  }
  let p = @fem.factor_solid(2, 1, solid, fixed).unwrap()
  let f = FixedArray::make(12, 0.0)
  f[2] = 1.0
  let u = p.solve(f).unwrap().displacement
  for i in [4, 5, 10, 11] {
    f[i] = 1.0e-20
    assert_true(
      p.solve(f) is Err("inactive load at a node outside solid geometry"),
    )
    assert_true(
      @fem.audit_solid(2, 1, solid, fixed, f, u)
      is Err("inactive load at a node outside solid geometry"),
    )
    f[i] = 0.0
    u[i] = 1.0
    assert_true(@fem.audit_solid(2, 1, solid, fixed, f, u) is Err(_))
    u[i] = 0.0
  }
  // The support at an unused node cannot remove the rigid rotation.
  fixed[6] = false
  fixed[10] = true
  assert_true(
    @fem.factor_solid(2, 1, solid, fixed)
    is Err("unanchored solid component has a free rigid mode"),
  )
}

///|
test "solid geometry validates dimensions, constraints and finite vectors" {
  let (fixed, f) = mbb(1, 1)
  assert_true(@fem.factor_solid(1, 1, [], fixed) is Err(_))
  assert_true(@fem.factor_solid(1, 1, [true], []) is Err(_))
  assert_true(@fem.factor_solid(1, 0, [], []) is Err(_))
  assert_true(@fem.factor_solid(2147483647, 2147483647, [], []) is Err(_))
  let p = @fem.factor_solid(1, 1, [true], fixed).unwrap()
  assert_true(p.solve([]) is Err(_))
  let u = p.solve(f).unwrap().displacement
  assert_true(@fem.audit_solid(1, 1, [true], fixed, f, []) is Err(_))
  assert_true(@fem.audit_solid(1, 1, [true], fixed, [], u) is Err(_))
  u[2] = 0.0 / 0.0
  assert_true(@fem.audit_solid(1, 1, [true], fixed, f, u) is Err(_))
  f[1] = 1.0 / 0.0
  assert_true(p.solve(f) is Err(_))
  fixed.fill(true)
  assert_true(@fem.factor_solid(1, 1, [true], fixed) is Err(_))
}

///|
/// Manufacture a non-affine solution using exact integer Q4 coefficients.
/// For Poisson ratio 3/10, integrating the reference shape derivatives
/// with the moments <xi> = 0 and <xi²> = 1/3 gives denominator 4*3*91.
/// All nodes of the 3x4 mesh remain incident to at least one unit cell.
test "binary solve and audit agree with an independent rational element operator" {
  let solid : FixedArray[Bool] = [
    true, true, true, true, false, true, true, false, true, true, true, true,
  ]
  let fixed = FixedArray::make(40, false)
  for i in [0, 1, 7] {
    fixed[i] = true
  }
  let u = FixedArray::makei(40, fn(i) {
    if fixed[i] {
      0.0
    } else {
      ((i * i + 7 * i + 3) % 31 - 15).to_double() / 16.0
    }
  })
  let ku = FixedArray::make(40, 0.0)
  let sx = [-1, 1, 1, -1]
  let sy = [-1, -1, 1, 1]
  let offset = [0, 2, 10, 8]
  for cell, active in solid {
    if !active {
      continue
    }
    let base = 2 * (cell + cell / 3)
    for i = 0; i < 4; i = i + 1 {
      let row = base + offset[i]
      for j = 0; j < 4; j = j + 1 {
        let col = base + offset[j]
        let x = sx[i] * sx[j] * (3 + sy[i] * sy[j])
        let y = sy[i] * sy[j] * (3 + sx[i] * sx[j])
        let xy = sx[i] * sy[j]
        let yx = sy[i] * sx[j]
        let kxx = (100 * x + 35 * y).to_double()
        let kyy = (35 * x + 100 * y).to_double()
        let kxy = (90 * xy + 105 * yx).to_double()
        let kyx = (105 * xy + 90 * yx).to_double()
        ku[row] += (kxx * u[col] + kxy * u[col + 1]) / 1092.0
        ku[row + 1] += (kyx * u[col] + kyy * u[col + 1]) / 1092.0
      }
    }
  }
  let force = FixedArray::makei(40, fn(i) { if fixed[i] { 0.0 } else { ku[i] } })
  let check = @fem.audit_solid(3, 4, solid, fixed, force, u).unwrap()
  let solve = @fem.factor_solid(3, 4, solid, fixed)
    .unwrap()
    .solve(force)
    .unwrap()
  for s in [check, solve] {
    assert_true(s.residual < 1.0e-12)
    for i, value in u {
      assert_true((s.displacement[i] - value).abs() < 1.0e-11)
      assert_true((s.reaction[i] - (ku[i] - force[i])).abs() < 1.0e-12)
    }
  }
}

///|
test "contact diagnostics identify distinct bodies in row-major node order" {
  // Checkerboard 4x3. Every internal node joins two separate cells.
  // The width of the node grid is five, not four.
  let checker = FixedArray::makei(12, fn(i) { (i % 4 + i / 4) % 2 == 0 })
  let contacts = @fem.point_contacts(4, 3, checker).unwrap()
  assert_true(contacts == [6, 7, 8, 11, 12, 13])
  for i = 0; i < 12; i = i + 1 {
    checker[i] = !checker[i]
  }
  assert_true(@fem.point_contacts(4, 3, checker).unwrap() == contacts)
  checker.fill(false)
  assert_true(@fem.point_contacts(4, 3, checker).unwrap().length() == 0)
  checker.fill(true)
  assert_true(@fem.point_contacts(4, 3, checker).unwrap().length() == 0)
  assert_true(
    @fem.point_contacts(3, 1, [true, false, true]).unwrap().length() == 0,
  )
  assert_true(@fem.point_contacts(2, 2, []) is Err(_))
  assert_true(@fem.point_contacts(0, 0, []) is Err(_))
  assert_true(@fem.point_contacts(2147483647, 2147483647, []) is Err(_))
}
