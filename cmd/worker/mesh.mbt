///|
/// The comparison uses independent benchmark panels, never the active
/// editor's point loads. There is no partial result on failure.
#export_name("buildMesh")
pub fn build_mesh(kind : Int32) -> Int32 {
  state.space = None
  outline.data = ""
  if kind != 0 && kind != 1 {
    return reject("invalid panel")
  }
  match @forma.mesh_study(@forma.panel_example(pair=kind == 1)) {
    Err(e) => reject(e)
    Ok(report) => {
      state.error = ""
      outline.data = @json.to_json(report).stringify()
      outline.data.length()
    }
  }
}

///|
/// Re-solve from a binary cut. No editor displacements enter the check.
#export_name("remeshSolid")
pub fn remesh_solid(repair : Int32) -> Int32 {
  if repair != 0 && repair != 1 {
    return reject("invalid repair option")
  }
  state.space = None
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
  match @forma.remesh(p, solid, repair=repair == 1) {
    Err(e) => reject(e)
    Ok(r) => {
      state.error = ""
      outline.data = @json.to_json(r).stringify()
      outline.data.length()
    }
  }
}

///|
/// Export the equal-area rounded boundary SVG for a verified binary cut.
#export_name("remeshSvg")
pub fn remesh_svg() -> Int32 {
  state.space = None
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
  match @forma.remesh_svg(p, solid) {
    Err(e) => reject(e)
    Ok(svg) => {
      state.error = ""
      outline.data = svg
      svg.length()
    }
  }
}
