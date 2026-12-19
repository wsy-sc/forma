///|
fn close(a : Double, b : Double, tol~ : Double = 1.0e-12) -> Unit raise {
  assert_true((a - b).abs() <= tol, msg="expected \{b}, got \{a}")
}

///|
fn total(a : FixedArray[Double]) -> Double {
  let mut v = 0.0
  for x in a {
    v += x
  }
  v
}

///|
fn[T] rejected(v : Result[T, String]) -> Bool {
  match v {
    Ok(_) => false
    Err(reason) => reason.length() > 0
  }
}

///|
test "invalid shape, radius, budget and mask are rejected before allocation" {
  let nan = 0.0 / 0.0
  assert_true(rejected(@design.prepare(0, 2, 1.5, 0.4, [])))
  assert_true(rejected(@design.prepare(2, 0, 1.5, 0.4, [])))
  assert_true(rejected(@design.prepare(2147483647, 2, 1.5, 0.4, [0])))
  assert_true(rejected(@design.prepare(3, 1, 1.5, 0.4, [0, 1])))
  assert_true(rejected(@design.prepare(1, 1, 1.5, 0.4, [3])))
  for r in [0.99, 5.001, nan, 1.0 / 0.0] {
    assert_true(rejected(@design.prepare(1, 1, r, 0.4, [0])))
  }
  for b in [-0.01, 1.01, nan] {
    assert_true(rejected(@design.prepare(1, 1, 1.0, b, [0])))
  }
}

///|
test "constant field stays constant at corners and for a stencil wider than the mesh" {
  for r in [1.0, 1.5, 2.0, 3.25, 5.0] {
    let d = @design.prepare(4, 2, r, 0.4, FixedArray::make(8, 0)).unwrap()
    close(d.minimum, 0.0)
    close(d.capacity, 1.0)
    close(d.target, 0.4)
    let x = d.initial()
    for v in d.physical(x) {
      close(v, 0.4)
    }
    close(total(d.adjoint(FixedArray::make(8, 1.0))), 8.0)
  }
}

///|
test "solid and void are clamped on both sides of the filter" {
  let mask : FixedArray[Int32] = [1, 0, 2]
  let d = @design.prepare(3, 1, 1.5, 0.5, mask).unwrap()
  // At the center the stencil is [0.2, 0.6, 0.2]. A mandatory solid
  // accounts for more than 1/3 of this domain even when the design is zero.
  close(d.minimum, 0.4)
  close(d.capacity, 0.6)
  close(d.initial()[1], 0.5)
  mask.fill(0)
  let rho = d.physical([1.0, 0.5, 0.0])
  close(rho[0], 0.0)
  close(rho[1], 0.5)
  close(rho[2], 1.0)
  let g = d.adjoint([3.0, 2.0, -7.0])
  close(g[0], 0.0)
  close(g[1], 1.2)
  close(g[2], 0.0)
  assert_true(rejected(@design.prepare(3, 1, 1.5, 0.39, [1, 0, 2])))
}

///|
test "30x10 external 4x4 passive-hole volume and derivative regression" {
  let mask = FixedArray::makei(300, fn(i) {
    let x = i % 30
    let y = i / 30
    if x >= 13 && x < 17 && y >= 3 && y < 7 {
      1
    } else {
      0
    }
  })
  let d = @design.prepare(30, 10, 1.5, 0.4, mask).unwrap()
  let x = d.initial()
  close(x[0], 0.426600901331615)
  let rho = d.physical(x)
  let dv = d.adjoint(FixedArray::make(300, 1.0))
  close(total(rho), 120.0, tol=2.0e-11)
  close(dv[4 * 30 + 12], 0.8252543830363173)
  for i in 0..<300 {
    if mask[i] == 1 {
      assert_true(x[i] == 0.0 && rho[i] == 0.0 && dv[i] == 0.0)
    }
  }
}

///|
test "large void saturates below budget, including loss through filter at the boundary" {
  let mask = FixedArray::makei(300, fn(i) {
    let x = i % 30
    let y = i / 30
    if x >= 4 && x < 26 && y >= 1 && y < 9 {
      1
    } else {
      0
    }
  })
  let d = @design.prepare(30, 10, 1.5, 0.4, mask).unwrap()
  close(d.capacity * 300.0, 111.97646441758229)
  close(d.target, d.capacity)
  close(total(d.physical(d.initial())), 111.97646441758229)
  let s = d.propose(d.initial(), FixedArray::make(300, -1.0), false).unwrap()
  close(s.change, 0.0)
}

///|
test "transpose through both masks agrees with every derivative of a quadratic objective" {
  let mask = FixedArray::makei(35, fn(i) {
    if i % 11 == 0 {
      1
    } else if i % 8 == 0 {
      2
    } else {
      0
    }
  })
  for r in [1.0, 1.5, 2.7, 5.0] {
    let d = @design.prepare(7, 5, r, 0.5, mask).unwrap()
    let x = FixedArray::makei(35, fn(i) { 0.1 + (i % 7).to_double() / 10.0 })
    let rho = d.physical(x)
    fn cost(z : FixedArray[Double]) -> Double {
      total(d.physical(z).mapi(fn(i, v) { (i + 1).to_double() * v * v }))
    }
    let dc = d.adjoint(rho.mapi(fn(i, v) { 2.0 * (i + 1).to_double() * v }))
    for i in 0..<35 {
      let plus = x.copy()
      let minus = x.copy()
      plus[i] += 1.0e-5
      minus[i] -= 1.0e-5
      close(dc[i], (cost(plus) - cost(minus)) / 2.0e-5, tol=1.0e-8)
    }
  }
}

///|
test "strict OC enforces volume, reference OC retains DTU last-trial rounding" {
  let d = @design.prepare(4, 1, 1.0, 0.4, [0, 0, 0, 0]).unwrap()
  let g : FixedArray[Double] = [-1.0, -4.0, -100.0, -0.1]
  let x = d.initial()
  let strict = d.propose(x, g, false).unwrap()
  close(strict.x[0], 0.8 / 3.0, tol=1.0e-10)
  close(strict.x[1], 1.6 / 3.0, tol=1.0e-10)
  close(strict.x[2], 0.6)
  close(strict.x[3], 0.2)
  close(strict.change, 0.2)
  assert_true(total(strict.x) <= 1.6 + 1.0e-14)
  let dt = d.propose(x, g, true).unwrap()
  close(dt.x[0], 0.2665536196836615)
  close(dt.x[1], 0.533107239367323)
  close(total(dt.x) / 4.0, 0.3999152147627461)
  close(total(x), 1.6)
  close(g[2], -100.0)
}

///|
test "flat sensitivity, empty budget, mandatory-only and infeasible warm starts" {
  let d = @design.prepare(2, 1, 2.0, 0.5, [0, 0]).unwrap()
  for compare in [true, false] {
    let out = d.propose(d.initial(), [0.0, 0.0], compare).unwrap()
    close(out.change, 0.0)
    assert_true(rejected(d.propose([1.0, 1.0], [-1.0, -1.0], compare)))
    let mandatory = @design.prepare(2, 1, 1.5, 1.0, [2, 1]).unwrap()
    let y = mandatory.propose(mandatory.initial(), [0.0, 0.0], compare).unwrap()
    close(y.change, 0.0)
    close(y.x[0], 1.0)
    close(y.x[1], 0.0)
    let empty = @design.prepare(1, 1, 5.0, 0.0, [0]).unwrap()
    close(empty.propose([0.0], [-1.0], compare).unwrap().change, 0.0)
  }
  assert_true(rejected(d.propose([0.5], [0.0, 0.0], false)))
  assert_true(rejected(d.propose([0.5, 0.5], [-1.0], false)))
  assert_true(rejected(d.propose([0.5, 0.5], [0.0 / 0.0, 1.0], false)))
  assert_true(rejected(d.propose([0.5, -1.0], [-1.0, 0.0], false)))
}

///|
test "strict mode respects physical budget through 32 nonuniform moves" {
  let mask = FixedArray::makei(144, fn(i) {
    if i % 19 == 0 {
      2
    } else if i % 5 == 0 {
      1
    } else {
      0
    }
  })
  let d = @design.prepare(16, 9, 2.5, 0.41, mask).unwrap()
  let mut x = d.initial()
  for k in 0..<32 {
    let g = d.adjoint(
      FixedArray::makei(144, fn(i) { -((i * 83 + k * 17) % 127).to_double() }),
    )
    let out = d.propose(x, g, false).unwrap()
    let rho = d.physical(out.x)
    let volume = total(rho) / 144.0
    assert_true(volume <= 0.41 + 1.0e-13 && volume > 0.40999999)
    assert_true(out.change <= 0.2 + 1.0e-15)
    for i in 0..<144 {
      assert_true(out.x[i] >= 0.0 && out.x[i] <= 1.0)
      if mask[i] != 0 {
        let expected = if mask[i] == 2 { 1.0 } else { 0.0 }
        assert_true(out.x[i] == expected && rho[i] == expected)
      }
    }
    x = out.x
  }
}

///|
test "strict OC is scale invariant with very small and very large sensitivities" {
  let d = @design.prepare(3, 1, 1.5, 0.3, [0, 1, 0]).unwrap()
  let x = d.initial()
  let base = d.propose(x, [-0.5, 0.0, -1.0], false).unwrap()
  // dv = 0.75 here, so -1.6e308/dv would overflow before bisection.
  for scale in [1.6e308, 1.0e-300] {
    let y = d.propose(x, [-0.5 * scale, 0.0, -scale], false).unwrap()
    for i in 0..<3 {
      close(y.x[i], base.x[i])
    }
  }
}
