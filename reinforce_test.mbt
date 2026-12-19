///|
fn cantilever_strip() -> (@forma.Problem, FixedArray[Double]) {
  let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
  let rho = FixedArray::makei(18, fn(i) { if i < 6 { 0.9 } else { 0.1 } })
  (p, rho)
}

///|
test "every one-cell prediction agrees with a fresh FEM solve" {
  let (p, rho) = cantilever_strip()
  let force = FixedArray::make(p.fixed.length(), 0.0)
  force[2 * 4 + 1] = -1.4
  p.loads.push({ force, weight: 0.2, })
  let r = @forma.reinforce(p, rho, 0.7, source_iteration=4).unwrap()
  assert_true(r.source_iteration == 4 && r.steps.length() == 3)
  assert_true(r.baseline_cells == [6, 7, 8])
  let s = r.initial.copy()
  let mut peak = r.start.envelope.compliance
  for step in r.steps {
    let mut best = 0.0
    for i, gain in step.gains {
      if gain < 0.0 {
        assert_true(gain == -1.0)
        continue
      }
      assert_false(s[i])
      s[i] = true
      let k = @fem.factor_solid(p.nx, p.ny, s, p.fixed).unwrap()
      let u = p.loads.map(fn(l) { k.solve(l.force).unwrap().displacement })
      let v = @forma.envelope(p.loads, u).unwrap().compliance
      assert_true(((peak - gain) / v - 1.0).abs() < 1.0e-9)
      best = best.max(peak - v)
      s[i] = false
    }
    assert_true((best - step.gains[step.cell]).abs() < 1.0e-8 * peak)
    assert_true(step.peak < peak && step.residual < 1.0e-8)
    s[step.cell] = true
    peak = step.peak
  }
  assert_true(r.finish.envelope.compliance == peak)
  assert_true(r.baseline is Some(_))
  p.loads.clear()
  rho.fill(0.0)
  assert_true(r.density[0] == 0.9 && r.problem.loads.length() == 2)
}

///|
test "a locked void is unavailable even if the unmasked solve would choose it" {
  let (p, rho) = cantilever_strip()
  let open = @forma.reinforce(p, rho, 0.7, limit=1).unwrap()
  let i = open.steps[0].cell
  p.mask[i] = 1
  rho[i] = 0.0
  let r = @forma.reinforce(p, rho, 0.7, limit=2).unwrap()
  assert_true(r.steps.length() == 2)
  for step in r.steps {
    assert_true(step.cell != i && step.gains[i] == -1.0)
  }
  assert_false(r.baseline_cells.contains(i))
}

///|
test "full budget or no valid frontier leaves the checked original unchanged" {
  let (p, rho) = cantilever_strip()
  for i in 6..<18 {
    rho[i] = 0.0
  }
  let q = { ..p, budget: 1.0 / 3.0, }
  let r = @forma.reinforce(q, rho, 0.5).unwrap()
  assert_true(r.steps.is_empty() && r.start.compliance == r.finish.compliance)
  for i in 6..<12 {
    p.mask[i] = 1
  }
  let a = @forma.reinforce(p, rho, 0.5).unwrap()
  assert_true(a.steps.is_empty() && a.baseline_cells.is_empty())
}

///|
test "reject over-budget, empty and untrusted source fields and invalid limits" {
  let (p, rho) = cantilever_strip()
  for t in [0.0, 0.1, 0.99, 1.1, 0.0 / 0.0] {
    assert_true(@forma.reinforce(p, rho, t) is Err(_))
  }
  for n in [0, -1, 65] {
    assert_true(@forma.reinforce(p, rho, 0.5, limit=n) is Err(_))
  }
  rho[1] = 0.0 / 0.0
  assert_true(@forma.reinforce(p, rho, 0.5) is Err(_))
}

///|
test "a manual choice is re-solved from the new mask and checked against locks and budget" {
  let (p, rho) = cantilever_strip()
  let r = @forma.reinforce(p, rho, 0.7, limit=1).unwrap()
  let step = r.steps[0]
  let solid = r.initial.copy()
  for i, gain in step.gains {
    if gain < 0.0 {
      continue
    }
    solid[i] = true
    let trial = @forma.solve_solid(p, solid).unwrap()
    assert_true(
      ((r.start.envelope.compliance - gain) / trial.envelope.compliance - 1.0).abs() <
      1.0e-9,
    )
    solid[i] = false
  }
  assert_true(@forma.solve_solid(p, []) is Err(_))
  solid.fill(true)
  assert_true(@forma.solve_solid(p, solid) is Err(_))
  p.mask[0] = 1
  assert_true(@forma.solve_solid(p, r.initial) is Err(_))
  p.mask[0] = 0
  p.mask[6] = 2
  assert_true(@forma.solve_solid(p, r.initial) is Err(_))
}
