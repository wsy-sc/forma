///|
/// One audited response to a unit vector in the original load basis.
/// energy is twice the elastic strain energy. Stress is evaluated at
/// cell centers using the combined displacement, before taking norms.
#derive(ToJson)
pub struct Probe {
  coefficients : FixedArray[Double]
  compliance : Double
  energy : Double
  stress : FixedArray[Double]
  displacement : FixedArray[Double]
  residual : Double
}

///|
/// A cellwise envelope over all unit load coefficients. At cell e,
/// directions[e*m..(e+1)*m] attains max_stress[e]. Different cells
/// generally have different maximizers. Zero rows have zero directions.
/// work is the symmetric m-by-m matrix in row-major order. tensors is
/// indexed first by load, then by triples (sigma_x, sigma_y, tau_xy).
#derive(ToJson)
pub struct StressMap {
  problem : Problem
  solid : FixedArray[Bool]
  base : CutSolution
  work : FixedArray[Double]
  tensors : Array[FixedArray[Double]]
  max_stress : FixedArray[Double]
  directions : FixedArray[Double]
  eigen_residual : Double
  critical_cell : Int32
  critical_peak : Double
  critical_residual : Double
  critical_compliance : Double
  critical_displacement : FixedArray[Double]
}

///|
/// Immutable basis, detached from both constructor inputs and exports.
struct LoadSpace {
  p : Problem
  solid : FixedArray[Bool]
  base : CutSolution
  tensors : Array[FixedArray[Double]]
}

///|
/// Prepare one verified binary geometry for many linear combinations.
/// All one to eight load vectors reuse the same stiffness factor.
pub fn load_space(
  p : Problem,
  solid : FixedArray[Bool],
) -> Result[LoadSpace, String] {
  let (model, factor) = match checked_binary(p, solid) {
    Err(e) => return Err(e)
    Ok(v) => v
  }
  let tensors = []
  match evaluate_loads(model, factor, solid, tensors~) {
    Err(e) => Err(e)
    Ok(base) => Ok({ p: model, solid: solid.copy(), base, tensors, })
  }
}

///|
/// Superpose the basis fields and reintegrate the internal forces on
/// the original binary mesh. No factorization or angle table is used.
/// A combination with no remaining free force has no relative residual.
pub fn LoadSpace::probe(
  self : LoadSpace,
  coefficients : FixedArray[Double],
) -> Result[Probe, String] {
  let p = self.p
  if coefficients.length() != p.loads.length() {
    return Err("one coefficient required for each load")
  }
  let mut norm2 = 0.0
  for v in coefficients {
    norm2 += v * v
  }
  if !norm2.is_finite() || (norm2 - 1.0).abs() > 1.0e-10 {
    return Err("expected a unit coefficient vector")
  }
  let force = FixedArray::make(p.fixed.length(), 0.0)
  let u = FixedArray::make(force.length(), 0.0)
  for j, a in coefficients {
    for i in 0..<force.length() {
      force[i] += a * p.loads[j].force[i]
      u[i] += a * self.base.displacements[j][i]
    }
  }
  let s = match @fem.audit_solid(p.nx, p.ny, self.solid, p.fixed, force, u) {
    Err(e) => return Err(e)
    Ok(sol) => sol
  }
  if check_equilibrium(s) is Err(e) {
    return Err(e)
  }
  Ok({
    coefficients: coefficients.copy(),
    compliance: s.compliance,
    energy: s.energy,
    residual: s.residual,
    stress: s.stress,
    displacement: s.displacement,
  })
}

///|
/// Normalize before forming products, avoiding squares in physical units.
/// Columns of T are ((sx+sy)/2, sqrt(3)*(sx-sy)/2, sqrt(3)*txy).
/// ||Ta||² is exactly the square of the plane-stress von Mises value.
/// For m>3 solve TTᵀ and lift back by Tᵀ. For smaller m solve TᵀT.
/// In either case check the right singular vector in the full load space.
fn stress_direction(
  tensors : Array[FixedArray[Double]],
  e : Int32,
  directions : FixedArray[Double],
) -> Result[(Double, Double), String] {
  let m = tensors.length()
  let mut scale = 0.0
  for field in tensors {
    for j in 0..<3 {
      scale = scale.max(field[3 * e + j].abs())
    }
  }
  if scale == 0.0 {
    return Ok((0.0, 0.0))
  }
  let t = FixedArray::make(3 * m, 0.0)
  for j, field in tensors {
    let x = field[3 * e] / scale
    let y = field[3 * e + 1] / scale
    t[3 * j] = 0.5 * (x + y)
    t[3 * j + 1] = 0.5 * 3.0.sqrt() * (x - y)
    t[3 * j + 2] = 3.0.sqrt() * (field[3 * e + 2] / scale)
  }
  let n = m.min(3)
  let gram = FixedArray::make(n * n, 0.0)
  for i in 0..<n {
    for j in 0..<(i + 1) {
      let mut value = 0.0
      if m > 3 {
        for k in 0..<m {
          value += t[3 * k + i] * t[3 * k + j]
        }
      } else {
        for k in 0..<3 {
          value += t[3 * i + k] * t[3 * j + k]
        }
      }
      gram[i * n + j] = value
      gram[j * n + i] = value
    }
  }
  let mode = match principal_work(gram, n, 1.0) {
    Err(e) => return Err(e)
    Ok(value) => value
  }
  let a = FixedArray::make(m, 0.0)
  let mut norm2 = 0.0
  let mut pivot = 0
  for j in 0..<m {
    if m > 3 {
      for k in 0..<3 {
        a[j] += t[3 * j + k] * mode.coefficients[k]
      }
    } else {
      a[j] = mode.coefficients[j]
    }
    norm2 += a[j] * a[j]
    if a[j].abs() > a[pivot].abs() {
      pivot = j
    }
  }
  let norm = if a[pivot] < 0.0 { -norm2.sqrt() } else { norm2.sqrt() }
  let v = FixedArray::make(3, 0.0)
  for j in 0..<m {
    a[j] /= norm
    directions[e * m + j] = a[j]
    for k in 0..<3 {
      v[k] += t[3 * j + k] * a[j]
    }
  }
  let mut lambda = 0.0
  for x in v {
    lambda += x * x
  }
  let mut error2 = 0.0
  for j in 0..<m {
    let mut delta = -lambda * a[j]
    for k in 0..<3 {
      delta += t[3 * j + k] * v[k]
    }
    error2 += delta * delta
  }
  let residual = error2.sqrt() / lambda
  let peak = scale * lambda.sqrt()
  if !peak.is_finite() ||
    peak <= 0.0 ||
    !residual.is_finite() ||
    residual > 1.0e-10 ||
    (lambda / mode.compliance - 1.0).abs() > 1.0e-10 {
    return Err("invalid stress eigenpair")
  }
  Ok((peak, residual))
}

///|
/// Compute the continuous envelope without a directional sampling grid.
/// The global peak must also be attained by an audited displacement.
pub fn LoadSpace::stress_map(self : LoadSpace) -> Result[StressMap, String] {
  let p = self.p
  let n = self.solid.length()
  let m = p.loads.length()
  let base = self.base
  let work = FixedArray::make(m * m, 0.0)
  for i in 0..<m {
    work[i * m + i] = mutual_work(p.loads[i].force, base.displacements[i])
    for j in 0..<i {
      let a = mutual_work(p.loads[i].force, base.displacements[j])
      let b = mutual_work(p.loads[j].force, base.displacements[i])
      let mean = if (a + b).is_finite() {
        (a + b) * 0.5
      } else {
        0.5 * a + 0.5 * b
      }
      work[i * m + j] = mean
      work[j * m + i] = mean
    }
  }
  let max_stress = FixedArray::make(n, 0.0)
  let directions = FixedArray::make(n * m, 0.0)
  let mut critical_cell = 0
  let mut eigen_residual = 0.0
  for e, on in self.solid {
    if !on {
      continue
    }
    let (value, error) = match stress_direction(self.tensors, e, directions) {
      Err(reason) => return Err(reason)
      Ok(v) => v
    }
    if value < base.stress[e] * (1.0 - 1.0e-10) {
      return Err("stress envelope below an independent load")
    }
    eigen_residual = eigen_residual.max(error)
    max_stress[e] = value
    if value > max_stress[critical_cell] {
      critical_cell = e
    }
  }
  let critical_peak = max_stress[critical_cell]
  if critical_peak <= 0.0 {
    return Err("no nonzero center stress on this mesh")
  }
  let a = FixedArray::makei(m, fn(i) { directions[critical_cell * m + i] })
  let actual = match self.probe(a) {
    Err(e) => return Err(e)
    Ok(checked) => checked
  }
  if (actual.stress[critical_cell] / critical_peak - 1.0).abs() > 1.0e-8 {
    return Err("stress envelope and recovered field disagree")
  }
  for e, v in actual.stress {
    if v - max_stress[e] > critical_peak * 1.0e-8 {
      return Err("combined field exceeds the stress envelope")
    }
  }
  Ok({
    problem: {
      ..p,
      fixed: p.fixed.copy(),
      mask: p.mask.copy(),
      loads: p.loads.map(fn(l) { { ..l, force: l.force.copy(), } }),
    },
    solid: self.solid.copy(),
    base: {
      ..base,
      stress: base.stress.copy(),
      cases: base.cases.copy(),
      envelope: {
        ..base.envelope,
        coefficients: base.envelope.coefficients.copy(),
      },
      displacements: base.displacements.map(fn(u) { u.copy() }),
      mixed_displacement: base.mixed_displacement.copy(),
    },
    tensors: self.tensors.map(fn(t) { t.copy() }),
    work,
    max_stress,
    directions,
    eigen_residual,
    critical_cell,
    critical_peak,
    critical_residual: actual.residual,
    critical_compliance: actual.compliance,
    critical_displacement: actual.displacement,
  })
}
