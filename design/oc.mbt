///|
/// An OC proposal is a new design. Its objective requires a new solve.
pub struct Update {
  x : FixedArray[Double]
  change : Double
}

///|
fn update(previous : FixedArray[Double], next : FixedArray[Double]) -> Update {
  let mut change = 0.0
  for i in 0..<previous.length() {
    change = change.max((previous[i] - next[i]).abs())
  }
  { x: next, change, }
}

///|
/// Optimality criteria for minimum compliance. Input gradients are with respect
/// to the design variables (call adjoint once before this method).
///
/// Strict mode returns the feasible side of the multiplier bracket. Reference
/// mode uses the DTU benchmark's 0.2 move and last trial at a relative bracket
/// width of 1e-3. It may overshoot the budget and is for comparisons only.
/// Both modes sum the affine volume directly. No stale volume accumulator or
/// repeated filtration is needed during bisection.
pub fn Domain::propose(
  self : Domain,
  x : FixedArray[Double],
  gradient : FixedArray[Double],
  reference : Bool,
) -> Result[Update, String] {
  let n = self.mask.length()
  if x.length() != n || gradient.length() != n {
    return Err("OC requires one design and gradient value per cell")
  }
  let lower = FixedArray::make(n, 0.0)
  let upper = FixedArray::make(n, 0.0)
  let drive = FixedArray::make(n, 0.0)
  let trial = FixedArray::make(n, 0.0)
  // Strict OC is invariant under force rescaling. Normalize before dividing
  // by small positive volume derivatives to avoid overflow for large forces.
  // The comparison path must retain the original multiplier scale.
  let mut scale = 0.0
  if !reference {
    for i in 0..<n {
      if self.mask[i] == 0 && x[i] > 0.0 {
        scale = scale.max(-gradient[i])
      }
    }
  }
  if scale == 0.0 {
    scale = 1.0
  }
  let mut peak = 0.0
  for i in 0..<n {
    let xi = x[i]
    if !xi.is_finite() || xi < 0.0 || xi > 1.0 || !gradient[i].is_finite() {
      return Err("Invalid design or gradient at cell \{i}")
    }
    match self.mask[i] {
      1 => continue
      2 => {
        lower[i] = 1.0
        upper[i] = 1.0
        trial[i] = 1.0
      }
      _ => {
        lower[i] = (xi - 0.2).max(0.0)
        upper[i] = (xi + 0.2).min(1.0)
        if xi > 0.0 && gradient[i] < 0.0 {
          drive[i] = -gradient[i] / scale / self.dv[i]
        }
        if !drive[i].is_finite() {
          return Err("OC gradient scale overflow at cell \{i}")
        }
        peak = peak.max(drive[i])
        // Unconstrained optimum with no penalty for unused volume. A flat
        // branch keeps its current density instead of dividing zero by zero.
        trial[i] = if drive[i] > 0.0 {
          upper[i]
        } else if gradient[i] == 0.0 {
          xi
        } else {
          lower[i]
        }
      }
    }
  }
  let limit = self.allowance
  let tolerance = 1.0e-13 * n.to_double()
  let least = self.volume_cost(lower)
  if least > limit + tolerance {
    return Err("Budget cannot be reached within one move")
  }
  if least >= limit {
    return Ok(update(x, lower))
  }
  if (!reference || peak == 0.0) && self.volume_cost(trial) <= limit {
    return Ok(update(x, trial))
  }
  if peak == 0.0 {
    // Handle an over-budget warm start with no usable descent direction.
    return Ok(update(x, lower))
  }
  // At any positive price a zero-benefit cell contributes its lower bound.
  // Test the one-sided zero-price limit, so a slack budget terminates even
  // when only a subset of cells can use material in this move.
  for i in 0..<n {
    if drive[i] == 0.0 {
      trial[i] = lower[i]
    }
  }
  if self.volume_cost(trial) <= limit {
    return Ok(update(x, trial))
  }
  fn evaluate(price : Double) -> Double {
    for i in 0..<n {
      if drive[i] > 0.0 {
        let value = x[i] * (drive[i] / price).sqrt()
        trial[i] = value.max(lower[i]).min(upper[i])
      } else {
        trial[i] = lower[i]
      }
    }
    self.volume_cost(trial)
  }
  let mut lo = 0.0
  let mut hi = if reference { 1.0e9 } else { peak }
  // Multiplicative OC guarantees the peak price cannot increase any x.
  // Expand further if the caller supplied an infeasible warm start.
  while evaluate(hi) > limit {
    hi *= 2.0
    if !hi.is_finite() {
      return Err("OC multiplier could not be bracketed")
    }
  }
  let accuracy = if reference { 1.0e-3 } else { 1.0e-11 }
  for _ in 0..<128 {
    let price = lo + (hi - lo) * 0.5
    if price <= lo || price >= hi {
      break
    }
    if evaluate(price) > limit {
      lo = price
    } else {
      hi = price
    }
    if hi - lo <= accuracy * hi + accuracy * lo {
      break
    }
  }
  if !reference {
    let used = evaluate(hi)
    if used > limit + tolerance {
      return Err("OC failed its material budget check")
    }
  }
  Ok(update(x, trial))
}

///|
/// Variable part of the total physical volume. Constant contributions from
/// mandatory solids and their neighbors have already been charged to budget.
fn Domain::volume_cost(self : Domain, x : FixedArray[Double]) -> Double {
  let mut total = 0.0
  let mut lost = 0.0
  for i in 0..<x.length() {
    let v = self.dv[i] * x[i] - lost
    let next = total + v
    lost = next - total - v
    total = next
  }
  total
}
