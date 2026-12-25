///|
test "nested energy gap closes on a loaded tip and does not invent a rounded rectangle" {
  for kind in [0, 1, 2] {
    let p = @forma.preset(kind, 8, 4, 1.0, 1.0).unwrap()
    let mask = FixedArray::make(32, true)
    let r = @forma.remesh(p, mask).unwrap()
    assert_true(r.moved == 0 && r.rounded is None)
    assert_true(r.fine.xy.length() == 306 && r.fine.area == 32.0)
    assert_true(r.fine.quality == 1.0 && r.fine.balance < 1.0e-8)
    assert_true(r.gap.direction[0] == 1.0 && r.gap.total > 0.0)
    let mut sum = 0.0
    for e in r.gap.contribution {
      assert_true(e >= 0.0)
      sum += e
    }
    assert_true((sum - (r.gap.fine_work - r.gap.coarse_work)).abs() < 1.0e-8)
    assert_true(r.gap.closure < 1.0e-10)
    mask[0] = false
    p.fixed[1] = !p.fixed[1]
    assert_true(r.solid[0] && r.problem.fixed[1] != p.fixed[1])
  }
}

///|
test "corner changes retain interior loads, locked cells and point supports" {
  let p = @forma.preset(1, 10, 6, 1.0, 1.0).unwrap()
  let solid = FixedArray::make(60, true)
  for i in [11, 12, 13, 14, 21, 22, 23, 24, 31, 32, 33, 34, 41, 42] {
    solid[i] = false
  }
  p.mask[11] = 1
  p.mask[35] = 2
  p.fixed[2 * (2 * 11 + 5)] = true
  let other = FixedArray::make(p.fixed.length(), 0.0)
  other[2 * (4 * 11 + 5) + 1] = 0.75
  p.loads.push({ force: other, weight: 3.0, })
  let r = @forma.remesh(p, solid).unwrap()
  let fitted = r.rounded.unwrap()
  assert_true(r.moved > 0 && (fitted.area - 46.0).abs() < 1.0e-10)
  assert_true(fitted.quality >= 0.25 - 1.0e-12)
  for (x, y) in [(1, 1), (2, 1), (1, 2), (2, 2), (5, 3), (5, 4), (5, 2)] {
    let i = 4 * (21 * y + x)
    assert_true(
      fitted.xy[i] == x.to_double() && fitted.xy[i + 1] == y.to_double(),
    )
  }
  for i, on in solid {
    if !on {
      assert_true(r.gap.contribution[i] == 0.0)
    }
  }
}

///|
test "dependent forces and nonuniform weights preserve the unweighted gap direction" {
  let p = @forma.preset(1, 8, 4, 1.0, 1.0).unwrap()
  let f = p.loads[0].force
  p.loads.push({
    force: FixedArray::makei(f.length(), fn(i) { -2.0 * f[i] }),
    weight: 0.01,
  })
  let r = @forma.remesh(p, FixedArray::make(32, true)).unwrap()
  assert_true((r.gap.direction[0] * 2.0 + r.gap.direction[1]).abs() < 1.0e-9)
  assert_true(
    (r.gap.fine_work / r.fine.envelope.compliance - 1.0).abs() < 1.0e-9,
  )
}

///|
test "reject oversized, disconnected, pinched and over-budget remesh inputs" {
  let p = @forma.preset(1, 6, 4, 1.0, 1.0).unwrap()
  let solid = FixedArray::make(24, true)
  assert_true(@forma.remesh({ ..p, nx: 2147483647, }, solid) is Err(_))
  assert_true(@forma.remesh({ ..p, budget: 0.5, }, solid) is Err(_))
  assert_true(
    @forma.remesh(
      @forma.preset(1, 120, 40, 1.0, 1.0).unwrap(),
      FixedArray::make(4800, true),
    )
    is Err(_),
  )
  solid[8] = false
  solid[15] = false
  assert_true(@forma.remesh(p, solid) is Err(_))
  for i in [2, 14, 20] {
    solid[i] = false
  }
  assert_true(@forma.remesh(p, solid) is Err(_))
}

///|
test "junction repair is opt-in, volume neutral and traceable" {
  let p = @forma.preset(1, 8, 5, 1.0, 1.0).unwrap()
  let solid = FixedArray::make(40, true)
  solid[10] = false
  solid[19] = false
  assert_true(@forma.remesh(p, solid) is Err(_))
  let r = @forma.remesh(p, solid, repair=true).unwrap()
  assert_true(r.exchanges.length() == 1 && r.fine.area == 38.0)
  let e = r.exchanges[0]
  assert_true(solid[e.out_cell] && !solid[e.in_cell])
  assert_true(r.solid[e.in_cell] && !r.solid[e.out_cell])
  assert_true(
    r.original_peak == @forma.solve_solid(p, solid).unwrap().envelope.compliance,
  )
  assert_true(e.peak == r.coarse.envelope.compliance)
  p.mask[10] = 1
  p.mask[19] = 1
  assert_true(@forma.remesh(p, solid, repair=true) is Err(_))
}

///|
/// Transpose axes and scale both load bases by -3. Displacements and
/// stresses scale linearly, while work and every local gap scale by 9.
test "mapped stress and local work commute with axis exchange and force scaling" {
  let p = @forma.preset(1, 8, 5, 1.0, 1.0).unwrap()
  let solid = FixedArray::make(40, true)
  for e in [10, 11, 12, 18, 19, 20, 26] {
    solid[e] = false
  }
  let force = FixedArray::make(108, 0.0)
  force[2 * (3 * 9 + 7)] = 0.5
  p.loads.push({ force, weight: 0.3, })
  fn dof(i : Int32) -> Int32 {
    2 * (i / 2 % 6 * 9 + i / 12) + (1 - i % 2)
  }
  let q = {
    ..p,
    nx: 5,
    ny: 8,
    fixed: FixedArray::makei(108, fn(i) { p.fixed[dof(i)] }),
    loads: p.loads.map(fn(l) {
      { ..l, force: FixedArray::makei(108, fn(i) { -3.0 * l.force[dof(i)] }), }
    }),
  }
  let a = @forma.remesh(p, solid).unwrap()
  let b = @forma.remesh(
    q,
    FixedArray::makei(40, fn(i) { solid[i % 5 * 8 + i / 5] }),
  ).unwrap()
  assert_true(a.moved > 0 && a.moved == b.moved)
  let ra = a.rounded.unwrap()
  let rb = b.rounded.unwrap()
  assert_true(
    (rb.envelope.compliance / ra.envelope.compliance - 9.0).abs() < 1.0e-9,
  )
  for i, e in b.gap.contribution {
    assert_true(
      (e - 9.0 * a.gap.contribution[i % 5 * 8 + i / 5]).abs() < 1.0e-9,
    )
  }
  for i, v in rb.center {
    assert_true((v - 3.0 * ra.center[i % 10 * 16 + i / 10]).abs() < 1.0e-9)
  }
}

///|
test "remesh_svg enforces mechanical gates and exports rounded boundaries" {
  let p = @forma.preset(1, 10, 6, 1.0, 1.0).unwrap()
  let full = FixedArray::make(60, true)
  // No movable paired corner turns.
  assert_true(@forma.remesh_svg(p, full) is Err(_))
  // Solid with an exterior notch and interior hole produces a valid rounded SVG.
  let solid = FixedArray::make(60, true)
  for i in [11, 12, 13, 14, 21, 22, 23, 24, 31, 32, 33, 34, 41, 42] {
    solid[i] = false
  }
  let svg = @forma.remesh_svg(p, solid).unwrap()
  assert_true(
    svg.has_prefix(
      "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 10 6\"><path fill=\"#073c45\" fill-rule=\"evenodd\" d=\"",
    ),
  )
  assert_true(svg.has_suffix("\"/></svg>"))
  // Over budget rejected.
  assert_true(@forma.remesh_svg({ ..p, budget: 0.5, }, solid) is Err(_))
  // Pinched solid rejected.
  let pinched = FixedArray::make(60, true)
  pinched[11] = false
  pinched[22] = false
  assert_true(@forma.remesh_svg(p, pinched) is Err(_))
}
