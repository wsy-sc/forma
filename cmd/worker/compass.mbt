///|
/// Retain only the detached basis for subsequent probes in this worker.
#export_name("buildStressMap")
pub fn build_stress_map() -> Int32 {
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
  let space = match @forma.load_space(p, solid) {
    Err(e) => return reject(e)
    Ok(v) => v
  }
  match space.stress_map() {
    Err(e) => reject(e)
    Ok(report) => {
      outline.data = @json.to_json(report).stringify()
      state.space = Some(space)
      state.error = ""
      outline.data.length()
    }
  }
}

///|
/// A cancelled force or invalid angle must not leave the last field
/// readable. A different direction can still use the same valid basis.
#export_name("probeLoads")
pub fn probe_loads(a : Double, b : Double) -> Int32 {
  outline.data = ""
  guard state.space is Some(space) else { return reject("no load basis") }
  match space.probe([a, b]) {
    Err(e) => reject(e)
    Ok(response) => {
      state.error = ""
      outline.data = @json.to_json(response).stringify()
      outline.data.length()
    }
  }
}
