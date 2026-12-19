///|
/// Each Worker has its own instance. The integer API keeps all object graphs
/// inside the MoonBit heap, independent of the host's GC implementation.
priv struct State {
  mut space : @forma.LoadSpace?
  mut problem : @forma.Problem?
  mut session : @forma.Session?
  mut frame : @forma.Frame?
  mut error : String
}

///|
let state : State = {
  space: None,
  problem: None,
  session: None,
  frame: None,
  error: "",
}

///|
fn reject(reason : String) -> Int32 {
  outline.data = ""
  state.error = reason
  state.session = None
  state.frame = None
  -1
}

///|
#export_name("init")
pub fn init_problem(
  nx : Int32,
  ny : Int32,
  budget : Double,
  radius : Double,
) -> Int32 {
  state.space = None
  outline.data = ""
  state.problem = None
  state.frame = None
  state.session = None
  state.error = ""
  if !@forma.valid_mesh(nx, ny) {
    return reject("invalid mesh")
  }
  state.problem = Some({
    nx,
    ny,
    budget,
    radius,
    mask: FixedArray::make(nx * ny, 0),
    fixed: FixedArray::make(2 * (nx + 1) * (ny + 1), false),
    loads: [],
  })
  0
}

///|
#export_name("mask")
pub fn set_mask(i : Int32, m : Int32) -> Int32 {
  state.space = None
  guard state.problem is Some(p) else { return reject("missing input") }
  if i < 0 || i >= p.mask.length() || m < 0 || m > 2 {
    return reject("invalid mask")
  }
  p.mask[i] = m
  0
}

///|
#export_name("fix")
pub fn fix(i : Int32) -> Int32 {
  state.space = None
  guard state.problem is Some(p) else { return reject("missing input") }
  if i < 0 || i >= p.fixed.length() {
    return reject("invalid support")
  }
  p.fixed[i] = true
  0
}

///|
#export_name("addCase")
pub fn add_case(weight : Double) -> Int32 {
  state.space = None
  guard state.problem is Some(p) else { return reject("missing input") }
  if p.loads.length() >= 8 {
    return reject("too many loads")
  }
  p.loads.push({ weight, force: FixedArray::make(p.fixed.length(), 0.0), })
  0
}

///|
#export_name("force")
pub fn force(i : Int32, value : Double) -> Int32 {
  state.space = None
  guard state.problem is Some(p) else { return reject("missing input") }
  guard p.loads.last() is Some(load) else { return reject("no load case") }
  if i < 0 || i >= load.force.length() {
    return reject("invalid force index")
  }
  load.force[i] = value
  0
}

///|
#export_name("prepare")
pub fn prepare(mode : Int32) -> Int32 {
  guard state.problem is Some(p) else { return reject("missing input") }
  match @forma.start(p, reference=mode == 1) {
    Err(e) => reject(e)
    Ok(session) => {
      state.problem = None
      state.session = Some(session)
      0
    }
  }
}

///|
#export_name("step")
pub fn step() -> Int32 {
  guard state.session is Some(s) else { return reject("missing session") }
  match s.step() {
    Err(e) => reject(e)
    Ok(frame) => {
      state.frame = Some(frame)
      if frame.converged {
        1
      } else {
        0
      }
    }
  }
}

///|
#export_name("errorUnit")
pub fn error_unit(i : Int32) -> Int32 {
  if i < 0 || i >= state.error.length() {
    -1
  } else {
    state.error[i].to_int()
  }
}

///|
#export_name("read")
pub fn read_value(field : Int32, i : Int32) -> Double {
  guard state.frame is Some(f) else { return -1.0 }
  if i < 0 {
    return -1.0
  }
  match field {
    0 =>
      match i {
        0 => f.iteration.to_double()
        1 => f.volume
        2 => f.compliance
        3 => f.energy
        4 => f.residual
        5 => f.change
        6 => f.capacity
        7 => f.minimum
        _ => -1.0
      }
    1 if i < f.density.length() => f.density[i]
    2 if i < f.stress.length() => f.stress[i]
    3 if i < f.work.length() => f.work[i]
    4 if i < f.displacement.length() => f.displacement[i]
    5 if i < f.reaction.length() => f.reaction[i]
    6 if i < f.gradient.length() => f.gradient[i]
    7 if i < f.design.length() => f.design[i]
    8 if i < f.case_compliance.length() => f.case_compliance[i]
    9 => {
      let n = f.displacement.length()
      if i / n >= f.other_displacements.length() {
        return -1.0
      }
      f.other_displacements[i / n][i % n]
    }
    _ => -1.0
  }
}
