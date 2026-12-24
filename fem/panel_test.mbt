///|
fn grid(nx : Int32, ny : Int32) -> FixedArray[Double] {
  FixedArray::makei(2 * (nx + 1) * (ny + 1), fn(i) {
    (if i % 2 == 0 { i / 2 % (nx + 1) } else { i / 2 / (nx + 1) }).to_double() /
    ny.to_double()
  })
}

///|
test "uniaxial patch reproduces the physical affine solution on skew Q4s" {
  for (nx, ny) in [(8, 4), (4, 8), (16, 8)] {
    let xy = grid(nx, ny)
    xy[2 * (nx + 2)] += 0.3 / ny.to_double()
    xy[2 * (nx + 3) + 1] -= 0.1 / ny.to_double()
    let force = FixedArray::make(xy.length(), 0.0)
    for j in 0..<(ny + 1) {
      force[2 * (nx + j * (nx + 1))] = (if j == 0 || j == ny {
          0.5
        } else {
          1.0
        }) /
        ny.to_double()
    }
    let fac = @fem.factor_panel(
      nx,
      ny,
      FixedArray::make(nx * ny, true),
      xy,
      roller=true,
    ).unwrap()
    let (area, q) = fac.geometry()
    let (sol, tensor) = fac.solve_tensor(force).unwrap()
    assert_true(
      (area - nx.to_double() / ny.to_double()).abs() < 1.0e-12 && q < 0.9,
    )
    assert_true(
      (sol.compliance - area).abs() < 1.0e-10 && sol.residual < 1.0e-10,
    )
    for i, x in xy {
      let expected = if i % 2 == 0 { x } else { -0.3 * x }
      assert_true((sol.displacement[i] - expected).abs() < 1.0e-10)
    }
    for i, v in tensor {
      assert_true((v - (if i % 3 == 0 { 1.0 } else { 0.0 })).abs() < 1.0e-10)
    }
    xy[1] = 0.1
    let (again, _) = fac.solve_tensor(force).unwrap()
    assert_true(again.compliance == sol.compliance)
  }
}

///|
test "clamped panel agrees with the unit square implementation after stress scaling" {
  let xy = grid(12, 4)
  let solid = FixedArray::make(48, true)
  solid[17] = false
  let f = FixedArray::make(130, 0.0)
  f[25] = 1.0
  let fixed = FixedArray::makei(130, fn(i) { i / 2 % 13 == 0 })
  let reference = @fem.factor_solid(12, 4, solid, fixed)
    .unwrap()
    .solve(f)
    .unwrap()
  let fac = @fem.factor_panel(12, 4, solid, xy).unwrap()
  let (result, _) = fac.solve_tensor(f).unwrap()
  for i, x in reference.stress {
    assert_true((x * 4.0 - result.stress[i]).abs() < 1.0e-8)
  }
  assert_true((result.compliance / reference.compliance - 1.0).abs() < 1.0e-9)
  assert_true(fac.solve_tensor([]) is Err(_))
  f[0] = 0.0 / 0.0
  assert_true(fac.solve_tensor(f) is Err(_))
}

///|
test "reject folded, shifted, pinched and disconnected panels" {
  let solid = FixedArray::make(25, true)
  let xy = grid(5, 5)
  assert_true(@fem.factor_panel(5, 5, solid, []) is Err(_))
  assert_true(@fem.factor_panel(2147483647, 5, solid, xy) is Err(_))
  for i in [0, 14] {
    let old = xy[i]
    xy[i] = -0.1
    assert_true(@fem.factor_panel(5, 5, solid, xy) is Err(_))
    xy[i] = 0.0 / 0.0
    assert_true(@fem.factor_panel(5, 5, solid, xy) is Err(_))
    xy[i] = old
  }
  solid[1] = false
  assert_true(@fem.factor_panel(5, 5, solid, xy) is Err(_))
  solid[1] = true
  solid[6] = false
  solid[12] = false
  assert_true(@fem.factor_panel(5, 5, solid, xy) is Err(_))
  solid[12] = true
  for i in [7, 8, 11, 13, 16, 17, 18] {
    solid[i] = false
  }
  assert_true(@fem.factor_panel(5, 5, solid, xy) is Err(_))
}

///|
test "mapped solids allow missing exterior cells and preserve support sites" {
  let xy = grid(4, 4)
  let fixed = FixedArray::makei(xy.length(), fn(i) { i / 2 % 5 == 0 || i == 12 })
  let solid = FixedArray::make(16, true)
  solid[15] = false
  let f = FixedArray::make(xy.length(), 0.0)
  f[9] = 1.0
  let m = @fem.factor_mapped(4, 4, solid, xy, fixed, 0.25).unwrap()
  let (area, _) = m.geometry()
  assert_true((area - 15.0 / 16.0).abs() < 1.0e-13)
  let (s, _) = m.solve_tensor(f).unwrap()
  let unit = @fem.factor_solid(4, 4, solid, fixed).unwrap().solve(f).unwrap()
  assert_true((s.compliance / unit.compliance - 1.0).abs() < 1.0e-10)
  xy[12] += 0.02
  assert_true(@fem.factor_mapped(4, 4, solid, xy, fixed, 0.25) is Err(_))
  assert_true(@fem.factor_mapped(4, 4, solid, xy, fixed, 0.0) is Err(_))
}
