///|
/// Export from a selected historical frame. No live analysis state is needed
/// or shared. The editor starts a separate short-lived Worker for this job.
priv struct Outline {
  mut nx : Int32
  mut ny : Int32
  mut values : FixedArray[Double]
  mut data : String
}

///|
let outline : Outline = { nx: 0, ny: 0, values: [], data: "", }

///|
#export_name("beginOutline")
pub fn begin_outline(nx : Int32, ny : Int32) -> Int32 {
  state.space = None
  outline.data = ""
  outline.values = []
  if !@forma.valid_mesh(nx, ny) {
    return -1
  }
  outline.nx = nx
  outline.ny = ny
  outline.values = FixedArray::make(nx * ny, -1.0)
  0
}

///|
#export_name("setDensity")
pub fn set_density(i : Int32, v : Double) -> Int32 {
  state.space = None
  outline.data = ""
  if i < 0 ||
    i >= outline.values.length() ||
    !v.is_finite() ||
    v < 0.0 ||
    v > 1.0 {
    return -1
  }
  outline.values[i] = v
  0
}

///|
#export_name("extractOutline")
pub fn extract_outline(threshold : Double) -> Int32 {
  outline.data = ""
  match @contour.svg(outline.nx, outline.ny, outline.values, threshold) {
    Err(_) => -1
    Ok(svg) => {
      outline.data = svg
      svg.length()
    }
  }
}

///|
#export_name("outlineUnit")
pub fn outline_unit(i : Int32) -> Int32 {
  if i < 0 || i >= outline.data.length() {
    -1
  } else {
    outline.data[i].to_int()
  }
}
