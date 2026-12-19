///|
test "five strain rows reproduce the quadrature element stiffness" {
  let b = addition_basis()
  let k = unit_element()
  for i in 0..<8 {
    for j in 0..<8 {
      let mut v = 0.0
      for r in 0..<5 {
        v += b[8 * r + i] * b[8 * r + j]
      }
      assert_true((v - k[i * 8 + j]).abs() < 1.0e-15)
    }
  }
}

///|
test "selected inverse matches unit solves across every retained band entry" {
  for (nx, ny) in [(6, 3), (3, 6)] {
    let fixed = FixedArray::make(2 * (nx + 1) * (ny + 1), false)
    fixed[0] = true
    fixed[1] = true
    fixed[2 * nx + 1] = true
    let cells = FixedArray::makei(nx * ny, fn(i) {
      i < nx || i % nx == 0 || i % nx == nx - 1
    })
    let f = factor_solid(nx, ny, cells, fixed).unwrap()
    let z = selected_inverse(f).unwrap()
    let n = f.band.length() / f.stride
    assert_true(z.length() == f.band.length() && f.stride < n)
    for j in 0..<n {
      let rhs = FixedArray::make(n, 0.0)
      rhs[j] = 1.0
      substitute(f.band, f.stride, rhs)
      for i = (j + 1 - f.stride).max(0); i <= j; i = i + 1 {
        let actual = z[i * f.stride + j - i]
        assert_true((actual - rhs[i]).abs() < 1.0e-11 * (1.0 + rhs[i].abs()))
      }
    }
  }
}

///|
/// Test-only oracle. Rebuild every edge neighbor and compute the full
/// matrix Fᵀ(U_before - U_after), including signed cross-case terms.
fn compare_additions(
  nx : Int32,
  ny : Int32,
  cells : FixedArray[Bool],
  fixed : FixedArray[Bool],
  loads : Array[FixedArray[Double]],
) -> FixedArray[FixedArray[Double]?] raise {
  let f = factor_solid(nx, ny, cells, fixed).unwrap()
  let u = loads.map(fn(force) { f.solve(force).unwrap().displacement })
  let gains = f.addition_gains(fixed, u).unwrap()
  let m = loads.length()
  assert_true(gains.length() == nx * ny)
  for e, taken in cells {
    let mut edge = false
    for j, exists in cells {
      if exists && (e % nx - j % nx).abs() + (e / nx - j / nx).abs() == 1 {
        edge = true
      }
    }
    if taken || !edge {
      assert_true(gains[e] is None)
      continue
    }
    let next = cells.copy()
    next[e] = true
    let new_factor = match factor_solid(nx, ny, next, fixed) {
      Err(reason) => {
        assert_true(reason == "point contact between distinct solid components")
        assert_true(gains[e] is None)
        continue
      }
      Ok(p) => p
    }
    let gain = gains[e].unwrap()
    assert_true(gain.length() == m * m)
    for j, force in loads {
      let after = new_factor.solve(force).unwrap()
      assert_true(after.residual < 1.0e-9)
      assert_true(gain[j * m + j] >= 0.0)
      for i, other in loads {
        let mut delta = 0.0
        for k, v in other {
          delta += v * (u[j][k] - after.displacement[k])
        }
        assert_true(gain[i * m + j] == gain[j * m + i])
        assert_true(
          (gain[i * m + j] - delta).abs() <= 1.0e-9 * (1.0 + delta.abs()),
        )
      }
    }
  }
  // Selected inversion and all local solves must leave the original factor intact.
  assert_true(f.solve(loads[0]).unwrap().displacement == u[0])
  gains
}

///|
test "all sixteen combinations of new-node restraints agree with eight-case rebuilds" {
  let cells : FixedArray[Bool] = [true, false]
  let fixed = FixedArray::make(12, false)
  for d in [0, 1, 6] {
    fixed[d] = true
  }
  let loads = Array::makei(8, fn(i) {
    let force = FixedArray::make(12, 0.0)
    force[[2, 3, 8, 9][i % 4]] = if i < 4 { 1.0 } else { -1.0 }
    force
  })
  for bits in 0..<16 {
    for k, d in [4, 5, 10, 11] {
      fixed[d] = (bits & (1 << k)) != 0
    }
    let gain = compare_additions(2, 1, cells, fixed, loads)[1].unwrap()
    for i in 0..<4 {
      assert_true(gain[8 * i + i] == -gain[8 * i + i + 4])
    }
  }
}

///|
test "edge growth along wide and tall strips rejects non-neighbors" {
  for (nx, ny) in [(7, 4), (4, 7)] {
    let cells = FixedArray::makei(nx * ny, fn(i) {
      if nx > ny {
        i / nx == 1
      } else {
        i % nx == 1
      }
    })
    let fixed = FixedArray::make(2 * (nx + 1) * (ny + 1), false)
    for d in 0..<fixed.length() {
      fixed[d] = if nx > ny { d / 2 % (nx + 1) == 0 } else { d / 2 < nx + 1 }
    }
    let tip = if nx > ny { nx + 1 + nx } else { ny * (nx + 1) + 1 }
    let h = FixedArray::make(fixed.length(), 0.0)
    let v = h.copy()
    h[tip * 2] = 1.0
    v[tip * 2 + 1] = 1.0
    let gains = compare_additions(nx, ny, cells, fixed, [h, v])
    let mut count = 0
    for g in gains {
      if g is Some(_) {
        count += 1
      }
    }
    assert_true(count == 14)
  }
}

///|
test "joining two edge components is legal but touching a third corner is not" {
  // Two anchored squares with a one-cell gap. Their new shared strip
  // couples previously independent loads, giving nonzero off-diagonals.
  let fixed = FixedArray::make(16, false)
  for i in [0, 1, 8, 6, 7, 14] {
    fixed[i] = true
  }
  let a = FixedArray::make(16, 0.0)
  let b = a.copy()
  a[2] = 1.0
  b[4] = 1.0
  let gain = compare_additions(3, 1, [true, false, true], fixed, [a, b])[1].unwrap()
  assert_true(gain[1].abs() > 0.01)
  // #..   The two middle cells could share an edge with one component
  // ..#   but would then touch the other one at a single point.
  let fixed = FixedArray::make(24, false)
  for i in [0, 1, 8, 14, 15, 22] {
    fixed[i] = true
  }
  let f = FixedArray::make(24, 0.0)
  f[2] = 1.0
  let out = compare_additions(
    3,
    2,
    [true, false, false, false, false, true],
    fixed,
    [f],
  )
  assert_true(out[1] is None && out[4] is None)
  assert_true(out[2] is Some(_) && out[3] is Some(_))
}

///|
test "filling a hole or reaching a corner in the same body is legal" {
  let fixed = FixedArray::make(40, false)
  fixed[2] = true
  fixed[3] = true
  fixed[9] = true
  let force = FixedArray::make(40, 0.0)
  force[39] = 1.0
  // .###  Adding (1,1) is legal even though (2,2) also meets it
  // ...#  diagonally. They belong to the same body around the right.
  // ..##
  let cells : FixedArray[Bool] = [
    false, true, true, true, false, false, false, true, false, false, true, true,
  ]
  let first = compare_additions(4, 3, cells, fixed, [force])
  assert_true(first[5] is Some(_))
  cells[5] = true
  let second = compare_additions(4, 3, cells, fixed, [force])
  assert_true(second[6] is Some(_))
}

///|
test "a candidate against a completely clamped edge has a valid zero gain" {
  let fixed = FixedArray::make(12, false)
  for i in [2, 3, 8, 9] {
    fixed[i] = true
  }
  let load = FixedArray::make(12, 0.0)
  load[5] = 1.0
  let g = compare_additions(2, 1, [false, true], fixed, [load])
  assert_true(g[0].unwrap()[0] == 0.0)
  let full = compare_additions(2, 1, [true, true], fixed, [load])
  assert_true(full[0] is None && full[1] is None)
}

///|
test "reject inconsistent support flags and malformed or inactive fields" {
  let fixed = FixedArray::make(12, false)
  for d in [0, 1, 6] {
    fixed[d] = true
  }
  let f = factor_solid(2, 1, [true, false], fixed).unwrap()
  let continuous = factor(2, 1, [1.0, 0.0], fixed).unwrap()
  let u = FixedArray::make(12, 0.0)
  assert_true(continuous.addition_gains(fixed, [u]) is Err(_))
  assert_true(f.addition_gains([], [u]) is Err(_))
  assert_true(f.addition_gains(fixed, []) is Err(_))
  assert_true(f.addition_gains(fixed, [[]]) is Err(_))
  assert_true(f.addition_gains(fixed, Array::make(9, u)) is Err(_))
  fixed[0] = false
  assert_true(f.addition_gains(fixed, [u]) is Err(_))
  fixed[0] = true
  for d in [0, 4] {
    u[d] = 1.0
    assert_true(f.addition_gains(fixed, [u]) is Err(_))
    u[d] = 0.0
  }
  u[3] = 0.0 / 0.0
  assert_true(f.addition_gains(fixed, [u]) is Err(_))
}

///|
test "all 3x3 cell masks with a clamped left side match independent rebuilds" {
  let fixed = FixedArray::makei(32, fn(i) { i / 2 % 4 == 0 })
  let mut models = 0
  let mut candidates = 0
  for mask in 0..<512 {
    let solid = FixedArray::makei(9, fn(i) { (mask & (1 << i)) != 0 })
    let f = match factor_solid(3, 3, solid, fixed) {
      Err(_) => continue
      Ok(f) => f
    }
    let a = FixedArray::makei(32, fn(i) {
      if f.eq[i] < 0 {
        0.0
      } else {
        ((i * 5 + 1) % 13 - 6).to_double() / 8.0
      }
    })
    let b = FixedArray::makei(32, fn(i) {
      if f.eq[i] < 0 {
        0.0
      } else {
        ((i * 7 + 3) % 17 - 8).to_double() / 8.0
      }
    })
    let gains = compare_additions(3, 3, solid, fixed, [a, b])
    models += 1
    for g in gains {
      if g is Some(_) {
        candidates += 1
      }
    }
  }
  assert_true(models == 191 && candidates == 576)
}

///|
/// Avoid subtracting nearly equal global work values. With W and V
/// denoting old and new displacements, an independent identity gives
/// ΔG = (W-V)ᵀ K_old (W-V) + Vᵀ K_cell V. Evaluate by quadrature.
fn change_energy(
  nx : Int32,
  cells : FixedArray[Bool],
  added : Int32,
  before : Array[FixedArray[Double]],
  after : Array[FixedArray[Double]],
) -> FixedArray[Double] {
  let k = unit_element()
  let pitch = 2 * (nx + 1)
  let offsets = [0, 1, 2, 3, pitch + 2, pitch + 3, pitch, pitch + 1]
  let m = before.length()
  let energy = FixedArray::make(m * m, 0.0)
  let du = FixedArray::make(m * 8, 0.0)
  for e, active in cells {
    if !active && e != added {
      continue
    }
    let top = 2 * (e + e / nx)
    for c in 0..<m {
      for i, offset in offsets {
        let d = top + offset
        du[8 * c + i] = if active {
          before[c][d] - after[c][d]
        } else {
          after[c][d]
        }
      }
      // Remove each cell's translation before multiplying by K.
      for i = 7; i >= 0; i = i - 1 {
        du[8 * c + i] -= du[8 * c + i % 2]
      }
    }
    for a in 0..<m {
      for b in 0..<m {
        let mut work = 0.0
        for i in 0..<8 {
          for j in 0..<8 {
            work += du[8 * a + i] * k[8 * i + j] * du[8 * b + j]
          }
        }
        energy[a * m + b] += work
      }
    }
  }
  energy
}

///|
test "60x20 perforated plate compares selected gains to fresh full factorizations" {
  let nx = 60
  let ny = 20
  let ndof = (nx + 1) * (ny + 1) * 2
  let fixed = FixedArray::makei(ndof, fn(i) { i / 2 % (nx + 1) == 0 })
  let cells = FixedArray::makei(nx * ny, fn(i) {
    let x = i % nx
    let y = i / nx
    x < 8 || x >= 52 || y < 4 || y >= 16 || (x >= 28 && x < 32)
  })
  let f = factor_solid(nx, ny, cells, fixed).unwrap()
  let a = FixedArray::make(ndof, 0.0)
  let b = a.copy()
  a[ndof - 1] = 1.0
  b[2 * nx] = -0.5
  b[2 * nx + 1] = 0.25
  let u = f.solve(a).unwrap().displacement
  let v = f.solve(b).unwrap().displacement
  let gains = f.addition_gains(fixed, [u, v]).unwrap()
  for cell in [4 * nx + 8, 4 * nx + 19, 9 * nx + 32, 15 * nx + 51] {
    let gain = gains[cell].unwrap()
    let updated = cells.copy()
    updated[cell] = true
    let next = factor_solid(nx, ny, updated, fixed).unwrap()
    let s = next.solve(a).unwrap()
    let t = next.solve(b).unwrap()
    let exact = [
      u[ndof - 1] - s.compliance,
      v[ndof - 1] - t.displacement[ndof - 1],
      0.25 * (u[2 * nx + 1] - s.displacement[2 * nx + 1]) -
      0.5 * (u[2 * nx] - s.displacement[2 * nx]),
      0.25 * v[2 * nx + 1] - 0.5 * v[2 * nx] - t.compliance,
    ]
    let energy = change_energy(nx, cells, cell, [u, v], [
      s.displacement,
      t.displacement,
    ])
    for j, delta in exact {
      let err = (gain[j] - energy[j]).abs()
      assert_true((gain[j] - delta).abs() <= 1.0e-8 * (1.0 + delta.abs()))
      assert_true(err <= 1.0e-11 * (1.0 + energy[j].abs()))
    }
  }
}
