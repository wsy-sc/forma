///|
/// Most compliant superposition of the supplied load vectors under
/// sum(a_i²) = 1. The sign is fixed by the first largest-magnitude entry.
/// The residual is ||G a - compliance * a||₂ / compliance. The Gershgorin
/// upper estimate includes a small floating-point rounding allowance.
#derive(ToJson)
pub struct Envelope {
  compliance : Double
  coefficients : FixedArray[Double]
  eigen_residual : Double
  upper : Double
}

///|
/// Neumaier summation retains small mutual work when signed traction
/// contributions nearly cancel. Rejected overflow cannot enter Jacobi.
fn mutual_work(f : FixedArray[Double], u : FixedArray[Double]) -> Double {
  let mut sum = 0.0
  let mut lost = 0.0
  for i, force in f {
    let v = force * u[i]
    let next = sum + v
    if sum.abs() >= v.abs() {
      lost += sum - next + v
    } else {
      lost += v - next + sum
    }
    sum = next
  }
  sum + lost
}

///|
/// Cyclic symmetric Jacobi, in place on a scaled matrix of order at most 8.
/// Each rotation annihilates one entry. The sign choice in the denominator
/// avoids subtracting nearly equal numbers and ensures |tan(theta)| <= 1.
/// The returned columns are the accumulated orthogonal transformation.
fn jacobi(
  a : FixedArray[Double],
  n : Int32,
) -> Result[FixedArray[Double], String] {
  let vectors = FixedArray::make(n * n, 0.0)
  for i in 0..<n {
    vectors[i * n + i] = 1.0
  }
  for _ in 0..<64 {
    let mut converged = true
    for p in 0..<n {
      for q = p + 1; q < n; q = q + 1 {
        let off = a[p * n + q]
        if off.abs() <= 2.0e-16 {
          continue
        }
        converged = false
        let delta = (a[q * n + q] - a[p * n + p]) * 0.5
        let r = (delta * delta + off * off).sqrt()
        let t = off / (if delta < 0.0 { delta - r } else { delta + r })
        let c = 1.0 / (1.0 + t * t).sqrt()
        let s = t * c
        a[p * n + p] -= t * off
        a[q * n + q] += t * off
        a[p * n + q] = 0.0
        a[q * n + p] = 0.0
        for k in 0..<n {
          let kp = k * n + p
          let kq = k * n + q
          if k != p && k != q {
            let x = a[kp]
            let y = a[kq]
            a[kp] = c * x - s * y
            a[kq] = s * x + c * y
            a[p * n + k] = a[kp]
            a[q * n + k] = a[kq]
          }
          let x = vectors[kp]
          let y = vectors[kq]
          vectors[kp] = c * x - s * y
          vectors[kq] = s * x + c * y
        }
      }
    }
    if converged {
      for i in 0..<n {
        if a[i * n + i] < -1.0e-10 {
          return Err("negative load-work spectrum")
        }
      }
      return Ok(vectors)
    }
  }
  Err("load-work eigensolver did not converge")
}

///|
/// G has already been divided by its largest diagonal entry. Keep it
/// intact to check the eigenpair independently of rotated diagonal values.
fn principal_work(
  g : FixedArray[Double],
  n : Int32,
  scale : Double,
) -> Result[Envelope, String] {
  let d = g.copy()
  let vectors = match jacobi(d, n) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let mut best = 0
  let mut bound = 0.0
  for i in 0..<n {
    if d[i * n + i] > d[best * n + best] {
      best = i
    }
    let mut endpoint = d[i * n + i]
    for j in 0..<n {
      if i != j {
        endpoint += d[i * n + j].abs()
      }
    }
    bound = bound.max(endpoint)
  }
  let a = FixedArray::makei(n, fn(i) { vectors[i * n + best] })
  let mut norm2 = 0.0
  for x in a {
    norm2 += x * x
  }
  let norm = norm2.sqrt()
  let mut pivot = 0
  for i in 0..<n {
    a[i] /= norm
    if a[i].abs() > a[pivot].abs() {
      pivot = i
    }
  }
  if a[pivot] < 0.0 {
    for i in 0..<n {
      if a[i] != 0.0 {
        a[i] = -a[i]
      }
    }
  }
  let ga = FixedArray::make(n, 0.0)
  let mut rayleigh = 0.0
  for i in 0..<n {
    for j in 0..<n {
      ga[i] += g[i * n + j] * a[j]
    }
    rayleigh += a[i] * ga[i]
  }
  let compliance = rayleigh * scale
  if !compliance.is_finite() || compliance <= 0.0 {
    return Err("invalid maximum compliance")
  }
  // Use the returned value after rescaling, including any loss of precision
  // on subnormal inputs. The upper estimate assumes ordinary rounding.
  let lambda = compliance / scale
  let mut error2 = 0.0
  for i in 0..<n {
    let r = ga[i] - lambda * a[i]
    error2 += r * r
  }
  let eigen_residual = error2.sqrt() / lambda
  if !eigen_residual.is_finite() || eigen_residual > 1.0e-10 {
    return Err("relative load-work eigen residual exceeds 1e-10")
  }
  let upper = bound.max(lambda) * (1.0 + 3.0e-14) * scale
  if !upper.is_finite() {
    return Err("non-finite load-work upper estimate")
  }
  Ok({ compliance, coefficients: a, eigen_residual, upper, })
}

///|
/// Find the worst linear combination of one to eight independent cases
/// on the same geometry. The unit constraint is in coefficient space.
/// Positive case weights are validated but do not scale the basis vectors.
/// Each displacement must already have passed its equilibrium check.
pub fn envelope(
  loads : Array[Load],
  displacements : Array[FixedArray[Double]],
) -> Result[Envelope, String] {
  let n = loads.length()
  if n < 1 || n > 8 || displacements.length() != n {
    return Err("expected one to eight matching loads and displacements")
  }
  let size = loads[0].force.length()
  let g = FixedArray::make(n * n, 0.0)
  let mut scale = 0.0
  for i, load in loads {
    let u = displacements[i]
    if size == 0 || load.force.length() != size || u.length() != size {
      return Err("inconsistent load or displacement dimensions")
    }
    if !load.weight.is_finite() || load.weight <= 0.0 {
      return Err("invalid load weight")
    }
    let work = mutual_work(load.force, u)
    if !work.is_finite() || work <= 0.0 {
      return Err("nonpositive or non-finite case compliance")
    }
    g[i * n + i] = work
    scale = scale.max(work)
  }
  if n == 1 {
    return Ok({
      compliance: scale,
      coefficients: [1.0],
      eigen_residual: 0.0,
      upper: scale,
    })
  }
  // Check reciprocity in each pair's own energy units, including cases
  // whose work is many orders of magnitude smaller than the largest.
  let corr = FixedArray::make(n * n, 0.0)
  for i in 0..<n {
    corr[i * n + i] = 1.0
    for j in 0..<i {
      let x = mutual_work(loads[i].force, displacements[j])
      let y = mutual_work(loads[j].force, displacements[i])
      let hi = g[i * n + i].max(g[j * n + j]).sqrt()
      let lo = g[i * n + i].min(g[j * n + j]).sqrt()
      let r = x / hi / lo
      let s = y / hi / lo
      if !r.is_finite() || !s.is_finite() {
        return Err("non-finite mutual work")
      }
      if (r - s).abs() > 1.0e-10 {
        return Err("mutual work violates reciprocity")
      }
      let entry = 0.5 * r + 0.5 * s
      if entry.abs() > 1.0 + 1.0e-10 {
        return Err("negative load-work spectrum")
      }
      corr[i * n + j] = entry
      corr[j * n + i] = entry
      // A symmetric midpoint even at the extremes of the exponent range.
      let sum = x + y
      let mean = if sum.is_finite() { 0.5 * sum } else { 0.5 * x + 0.5 * y }
      g[i * n + j] = mean
      g[j * n + i] = mean
    }
  }
  // A positive diagonal congruence preserves inertia. A separate spectral
  // check here catches indefinite small blocks that global scaling can hide.
  if jacobi(corr, n) is Err(reason) {
    return Err(reason)
  }
  for i in 0..<(n * n) {
    g[i] /= scale
  }
  principal_work(g, n, scale)
}
