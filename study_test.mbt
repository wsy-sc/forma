///|
test "volume overrun is reported separately from structural failure" {
  let p = @forma.preset(1, 6, 3, 0.4, 1.0).unwrap()
  let rho = FixedArray::make(18, 0.4)
  let r = @forma.study(p, rho, thresholds=[0.4, 0.5]).unwrap()
  assert_true(r.recommended == -1)
  assert_true(r.cuts[0].result is Some(_) && !r.cuts[0].within_budget)
  assert_true(r.cuts[0].cells == 18 && r.cuts[1].cells == 0)
  assert_true(r.cuts[1].result is None && r.cuts[1].within_budget)
  assert_true(r.cuts[1].error.length() > 0)
  // An independent external density re-analysis always uses a detached copy.
  p.mask.fill(2)
  p.loads.clear()
  rho.fill(0.0)
  assert_true(
    r.problem.loads.length() == 1 &&
    r.problem.mask[0] == 0 &&
    r.density[0] == 0.4,
  )
}

///|
test "a loaded solid row on the fixed edge has a valid binary equilibrium" {
  let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
  let rho = FixedArray::makei(18, fn(i) { if i < 6 { 0.85 } else { 0.15 } })
  let r = @forma.study(p, rho, source_iteration=8, thresholds=[
    0.1, 0.8, 0.85, 0.95,
  ]).unwrap()
  assert_true(r.recommended == 1)
  assert_true(r.source_iteration == 8)
  let a = r.cuts[1]
  let s = a.result.unwrap()
  assert_true(
    a.cells == 6 && s.displacements.length() == 1 && s.residual < 1.0e-8,
  )
  assert_true(s.compliance == s.cases[0] && s.compliance > 0.0)
  assert_true(s.stress[8] == 0.0)
  assert_true(r.cuts[2].result.unwrap().compliance == s.compliance)
  assert_true(r.cuts[3].result is None)
}

///|
test "adaptive budget level neither splits ties nor changes mandatory cells" {
  let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
  p.mask[0] = 2
  p.mask[17] = 1
  let rho = FixedArray::makei(18, fn(i) {
    if i == 0 {
      1.0
    } else if i < 6 {
      0.817
    } else if i == 17 {
      0.0
    } else {
      0.125
    }
  })
  let r = @forma.study(p, rho).unwrap()
  let mut hit = false
  for cut in r.cuts {
    assert_true(cut.solid[0] && !cut.solid[17])
    if cut.threshold == 0.817 {
      hit = true
    }
    assert_true(cut.cells == 6 || cut.cells == 17 || cut.cells == 1)
  }
  assert_true(hit && r.recommended >= 0 && r.cuts[r.recommended].cells == 6)
}

///|
test "study rejects mismatched sources and invalid threshold lists" {
  let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
  let rho = FixedArray::make(18, 0.5)
  for
    ts in [
      [0.0],
      [0.8, 0.8],
      [0.8, 0.1],
      [1.1],
      [0.0 / 0.0],
      Array::make(33, 0.4),
    ] {
    assert_true(@forma.study(p, rho, thresholds=ts) is Err(_))
  }
  assert_true(@forma.study(p, [], source_iteration=2) is Err(_))
  assert_true(@forma.study(p, rho, source_iteration=-1) is Err(_))
  rho[0] = 0.7
  assert_true(@forma.study(p, rho) is Err(_))
  rho[0] = 0.0 / 0.0
  assert_true(@forma.study(p, rho) is Err(_))
  rho[0] = 0.5
  p.mask[0] = 1
  assert_true(@forma.study(p, rho) is Err(_))
}
