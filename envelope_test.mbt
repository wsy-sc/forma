///|
/// Choosing F=I makes the displacement columns equal the work matrix.
fn basis(n : Int32) -> Array[@forma.Load] {
  Array::makei(n, fn(i) {
    let force = FixedArray::make(n, 0.0)
    force[i] = 1.0
    { force, weight: (i + 1).to_double(), }
  })
}

///|
fn check_maximum(s : @forma.Envelope, expected : Double) -> Unit raise {
  assert_true((s.compliance / expected - 1.0).abs() < 1.0e-12)
  assert_true(s.upper >= s.compliance && s.upper >= expected)
  assert_true(s.upper / expected < 1.0 + 1.0e-12)
  assert_true(s.eigen_residual >= 0.0 && s.eigen_residual <= 1.0e-10)
  let mut norm2 = 0.0
  let mut pivot = 0.0
  for x in s.coefficients {
    norm2 += x * x
    if x.abs() > pivot.abs() {
      pivot = x
    }
  }
  assert_true(pivot > 0.0 && (norm2 - 1.0).abs() < 1.0e-14)
}

///|
test "one case retains signed-work cancellation and ignores design weight" {
  let loads : Array[@forma.Load] = [
    { force: [1.0e16, 1.0, -1.0e16, 0.0], weight: 1.0e20, },
  ]
  let r = @forma.envelope(loads, [[1.0, 1.0, 1.0, 0.0]]).unwrap()
  check_maximum(r, 1.0)
  assert_true(r.compliance == 1.0 && r.upper == 1.0)
  assert_true(r.eigen_residual == 0.0 && r.coefficients[0] == 1.0)
}

///|
test "non-orthogonal cases preserve an analytic maximizer across work scales" {
  // [5,-2;-2,2] has eigenvalues 6 and 1. Its leading vector is (2,-1).
  for k in [1.0e-290, 1.0e-160, 1.0, 1.0e160, 1.0e290] {
    let loads = basis(2)
    let u : Array[FixedArray[Double]] = [
      [5.0 * k, -2.0 * k],
      [-2.0 * k, 2.0 * k],
    ]
    let s = @forma.envelope(loads, u).unwrap()
    check_maximum(s, 6.0 * k)
    assert_true((s.coefficients[0] - 2.0 / 5.0.sqrt()).abs() < 1.0e-14)
    assert_true((s.coefficients[1] + 1.0 / 5.0.sqrt()).abs() < 1.0e-14)
    loads[0] = { force: loads[0].force, weight: 1.0e-15, }
    loads[1] = { force: loads[1].force, weight: 1.0e15, }
    let again = @forma.envelope(loads, u).unwrap()
    assert_true(s.compliance == again.compliance)
    for i in 0..<2 {
      assert_true(s.coefficients[i] == again.coefficients[i])
    }
  }
}

///|
test "parallel and cancelling force vectors remain valid singular work matrices" {
  for sign in [-1.0, 1.0] {
    let loads : Array[@forma.Load] = [
      { force: [0.0, 1.0], weight: 1.0, },
      { force: [0.0, sign], weight: 1.0, },
    ]
    let s = @forma.envelope(loads, [[0.0, 3.0], [0.0, 3.0 * sign]]).unwrap()
    check_maximum(s, 6.0)
    assert_true((s.coefficients[0] - 1.0 / 2.0.sqrt()).abs() < 1.0e-14)
    assert_true(s.coefficients[1] == sign * s.coefficients[0])
    let combined = s.coefficients[0] + sign * s.coefficients[1]
    assert_true((3.0 * combined * combined - s.compliance).abs() < 1.0e-13)
  }
  let repeated = @forma.envelope(basis(2), [[4.0, 0.0], [0.0, 4.0]]).unwrap()
  check_maximum(repeated, 4.0)
  assert_true(
    repeated.coefficients[0] == 1.0 && repeated.coefficients[1] == 0.0,
  )
}

///|
test "eight coupled cases recover an exact rank-one update eigenpair" {
  // D = diag(1,...,8), v = (-1,2,...,8). Put w=(10I-D)v and
  // G=D+wwᵀ/(vᵀw). Then Gv=10v and all other eigenvalues are at most 8
  // by interlacing. This exercises multiple complete Jacobi sweeps.
  let v : FixedArray[Double] = [-1.0, 2.0, -3.0, 4.0, -5.0, 6.0, -7.0, 8.0]
  let w = FixedArray::makei(8, fn(i) { (9 - i).to_double() * v[i] })
  let mut denom = 0.0
  for i in 0..<8 {
    denom += v[i] * w[i]
  }
  let u = Array::makei(8, fn(i) {
    FixedArray::makei(8, fn(j) {
      let diagonal = if i == j { (i + 1).to_double() } else { 0.0 }
      diagonal + w[i] * w[j] / denom
    })
  })
  let s = @forma.envelope(basis(8), u).unwrap()
  check_maximum(s, 10.0)
  let mut r2 = 0.0
  for i in 0..<8 {
    assert_true((s.coefficients[i] - v[i] / 204.0.sqrt()).abs() < 1.0e-13)
    let mut r = -s.compliance * s.coefficients[i]
    for j in 0..<8 {
      r += u[j][i] * s.coefficients[j]
    }
    r2 += r * r
  }
  assert_true((s.eigen_residual - r2.sqrt() / s.compliance).abs() < 1.0e-14)
}

///|
test "symmetrization accepts roundoff but detects nonreciprocal work" {
  let u : Array[FixedArray[Double]] = [
    [2.0, 1.0 + 1.0e-12],
    [1.0 - 1.0e-12, 2.0],
  ]
  check_maximum(@forma.envelope(basis(2), u).unwrap(), 3.0)
  u[0][1] += 1.0e-5
  assert_true(@forma.envelope(basis(2), u) is Err(_))
  // Reciprocity must be checked against the pair's own energy scale.
  assert_true(
    @forma.envelope(basis(2), [[1.0e-250, 1.0e-252], [0.0, 1.0e-250]]) is Err(_),
  )
}

///|
test "negative spectral directions are rejected even below the largest work scale" {
  assert_true(@forma.envelope(basis(2), [[1.0, 2.0], [2.0, 1.0]]) is Err(_))
  // Every 2x2 principal block is positive definite. The last three cases
  // together have an eigenvalue of -0.5 in a matrix of norm 1e180.
  let u : Array[FixedArray[Double]] = [
    [1.0e180, 0.0, 0.0, 0.0],
    [0.0, 1.0, -0.75, -0.75],
    [0.0, -0.75, 1.0, -0.75],
    [0.0, -0.75, -0.75, 1.0],
  ]
  assert_true(
    @forma.envelope(basis(4), u) is Err("negative load-work spectrum"),
  )
  // A large scale disparity on a positive matrix is legitimate.
  check_maximum(
    @forma.envelope(basis(2), [[1.0e-280, 0.25], [0.25, 1.0e280]]).unwrap(),
    1.0e280,
  )
}

///|
test "reject malformed load bases and nonfinite, zero or overflowing work" {
  assert_true(@forma.envelope([], []) is Err(_))
  assert_true(
    @forma.envelope(basis(9), Array::make(9, FixedArray::make(9, 1.0)))
    is Err(_),
  )
  assert_true(@forma.envelope(basis(2), [[1.0, 0.0]]) is Err(_))
  assert_true(@forma.envelope(basis(2), [[1.0, 0.0], [1.0]]) is Err(_))
  assert_true(@forma.envelope([{ force: [], weight: 1.0, }], [[]]) is Err(_))
  let loads = basis(2)
  loads[1] = { force: [1.0], weight: 1.0, }
  assert_true(@forma.envelope(loads, [[1.0, 0.0], [0.0, 1.0]]) is Err(_))
  for x in [0.0, -1.0, 0.0 / 0.0, 1.0 / 0.0] {
    assert_true(@forma.envelope(basis(1), [[x]]) is Err(_))
    assert_true(
      @forma.envelope([{ force: [x], weight: 1.0, }], [[1.0]]) is Err(_),
    )
    assert_true(
      @forma.envelope([{ force: [1.0], weight: x, }], [[1.0]]) is Err(_),
    )
  }
  let overflow : Array[@forma.Load] = [
    { force: [1.0e200, 0.0], weight: 1.0, },
    { force: [0.0, 1.0e200], weight: 1.0, },
  ]
  assert_true(
    @forma.envelope(overflow, [[1.0e-200, 1.0e200], [1.0e200, 1.0e-200]])
    is Err(_),
  )
}

///|
test "every supported basis size admits rank-one loads with alternating signs" {
  for n in 1..<9 {
    let cases : Array[@forma.Load] = []
    let u : Array[FixedArray[Double]] = []
    let mut work = 0.0
    for i in 0..<n {
      let x = (i + 1).to_double() * (if i % 2 == 0 { 1.0 } else { -1.0 })
      work += 7.0 * x * x
      cases.push({ force: [0.0, x], weight: 0.3, })
      u.push([0.0, 7.0 * x])
    }
    let s = @forma.envelope(cases, u).unwrap()
    check_maximum(s, work)
    let sign = if n % 2 == 0 { -1.0 } else { 1.0 }
    for i in 0..<n {
      let expected = sign * cases[i].force[1] / (work / 7.0).sqrt()
      assert_true((s.coefficients[i] - expected).abs() < 1.0e-13)
    }
  }
}
