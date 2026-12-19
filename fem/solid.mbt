///|
priv struct SolidParts {
  modulus : FixedArray[Double]
  owner : FixedArray[Int32]
  count : Int32
  contacts : Array[Int32]
}

///|
/// Label solid cells by shared edges. A node with no incident solid cell
/// has owner -1. A node shared by distinct components has owner -2.
/// Callers must validate the cell dimensions before labeling.
fn label_solids(nx : Int32, ny : Int32, solid : FixedArray[Bool]) -> SolidParts {
  let modulus = FixedArray::make(solid.length(), 0.0)
  let owner = FixedArray::make((nx + 1) * (ny + 1), -1)
  let queue = FixedArray::make(solid.length(), 0)
  let corners : FixedArray[Int32] = [0, 1, nx + 1, nx + 2]
  let mut count = 0
  let mut tail = 0
  // Mark each occupied cell when enqueued, so the queue is bounded by nx*ny.
  fn enqueue(cell : Int32) -> Unit {
    if solid[cell] && modulus[cell] == 0.0 {
      modulus[cell] = 1.0
      queue[tail] = cell
      tail += 1
    }
  }
  for seed = 0; seed < solid.length(); seed = seed + 1 {
    if !solid[seed] || modulus[seed] != 0.0 {
      continue
    }
    tail = 0
    enqueue(seed)
    for head = 0; head < tail; head = head + 1 {
      let cell = queue[head]
      let y = cell / nx
      let x = cell % nx
      for offset in corners {
        let node = cell + y + offset
        if owner[node] == -1 {
          owner[node] = count
        } else if owner[node] != count {
          owner[node] = -2
        }
      }
      if x > 0 {
        enqueue(cell - 1)
      }
      if x + 1 < nx {
        enqueue(cell + 1)
      }
      if y > 0 {
        enqueue(cell - nx)
      }
      if y + 1 < ny {
        enqueue(cell + nx)
      }
    }
    count += 1
  }
  // Scan the node array once to obtain a unique, row-major list
  // independently of the component discovery order.
  let contacts : Array[Int32] = []
  for node, id in owner {
    if id == -2 {
      contacts.push(node)
    }
  }
  { modulus, owner, count, contacts, }
}

///|
/// Row-major node indices y*(nx+1)+x where different edge-connected
/// components meet at a corner. A valid empty geometry has no contacts.
pub fn point_contacts(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
) -> Result[Array[Int32], String] {
  if validate_cells(nx, ny, solid.length()) is Some(reason) {
    return Err(reason)
  }
  Ok(label_solids(nx, ny, solid).contacts)
}

///|
fn solid_mesh(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  fixed : FixedArray[Bool],
) -> Result[Mesh, String] {
  if validate_shape(nx, ny, solid.length(), fixed) is Some(reason) {
    return Err(reason)
  }
  let { modulus, owner, count, contacts, } = label_solids(nx, ny, solid)
  if contacts.length() != 0 {
    return Err("point contact between distinct solid components")
  }
  if count == 0 {
    return Err("empty solid geometry")
  }
  let effective = fixed.copy()
  if validate_supports(nx, effective, Some(owner), count) is Some(reason) {
    return Err(reason)
  }
  // Keep full-sized I/O vectors but omit both equations at unused nodes.
  // Only real support constraints participated in the preceding rank test.
  for i, id in owner {
    if id < 0 {
      effective[2 * i] = true
      effective[2 * i + 1] = true
    }
  }
  Ok({ nx, modulus, fixed: effective, owner: Some(owner), })
}

///|
/// Factor a binary unit-modulus geometry. Unused nodes are eliminated and
/// absent cells exert no force. Every edge-connected solid component must
/// have sufficient independent constraints, including unloaded components.
pub fn factor_solid(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  fixed : FixedArray[Bool],
) -> Result[Factor, String] {
  match solid_mesh(nx, ny, solid, fixed) {
    Err(reason) => Err(reason)
    Ok(mesh) => factor_mesh(mesh, ny)
  }
}

///|
/// Check a full-grid candidate against an exact binary mesh by integrating
/// the displacement independently of the assembled stiffness factor. Unused
/// nodes require zero displacement and zero load, even at prescribed nodes.
pub fn audit_solid(
  nx : Int32,
  ny : Int32,
  solid : FixedArray[Bool],
  fixed : FixedArray[Bool],
  force : FixedArray[Double],
  u : FixedArray[Double],
) -> Result[Solution, String] {
  match solid_mesh(nx, ny, solid, fixed) {
    Err(reason) => Err(reason)
    Ok(mesh) => audit_mesh(mesh, force, u)
  }
}
