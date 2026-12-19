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
