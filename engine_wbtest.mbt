///|
fn check_relative(
  actual : Double,
  expected : Double,
  tol~ : Double = 1.0e-9,
) -> Unit raise {
  assert_true(
    (actual - expected).abs() <= tol * expected.abs().max(1.0),
    msg="expected \{expected}, got \{actual}",
  )
}

///|
/// Asymmetric fields make both the order of load cases and the difference
/// between the filter and its transpose observable at the boundary.
fn two_load_problem() -> Problem {
  let p = preset(1, 6, 3, 0.5, 1.7).unwrap()
  p.mask[0] = 2
  p.mask[8] = 1
  let extra = FixedArray::make(p.fixed.length(), 0.0)
  extra[2 * p.nx] = -2.0
  p.loads[0] = { ..p.loads[0], weight: 0.25, }
  p.loads.push({ force: extra, weight: 1.5, })
  p
}

///|
test "start freezes mask, supports, forces and load list" {
  let p = two_load_problem()
  let s = start(p).unwrap()
  p.mask.fill(1)
  p.fixed.fill(true)
  for load in p.loads {
    load.force.fill(0.0)
  }
  p.loads.clear()
  let frame = s.step().unwrap()
  let control = start(two_load_problem()).unwrap().step().unwrap()
  assert_true(frame.case_compliance == control.case_compliance)
  assert_true(frame.density == control.density)
  assert_true(frame.gradient == control.gradient)
  assert_true(frame.displacement == control.displacement)
}

///|
test "published frames cannot mutate a later update" {
  let s = start(two_load_problem()).unwrap()
  let baseline = start(two_load_problem()).unwrap()
  let old = s.step().unwrap()
  let first = baseline.step().unwrap()
  assert_false(old.converged)
  let nan = 0.0 / 0.0
  for
    values in [
      old.density,
      old.design,
      old.displacement,
      old.reaction,
      old.work,
      old.stress,
      old.gradient,
    ] {
    values.fill(nan)
  }
  old.case_compliance.clear()
  let next = s.step().unwrap()
  let expected = baseline.step().unwrap()
  assert_true(next.iteration == 2 && next.design == expected.design)
  assert_true(next.density == expected.density && next.work == expected.work)
  assert_true(next.compliance == expected.compliance)
  assert_true(next.case_compliance == expected.case_compliance)
  let mut change = 0.0
  for i, v in next.design {
    change = change.max((v - first.design[i]).abs())
  }
  check_relative(change, first.change)
  assert_true(change > 0.01 && change <= 0.2 + 1.0e-12)
}

///|
test "weighted compliance and element work, peak stress and first-case vectors" {
  let p = two_load_problem()
  let frame = start(p).unwrap().step().unwrap()
  let factor = @fem.factor(p.nx, p.ny, frame.density, p.fixed).unwrap()
  let a = factor.solve(p.loads[0].force).unwrap()
  let b = factor.solve(p.loads[1].force).unwrap()
  assert_true(frame.case_compliance.length() == 2)
  check_relative(frame.case_compliance[0], a.compliance)
  check_relative(frame.case_compliance[1], b.compliance)
  check_relative(frame.compliance, 0.25 * a.compliance + 1.5 * b.compliance)
  check_relative(frame.energy, frame.compliance)
  assert_true(
    frame.other_displacements.length() == 1 &&
    frame.other_displacements[0] == b.displacement,
  )
  assert_true(frame.residual == a.residual.max(b.residual))
  assert_true(
    frame.displacement == a.displacement && frame.reaction == a.reaction,
  )
  let mut sum = 0.0
  for i, r in frame.density {
    let modulus = 1.0e-9 + (1.0 - 1.0e-9) * r * r * r
    check_relative(frame.work[i], modulus * (0.25 * a.ce[i] + 1.5 * b.ce[i]))
    check_relative(frame.stress[i], a.stress[i].max(b.stress[i]))
    sum += frame.work[i]
  }
  check_relative(sum, frame.compliance)
}

///|
/// Re-solve perturbed fields and evaluate external work without using the
/// engine's energy, sensitivity or OC formulas.
fn weighted_work(p : Problem, rho : FixedArray[Double]) -> Double {
  let k = @fem.factor(p.nx, p.ny, rho, p.fixed).unwrap()
  let mut total = 0.0
  for load in p.loads {
    let u = k.solve(load.force).unwrap().displacement
    for i, f in load.force {
      total += load.weight * f * u[i]
    }
  }
  total
}

///|
test "filtered weighted gradient matches centered differences in design space" {
  let p = two_load_problem()
  let d = @design.prepare(p.nx, p.ny, p.radius, p.budget, p.mask).unwrap()
  let frame = start(p).unwrap().step().unwrap()
  let x = frame.design.copy()
  let h = 1.0e-5
  for i, v in frame.design {
    x[i] = v + h
    let plus = weighted_work(p, d.physical(x))
    x[i] = v - h
    let minus = weighted_work(p, d.physical(x))
    x[i] = v
    check_relative(frame.gradient[i], (plus - minus) / (2.0 * h), tol=2.0e-6)
    if p.mask[i] != 0 {
      assert_true(frame.gradient[i] == 0.0)
    }
  }
}

///|
test "a disconnected second load is rejected even when the first has a support path" {
  let p = two_load_problem()
  p.loads[0].force.fill(0.0)
  p.loads[0].force[3] = 1.0
  for y in 0..<p.ny {
    p.mask[y * p.nx + 3] = 1
  }
  assert_true(start(p) is Err("load disconnected from supports"))
  p.mask[3] = 0
  assert_true(start(p) is Ok(_))
}

///|
test "budget includes filtered solid halos and respects capacity after a cut" {
  let p = preset(1, 6, 3, 1.0, 1.5).unwrap()
  p.mask[0] = 2
  p.mask[8] = 1
  let saturated = start(p).unwrap().step().unwrap()
  assert_true(
    saturated.minimum > 1.0 / 18.0 && saturated.capacity < 17.0 / 18.0,
  )
  check_relative(saturated.volume, saturated.capacity)
  assert_true(saturated.density[0] == 1.0 && saturated.density[8] == 0.0)
  assert_true(start({ ..p, budget: 1.0 / 18.0, }) is Err(_))
}

///|
test "invalid mesh, mask, filter and boundary dimensions fail at entry" {
  let p = two_load_problem()
  assert_true(preset(3, 6, 3, 0.5, 1.5) is Err(_))
  for
    (nx, ny) in [
      (1, 4),
      (4, 0),
      (241, 2),
      (2, 121),
      (73, 73),
      (240, 51),
      (2147483647, 2147483647),
    ] {
    assert_false(valid_mesh(nx, ny))
    assert_true(preset(0, nx, ny, 0.5, 1.5) is Err(_))
  }
  assert_true(valid_mesh(240, 50) && valid_mesh(72, 120))
  assert_true(start({ ..p, mask: [], }) is Err(_))
  assert_true(start({ ..p, fixed: [], }) is Err(_))
  for budget in [0.0, -0.1, 1.01, 0.0 / 0.0, 1.0 / 0.0] {
    assert_true(start({ ..p, budget, }) is Err(_))
  }
  for radius in [0.9, 5.1, 0.0 / 0.0, 1.0 / 0.0] {
    assert_true(start({ ..p, radius, }) is Err(_))
  }
  p.mask[1] = 3
  assert_true(start(p) is Err(_))
}

///|
test "invalid load shape, weight, force and constrained-only loads fail at entry" {
  let p = two_load_problem()
  let load = p.loads[0]
  assert_true(start({ ..p, loads: [], }) is Err(_))
  assert_true(start({ ..p, loads: Array::make(9, load), }) is Err(_))
  assert_true(start({ ..p, loads: Array::make(8, load), }) is Ok(_))
  assert_true(start({ ..p, loads: [{ ..load, force: [], }], }) is Err(_))
  for weight in [0.0, -1.0, 1.0 / 0.0, 0.0 / 0.0] {
    assert_true(start({ ..p, loads: [{ ..load, weight, }], }) is Err(_))
  }
  load.force[1] = 0.0 / 0.0
  assert_true(start(p) is Err(_))
  load.force.fill(0.0)
  assert_true(start(p) is Err(_))
  load.force[0] = 1.0
  assert_true(start(p) is Err(_))
}

///|
test "positive work equal to energy still fails when displacement is not equilibrated" {
  let p = preset(0, 6, 3, 0.5, 1.5).unwrap()
  let f = p.loads[0].force
  let frame = start(p).unwrap().step().unwrap()
  let real = @fem.audit(
    p.nx,
    p.ny,
    frame.density,
    p.fixed,
    f,
    frame.displacement,
  ).unwrap()
  assert_true(check_equilibrium(real) is Ok(_))
  // Restrict all motion to the loaded DOF, then rescale so fᵀu = uᵀKu.
  let u = f.copy()
  let probe = @fem.audit(p.nx, p.ny, frame.density, p.fixed, f, u).unwrap()
  u[1] *= probe.compliance / probe.energy
  let fake = @fem.audit(p.nx, p.ny, frame.density, p.fixed, f, u).unwrap()
  assert_true(fake.compliance > 0.0 && fake.residual > 0.1)
  check_relative(fake.compliance, fake.energy)
  assert_true(check_equilibrium(fake) is Err(_))
}

///|
test "an overflowing late load leaves the whole iteration uncommitted" {
  let p = two_load_problem()
  p.loads[1].force[2 * p.nx] = 1.0e290
  let s = start(p).unwrap()
  let before = s.x.copy()
  for _ in 0..<2 {
    assert_true(s.step() is Err(_))
    assert_true(s.count == 0 && !s.done && s.x == before)
  }
}

///|
test "convergence publishes only solved densities and closes the session" {
  let p = preset(2, 8, 4, 0.5, 1.5).unwrap()
  let s = start(p).unwrap()
  let mut count = 0
  while !s.done && count < 200 {
    let frame = s.step().unwrap()
    count += 1
    assert_true(frame.iteration == count)
    assert_true(frame.converged == (frame.change <= 0.01))
    assert_true(frame.volume <= p.budget + 1.0e-12)
    assert_true(frame.density == s.domain.physical(frame.design))
    check_relative(frame.compliance, weighted_work(p, frame.density))
  }
  assert_true(s.done && count > 1)
  let before = s.x.copy()
  assert_true(s.step() is Err("session already converged"))
  assert_true(s.done && s.count == count && s.x == before)
}

///|
test "regularization alone cannot masquerade as a converged support path" {
  let p = preset(1, 30, 10, 0.4, 1.0).unwrap()
  for j in 0..<10 {
    for i in 0..<12 {
      p.mask[30 * j + i] = 2
    }
  }
  let s = start(p).unwrap()
  assert_true(s.step() is Err("physical load disconnected from supports"))
  assert_true(s.count == 0 && !s.done)
  assert_true(start({ ..p, budget: 0.5, }).unwrap().step() is Ok(_))
}

///|
test "one pin left on a loaded island cannot constrain rotation" {
  let p = preset(2, 12, 4, 0.4, 1.5).unwrap()
  for j in 0..<4 {
    p.mask[j * 12 + 10] = 1
  }
  assert_true(start(p) is Err("load disconnected from supports"))
}
