///|
test "nested grids preserve the sampled opening, material, traction and work" {
  let p = @forma.panel_example()
  let study = @forma.mesh_study({ ..p, levels: 2, }).unwrap()
  p.solid[0] = false
  assert_true(study.input.solid[0])
  for series in [study.stepped, study.fitted] {
    let coarse = series[0]
    let fine = series[1]
    assert_true(coarse.change is None)
    assert_true(coarse.edges.length() == 32 && fine.edges.length() == 64)
    assert_true(fine.quality > 0.15 && fine.quality <= 1.0)
    assert_true(fine.envelope.compliance > coarse.envelope.compliance)
    assert_true(
      (fine.change.unwrap()[1] - (fine.peak / coarse.peak - 1.0)).abs() <
      1.0e-12,
    )
    for i, v in coarse.xy {
      let x = i / 2 % (coarse.nx + 1)
      let y = i / 2 / (coarse.nx + 1)
      assert_true(
        (v - fine.xy[4 * (y * (fine.nx + 1) + x) + i % 2]).abs() < 1.0e-12,
      )
    }
    for q in series {
      assert_true((q.area - 2.3125).abs() < 1.0e-12)
      assert_true((q.checks[0].moment + 2.5).abs() < 1.0e-8)
      assert_true((q.checks[1].moment - 0.5).abs() < 1.0e-8)
      assert_true(
        (q.checks[2].compliance - q.envelope.compliance).abs() < 1.0e-8,
      )
      for c in q.checks {
        assert_true(
          c.residual <= 1.0e-8 &&
          (c.energy / c.compliance - 1.0).abs() <= 1.0e-7,
        )
      }
      for a in q.rim {
        assert_true(a <= q.peak)
      }
      assert_true(q.rim[q.critical] == q.peak)
    }
  }
  assert_true((study.stepped[1].peak - 20.71876638).abs() < 1.0e-6)
  assert_true((study.fitted[1].peak - 14.34632557).abs() < 1.0e-6)
}

///|
test "multiple rings are kept separate" {
  let p = @forma.panel_example(pair=true)
  let study = @forma.mesh_study({ ..p, levels: 2, }).unwrap()
  assert_true(study.fitted[0].edges.length() == 64)
  assert_true((study.fitted[1].area - 2.125).abs() < 1.0e-12)
}

///|
test "reject oversize levels, missing holes, exterior cuts, pinches and islands" {
  let p = @forma.panel_example()
  assert_true(@forma.mesh_study({ ..p, levels: 1, }) is Err(_))
  assert_true(@forma.mesh_study({ ..p, levels: 31, }) is Err(_))
  assert_true(@forma.mesh_study({ ..p, nx: 2147483647, }) is Err(_))
  assert_true(@forma.mesh_study({ ..p, solid: [], }) is Err(_))
  assert_true(
    @forma.mesh_study({ ..p, ny: 10, solid: FixedArray::make(200, true), })
    is Err(_),
  )
  let s = FixedArray::make(25, true)
  let q : @forma.PanelInput = { nx: 5, ny: 5, solid: s, levels: 2, }
  assert_true(@forma.mesh_study(q) is Err(_))
  s[0] = false
  assert_true(@forma.mesh_study(q) is Err(_))
  s[0] = true
  s[6] = false
  s[12] = false
  assert_true(@forma.mesh_study(q) is Err(_))
  s[12] = true
  for i in [7, 8, 11, 13, 16, 17, 18] {
    s[i] = false
  }
  assert_true(@forma.mesh_study(q) is Err(_))
}
