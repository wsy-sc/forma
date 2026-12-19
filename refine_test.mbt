///|
fn refinement_count(solid : FixedArray[Bool]) -> Int32 {
  let mut used = 0
  for present in solid {
    if present {
      used += 1
    }
  }
  used
}

///|
/// A budget containing a fractional cell must round down. The original
/// threshold result remains over budget. Replay each deletion, verifying
/// equilibrium before the final admissible design can be exported.
test "repair recovers the budget by deleting only free boundary cells" {
  let p = @forma.preset(1, 6, 3, 0.65, 1.0).unwrap()
  let rho = FixedArray::make(18, 0.5)
  p.mask[0] = 2
  rho[0] = 1.0
  p.mask[17] = 1
  rho[17] = 0.0
  let r = @forma.refine(p, rho, 0.5, source_iteration=9, limit=0).unwrap()
  assert_true(r.source_iteration == 9 && r.limit == 0 && r.swaps.is_empty())
  assert_true(r.threshold == 0.5 && refinement_count(r.initial) == 17)
  assert_true(r.removed.length() == 6)
  assert_true(@forma.solve_solid(p, r.initial) is Err(_))
  let solid = r.initial.copy()
  for i in r.removed {
    assert_true(solid[i] && p.mask[i] == 0)
    assert_true(
      i < 6 ||
      i >= 12 ||
      i % 6 == 0 ||
      i % 6 == 5 ||
      !solid[i - 1] ||
      !solid[i + 1] ||
      !solid[i - 6] ||
      !solid[i + 6],
    )
    solid[i] = false
    let k = @fem.factor_solid(p.nx, p.ny, solid, p.fixed).unwrap()
    let sol = k.solve(p.loads[0].force).unwrap()
    assert_true(@forma.check_equilibrium(sol) is Ok(_))
  }
  assert_true(refinement_count(solid) == 11 && solid[0] && !solid[17])
  let rebuilt = @forma.solve_solid(p, solid).unwrap()
  assert_true(r.feasible.compliance == rebuilt.compliance)
  assert_true(r.finish.envelope.compliance == rebuilt.envelope.compliance)
  assert_true(r.finish.compliance > r.start.compliance)
  rho.fill(0.0)
  p.mask.fill(1)
  p.loads.clear()
  assert_true(
    r.density[0] == 1.0 &&
    r.problem.mask[0] == 2 &&
    r.problem.loads.length() == 1,
  )
}

///|
/// A thin beam with spare material concentrated at the tip. Check all
/// accepted moves on the actual mask, including the reduced intermediate
/// structure. The two different objectives must both meet their guards.
test "relocating a tip pad at full budget improves the mixed-load response" {
  let p = @forma.preset(1, 6, 3, 8.0 / 18.0, 1.0).unwrap()
  let rho = FixedArray::makei(18, fn(i) {
    if i < 6 || i == 10 || i == 11 {
      0.9
    } else {
      0.0
    }
  })
  let force = FixedArray::make(p.fixed.length(), 0.0)
  force[9] = -1.2
  p.loads.push({ force, weight: 0.3, })
  let r = @forma.refine(p, rho, 0.5).unwrap()
  assert_true(r.limit == 6 && r.removed.is_empty() && !r.swaps.is_empty())
  assert_true(r.feasible.envelope.compliance == r.start.envelope.compliance)
  let solid = r.initial.copy()
  let mut last = r.feasible
  for edit in r.swaps {
    assert_true(solid[edit.out_cell] && !solid[edit.in_cell])
    solid[edit.out_cell] = false
    assert_true(@forma.solve_solid(p, solid) is Ok(_))
    solid[edit.in_cell] = true
    assert_true(refinement_count(solid) == 8)
    let next = @forma.solve_solid(p, solid).unwrap()
    assert_true(
      edit.peak == next.envelope.compliance &&
      edit.compliance == next.compliance,
    )
    assert_true(edit.peak / last.envelope.compliance < 1.0 - 1.0e-8)
    assert_true(edit.compliance / last.compliance <= 1.0 + 1.0e-8)
    assert_true(
      edit.residual == next.residual.max(next.mixed_residual) &&
      edit.residual <= 1.0e-8,
    )
    last = next
  }
  assert_true(last.compliance == r.finish.compliance)
  assert_true(last.envelope.compliance == r.finish.envelope.compliance)
  let one = @forma.refine(p, rho, 0.5, limit=1).unwrap()
  assert_true(one.swaps.length() == 1)
  assert_true(
    one.swaps[0].out_cell == r.swaps[0].out_cell &&
    one.swaps[0].in_cell == r.swaps[0].in_cell,
  )
  let first = r.swaps[0]
  p.mask[first.out_cell] = 2
  p.mask[first.in_cell] = 1
  rho[first.out_cell] = 1.0
  let locked = @forma.refine(p, rho, 0.5).unwrap()
  for swap in locked.swaps {
    assert_true(p.mask[swap.out_cell] == 0 && p.mask[swap.in_cell] == 0)
  }
}

///|
test "the only load path cannot be trimmed even by a single cell" {
  let p = @forma.preset(1, 6, 3, 5.0 / 18.0, 1.0).unwrap()
  let rho = FixedArray::makei(18, fn(i) { if i < 6 { 0.75 } else { 0.0 } })
  let cut = @forma.study(p, rho, thresholds=[0.5]).unwrap().cuts[0]
  assert_true(cut.result is Some(_) && !cut.within_budget)
  assert_true(
    @forma.refine(p, rho, 0.5)
    is Err("no checked boundary removal found within the search limit"),
  )
  // Giving the strip exactly enough material permits a valid no-op.
  let q = { ..p, budget: 1.0 / 3.0, }
  let r = @forma.refine(q, rho, 0.5, limit=12).unwrap()
  assert_true(r.swaps.is_empty() && r.removed.is_empty())
  assert_true(r.finish.compliance == r.start.compliance)
}

///|
test "a fully locked design below budget remains unchanged" {
  let p = @forma.preset(1, 6, 3, 0.9, 1.0).unwrap()
  let rho = FixedArray::makei(18, fn(i) { if i < 6 { 1.0 } else { 0.0 } })
  for i, v in rho {
    p.mask[i] = if v == 1.0 { 2 } else { 1 }
  }
  let r = @forma.refine(p, rho, 0.5).unwrap()
  assert_true(r.swaps.is_empty() && r.removed.is_empty())
  assert_true(
    refinement_count(r.initial) == 6 &&
    r.start.compliance == r.finish.compliance,
  )
}

///|
test "refinement rejects impossible bounds and does not repair point contacts" {
  let p = @forma.preset(1, 6, 4, 0.5, 1.0).unwrap()
  let rho = FixedArray::makei(24, fn(i) {
    if i < 3 || (i >= 9 && i < 12) {
      0.8
    } else {
      0.1
    }
  })
  assert_true(
    @forma.refine(p, rho, 0.5)
    is Err("point contact between distinct solid components"),
  )
  for n in [-1, 13] {
    assert_true(
      @forma.refine(p, rho, 0.1, limit=n)
      is Err("expected refinement limit in 0..12"),
    )
  }
  for t in [0.0, 0.99, 1.2, 0.0 / 0.0] {
    assert_true(@forma.refine(p, rho, t) is Err(_))
  }
  assert_true(@forma.refine(p, rho, 0.1, source_iteration=-1) is Err(_))
  let large = @forma.preset(1, 20, 10, 0.35, 1.0).unwrap()
  assert_true(
    @forma.refine(large, FixedArray::make(200, 0.3), 0.3)
    is Err("refinement requires more than 128 removals"),
  )
}
