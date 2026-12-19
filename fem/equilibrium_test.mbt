///|
/// Half MBB beam. Top-left unit load, symmetry along left edge,
/// vertical roller at lower right.
fn mbb(nx : Int32, ny : Int32) -> (FixedArray[Bool], FixedArray[Double]) {
  let n = 2 * (nx + 1) * (ny + 1)
  let supports = FixedArray::make(n, false)
  let load = FixedArray::make(n, 0.0)
  for y = 0; y <= ny; y = y + 1 {
    supports[2 * y * (nx + 1)] = true
  }
  supports[n - 1] = true
  load[1] = 1.0
  (supports, load)
}

///|
test "uniform half-MBB against independent DTU reference loads" {
  for
    (nx, ny, reference) in [
      (30, 10, 1922.9585839785505),
      (60, 20, 1966.8400255201561),
    ] {
    let (fixed, force) = mbb(nx, ny)
    let rho = FixedArray::make(nx * ny, 0.4)
    let solution = @fem.factor(nx, ny, rho, fixed)
      .unwrap()
      .solve(force)
      .unwrap()
    assert_true((solution.compliance / reference - 1.0).abs() < 1.0e-9)
    assert_true((solution.energy / reference - 1.0).abs() < 1.0e-9)
    assert_true(solution.residual < 1.0e-10)
    let mut rx = 0.0
    let mut ry = 0.0
    let mut moment = 0.0
    for j = 0; j < force.length() / 2; j = j + 1 {
      let x = (j % (nx + 1)).to_double()
      let y = (j / (nx + 1)).to_double()
      if fixed[2 * j] {
        rx += solution.reaction[2 * j]
        moment -= y * solution.reaction[2 * j]
      }
      if fixed[2 * j + 1] {
        ry += solution.reaction[2 * j + 1]
        moment += x * solution.reaction[2 * j + 1]
      }
    }
    assert_true(rx.abs() < 1.0e-9)
    assert_true((ry + 1.0).abs() < 1.0e-9)
    assert_true(moment.abs() < 1.0e-8)
  }
}

///|
test "exact plane-stress patch with Poisson contraction and unit traction" {
  // An analytical affine field on a tall, a wide, and a single-cell
  // grid exercises both equation orderings and all free boundary nodes.
  for (nx, ny) in [(1, 1), (5, 2), (2, 5)] {
    let n = 2 * (nx + 1) * (ny + 1)
    let fixed = FixedArray::make(n, false)
    let force = FixedArray::make(n, 0.0)
    fixed[1] = true
    for y = 0; y <= ny; y = y + 1 {
      fixed[2 * y * (nx + 1)] = true
      force[2 * (y * (nx + 1) + nx)] = if y == 0 || y == ny { 0.5 } else { 1.0 }
    }
    let rho = FixedArray::make(nx * ny, 1.0)
    let sol = @fem.factor(nx, ny, rho, fixed).unwrap().solve(force).unwrap()
    for i = 0; i < n / 2; i = i + 1 {
      let x = (i % (nx + 1)).to_double()
      let y = (i / (nx + 1)).to_double()
      assert_true((sol.displacement[2 * i] - x).abs() < 1.0e-10)
      assert_true((sol.displacement[2 * i + 1] + 0.3 * y).abs() < 1.0e-10)
    }
    for e = 0; e < rho.length(); e = e + 1 {
      assert_true((sol.ce[e] - 1.0).abs() < 1.0e-11)
      assert_true((sol.stress[e] - 1.0).abs() < 1.0e-11)
    }
    assert_true((sol.energy - (nx * ny).to_double()).abs() < 1.0e-10)
  }
}

///|
test "a reusable factor owns its inputs and recovers independent solutions" {
  let (fixed, f) = mbb(5, 3)
  let rho = FixedArray::makei(15, fn(i) { 0.2 + 0.04 * i.to_double() })
  let p = @fem.factor(5, 3, rho, fixed).unwrap()
  let s = p.solve(f).unwrap()
  rho.fill(0.0)
  fixed.fill(false)
  f[1] = -2.0
  let t = p.solve(f).unwrap()
  assert_true(t.residual < 1.0e-10)
  assert_true((t.compliance / s.compliance - 4.0).abs() < 1.0e-10)
  for i = 0; i < f.length(); i = i + 1 {
    assert_true((t.displacement[i] + 2.0 * s.displacement[i]).abs() < 1.0e-9)
  }
}

///|
test "an exactly balanced work scalar cannot certify a zero iterate" {
  let (fixed, force) = mbb(3, 2)
  let rho = FixedArray::make(6, 1.0)
  let u = FixedArray::make(fixed.length(), 0.0)
  let wrong = @fem.audit(3, 2, rho, fixed, force, u).unwrap()
  assert_true(wrong.compliance == wrong.energy)
  assert_true(wrong.residual == 1.0)
  let exact = @fem.factor(3, 2, rho, fixed).unwrap().solve(force).unwrap()
  let check = @fem.audit(3, 2, rho, fixed, force, exact.displacement).unwrap()
  assert_true(check.residual < 1.0e-10)
  exact.displacement[1] += 0.02
  let altered = @fem.audit(3, 2, rho, fixed, force, exact.displacement).unwrap()
  assert_true(altered.residual > 1.0e-3)
  assert_true(check.displacement[1] != altered.displacement[1])
}

///|
test "independent load cases obey Maxwell reciprocity after permuting DOFs" {
  let (fixed, f) = mbb(7, 3)
  let rho = FixedArray::makei(21, fn(i) {
    0.1 + ((i * 7 + 3) % 13).to_double() * 0.07
  })
  let p = @fem.factor(7, 3, rho, fixed).unwrap()
  let g = FixedArray::make(f.length(), 0.0)
  g[7] = 0.25
  g[24] = -0.5
  let s = p.solve(f).unwrap()
  let t = p.solve(g).unwrap()
  let mut f_on_t = 0.0
  let mut g_on_s = 0.0
  for i = 0; i < f.length(); i = i + 1 {
    f_on_t += f[i] * t.displacement[i]
    g_on_s += g[i] * s.displacement[i]
  }
  assert_true((f_on_t - g_on_s).abs() < 1.0e-9)
  // The compliance adjoint uses unscaled element energies. This central
  // difference would fail if the modulus were included in ce twice.
  let e = 8
  let a = rho[e]
  let analytical = -3.0 * (1.0 - 1.0e-9) * a * a * s.ce[e]
  let h = 1.0e-5
  rho[e] = a + h
  let cp = @fem.factor(7, 3, rho, fixed).unwrap().solve(f).unwrap().compliance
  rho[e] = a - h
  let cm = @fem.factor(7, 3, rho, fixed).unwrap().solve(f).unwrap().compliance
  let numerical = (cp - cm) / (2.0 * h)
  assert_true((numerical / analytical - 1.0).abs() < 1.0e-5)
}

///|
test "a single empty cell retains E_min but cannot manufacture stiffness" {
  let (fixed, f) = mbb(1, 1)
  let full = @fem.factor(1, 1, [1.0], fixed).unwrap().solve(f).unwrap()
  let empty = @fem.factor(1, 1, [0.0], fixed).unwrap().solve(f).unwrap()
  assert_true(
    (empty.compliance * 1.0e-9 / full.compliance - 1.0).abs() < 1.0e-10,
  )
  assert_true((empty.stress[0] - full.stress[0]).abs() < 1.0e-10)
  assert_true(empty.residual < 1.0e-12)
}

///|
test "loading a support changes the reaction, not displacement or work" {
  let (fixed, f) = mbb(4, 3)
  let model = @fem.factor(4, 3, FixedArray::make(12, 0.7), fixed).unwrap()
  let a = model.solve(f).unwrap()
  f[0] = 42.0
  let b = model.solve(f).unwrap()
  assert_true(a.compliance == b.compliance)
  assert_true((a.reaction[0] - b.reaction[0] - 42.0).abs() < 1.0e-12)
  assert_true(a.residual == b.residual)
}
