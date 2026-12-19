///|
fn space_pair() -> @forma.Problem {
  let p = @forma.preset(1, 6, 3, 1.0, 1.0).unwrap()
  let force = FixedArray::make(p.fixed.length(), 0.0)
  force[7] = 1.0
  p.loads.push({ force, weight: 0.001, })
  p
}

///|
test "signed stresses and directional fields match independent solves" {
  let p = space_pair()
  let solid = FixedArray::make(18, true)
  let space = @forma.load_space(p, solid).unwrap()
  let report = space.stress_map().unwrap()
  let factor = @fem.factor_solid(p.nx, p.ny, solid, p.fixed).unwrap()
  for axis in [[1.0, 0.0], [0.0, -1.0], [0.6, -0.8], [-0.8, -0.6]] {
    let f = FixedArray::makei(p.fixed.length(), fn(i) {
      axis[0] * p.loads[0].force[i] + axis[1] * p.loads[1].force[i]
    })
    let (ref_sol, tensor) = factor.solve_tensor(f).unwrap()
    let q = space.probe([axis[0], axis[1]]).unwrap()
    assert_true((q.compliance / ref_sol.compliance - 1.0).abs() < 1.0e-11)
    assert_true(q.residual < 1.0e-10)
    for i, u in q.displacement {
      assert_true((u - ref_sol.displacement[i]).abs() < 1.0e-10)
    }
    for i, v in tensor {
      let linear = axis[0] * report.tensors[0][i] +
        axis[1] * report.tensors[1][i]
      assert_true((v - linear).abs() < 1.0e-11)
    }
    for i, sigma in q.stress {
      assert_true((sigma - ref_sol.stress[i]).abs() < 1.0e-11)
      assert_true(sigma < report.max_stress[i] + 1.0e-11)
    }
  }
}

///|
test "each cell reaches its own stress bound and exports are detached" {
  let p = space_pair()
  let solid = FixedArray::make(18, true)
  let space = @forma.load_space(p, solid).unwrap()
  let report = space.stress_map().unwrap()
  solid.fill(false)
  p.loads.clear()
  for i, peak in report.max_stress {
    let axis = FixedArray::makei(2, fn(k) { report.directions[2 * i + k] })
    let q = space.probe(axis).unwrap()
    assert_true((q.stress[i] - peak).abs() < 1.0e-11)
    assert_true(peak <= report.critical_peak)
  }
  report.solid.fill(false)
  report.problem.loads.clear()
  report.base.displacements[0].fill(0.0)
  report.tensors[1].fill(0.0)
  let again = space.stress_map().unwrap()
  assert_true(report.critical_peak == again.critical_peak)
  assert_true(again.eigen_residual <= 1.0e-10)
  assert_true(again.critical_residual <= 1.0e-8)
}

///|
test "one and eight proportional cases have exact singular values" {
  let p = @forma.preset(1, 6, 3, 1.0, 1.0).unwrap()
  let solid = FixedArray::make(18, true)
  let one = @forma.load_space(p, solid).unwrap().stress_map().unwrap()
  for i in 1..<8 {
    let sign = if i % 2 == 0 { 1.0 } else { -1.0 }
    let f = FixedArray::makei(p.fixed.length(), fn(j) {
      sign * p.loads[0].force[j]
    })
    p.loads.push({ force: f, weight: i.to_double(), })
  }
  let space = @forma.load_space(p, solid).unwrap()
  let r = space.stress_map().unwrap()
  for i, v in r.max_stress {
    assert_true((one.base.stress[i] - one.max_stress[i]).abs() < 1.0e-11)
    assert_true((v - 8.0.sqrt() * one.max_stress[i]).abs() < 1.0e-11)
  }
  assert_true(
    (r.critical_compliance / one.critical_compliance - 8.0).abs() < 1.0e-10,
  )
}

///|
test "zero response components and voids use zero directions" {
  let p = @forma.preset(1, 6, 3, 1.0, 1.0).unwrap()
  let solid = FixedArray::makei(18, fn(i) { i < 6 || i >= 12 })
  let report = @forma.load_space(p, solid).unwrap().stress_map().unwrap()
  for i in 6..<18 {
    assert_true(report.directions[i] == 0.0 && report.max_stress[i] == 0.0)
    for j in 0..<3 {
      assert_true(report.tensors[0][3 * i + j] == 0.0)
    }
  }
}

///|
test "cancelled or nonunit probe does not invalidate a usable basis" {
  let p = space_pair()
  p.loads[1].force.fill(0.0)
  p.loads[1].force[27] = 1.0
  let space = @forma.load_space(p, FixedArray::make(18, true)).unwrap()
  let x = 0.5.sqrt()
  assert_true(space.probe([x, -x]) is Err(_))
  assert_true(space.probe([0.0, 0.0]) is Err(_))
  assert_true(space.probe([1.0, 1.0]) is Err(_))
  assert_true(space.probe([1.0]) is Err(_))
  assert_true(space.probe([0.0 / 0.0, 0.0]) is Err(_))
  assert_true(space.probe([x, x]) is Ok(_))
}

///|
test "load spaces reject bad geometry, supports, masks and budget" {
  let p = @forma.preset(1, 6, 3, 0.5, 1.0).unwrap()
  let solid = FixedArray::make(18, true)
  assert_true(@forma.load_space(p, solid) is Err(_))
  assert_true(@forma.load_space(p, []) is Err(_))
  solid.fill(false)
  assert_true(@forma.load_space(p, solid) is Err(_))
  for i in 0..<6 {
    solid[i] = true
  }
  assert_true(@forma.load_space(p, solid) is Ok(_))
  p.mask[0] = 1
  assert_true(@forma.load_space(p, solid) is Err(_))
  p.mask[0] = 0
  p.fixed.fill(false)
  assert_true(@forma.load_space(p, solid) is Err(_))
}
