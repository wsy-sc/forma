///|
/// A short-lived worker fills the problem and physical field independently
/// of its source session. Reuse the bounded UTF-16 getter for reports.
#export_name("buildStudy")
pub fn build_study(iteration : Int32) -> Int32 {
  outline.data = ""
  guard state.problem is Some(p) else { return reject("missing study problem") }
  if p.nx != outline.nx || p.ny != outline.ny {
    return reject("study mesh mismatch")
  }
  match @forma.study(p, outline.values, source_iteration=iteration) {
    Err(e) => reject(e)
    Ok(r) => {
      outline.data = @json.to_json(r).stringify()
      outline.data.length()
    }
  }
}

///|
/// Analyze a caller-selected cut from the original density. All work and
/// candidate scores are recomputed from the supplied problem by MoonBit.
#export_name("buildReinforcement")
pub fn build_reinforcement(
  iteration : Int32,
  threshold : Double,
  limit : Int32,
) -> Int32 {
  outline.data = ""
  guard state.problem is Some(p) else {
    return reject("missing reinforcement problem")
  }
  if p.nx != outline.nx || p.ny != outline.ny {
    return reject("reinforcement mesh mismatch")
  }
  match
    @forma.reinforce(
      p,
      outline.values,
      threshold,
      source_iteration=iteration,
      limit~,
    ) {
    Err(e) => reject(e)
    Ok(r) => {
      state.error = ""
      outline.data = @json.to_json(r).stringify()
      outline.data.length()
    }
  }
}

///|
/// Supply exactly the boolean grid of the selected solve. Never re-threshold
/// rounded display values and never interpolate the numerical geometry.
#export_name("solidOutline")
pub fn solid_outline() -> Int32 {
  outline.data = ""
  for v in outline.values {
    if v != 0.0 && v != 1.0 {
      return reject("expected binary geometry")
    }
  }
  let solid = FixedArray::makei(outline.values.length(), fn(i) {
    outline.values[i] == 1.0
  })
  match @contour.solid_svg(outline.nx, outline.ny, solid) {
    Err(e) => reject(e)
    Ok(svg) => {
      outline.data = svg
      svg.length()
    }
  }
}

///|
/// Direct analysis of a user edit. This entry point has no access to the
/// gain field and accepts no displacement from the caller.
#export_name("solveSolid")
pub fn solve_solid() -> Int32 {
  outline.data = ""
  guard state.problem is Some(p) else { return reject("missing solid problem") }
  if p.nx != outline.nx || p.ny != outline.ny {
    return reject("solid mesh mismatch")
  }
  for v in outline.values {
    if v != 0.0 && v != 1.0 {
      return reject("expected binary geometry")
    }
  }
  let solid = FixedArray::makei(outline.values.length(), fn(i) {
    outline.values[i] == 1.0
  })
  match @forma.solve_solid(p, solid) {
    Err(e) => reject(e)
    Ok(v) => {
      state.error = ""
      outline.data = @json.to_json(v).stringify()
      outline.data.length()
    }
  }
}

///|
/// The UI passes the selected threshold, never a modified source objective.
#export_name("buildRefinement")
pub fn build_refinement(
  iteration : Int32,
  threshold : Double,
  limit : Int32,
) -> Int32 {
  outline.data = ""
  guard state.problem is Some(p) else {
    return reject("missing refinement problem")
  }
  if p.nx != outline.nx || p.ny != outline.ny {
    return reject("refinement mesh mismatch")
  }
  match
    @forma.refine(
      p,
      outline.values,
      threshold,
      source_iteration=iteration,
      limit~,
    ) {
    Err(e) => reject(e)
    Ok(path) => {
      state.error = ""
      outline.data = @json.to_json(path).stringify()
      outline.data.length()
    }
  }
}
