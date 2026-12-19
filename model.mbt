///|
/// One independent load case. Forces are interleaved [x0, y0, x1, y1, ...].
#derive(ToJson, FromJson)
pub(all) struct Load {
  force : FixedArray[Double]
  weight : Double
}

///|
/// A row-major rectangular mesh with y measured downwards. The volume
/// fraction is relative to the full domain, including non-design cells.
#derive(ToJson, FromJson)
pub(all) struct Problem {
  nx : Int32
  ny : Int32
  budget : Double
  radius : Double
  mask : FixedArray[Int32]
  fixed : FixedArray[Bool]
  loads : Array[Load]
}

///|
/// These bounds also limit the memory consumed by the band factorization.
pub fn valid_mesh(nx : Int32, ny : Int32) -> Bool {
  nx >= 2 &&
  ny >= 2 &&
  nx <= 240 &&
  ny <= 120 &&
  nx * ny <= 12000 &&
  (nx <= 72 || ny <= 72)
}

///|
/// kind 0 half MBB, 1 cantilever, 2 pin and roller.
/// The returned arrays are editable until passed to start().
pub fn preset(
  kind : Int32,
  nx : Int32,
  ny : Int32,
  budget : Double,
  radius : Double,
) -> Result[Problem, String] {
  if !valid_mesh(nx, ny) {
    return Err("invalid mesh")
  }
  let ndof = 2 * (nx + 1) * (ny + 1)
  let fixed = FixedArray::make(ndof, false)
  let force = FixedArray::make(ndof, 0.0)
  match kind {
    0 => {
      for y = 0; y <= ny; y = y + 1 {
        fixed[2 * y * (nx + 1)] = true
      }
      fixed[ndof - 1] = true
      force[1] = 1.0
    }
    1 => {
      for y = 0; y <= ny; y = y + 1 {
        let a = 2 * y * (nx + 1)
        fixed[a] = true
        fixed[a + 1] = true
      }
      force[2 * (ny / 2 * (nx + 1) + nx) + 1] = 1.0
    }
    2 => {
      let a = 2 * ny * (nx + 1)
      fixed[a] = true
      fixed[a + 1] = true
      fixed[ndof - 1] = true
      force[2 * (nx / 2) + 1] = 1.0
    }
    _ => return Err("unknown support layout")
  }
  Ok({
    nx,
    ny,
    budget,
    radius,
    mask: FixedArray::make(nx * ny, 0),
    fixed,
    loads: [{ force, weight: 1.0, }],
  })
}

///|
/// Check each loaded component for independent supports against both
/// translations and rotation. Regularization must not connect islands:
/// a cell with rho^3 <= E_min is ignored by this diagnostic. This does
/// not establish stability against internal mechanisms or buckling.
fn connected(model : Problem, density~ : FixedArray[Double] = []) -> Bool {
  let w = model.nx + 1
  let n = w * (model.ny + 1)
  let seen = FixedArray::make(n, false)
  let todo : Array[Int32] = []
  for load in model.loads {
    for i in 0..<n {
      if seen[i] || (load.force[2 * i] == 0.0 && load.force[2 * i + 1] == 0.0) {
        continue
      }
      let mut anchor_x = -1
      let mut anchor_y = -1
      let mut rotation = false
      let mut cursor = todo.length()
      todo.push(i)
      seen[i] = true
      while cursor < todo.length() {
        let v = todo[cursor]
        cursor += 1
        let vx = v % w
        let vy = v / w
        if model.fixed[2 * v] {
          if anchor_y >= 0 && anchor_y != vy {
            rotation = true
          }
          anchor_y = vy
        }
        if model.fixed[2 * v + 1] {
          if anchor_x >= 0 && anchor_x != vx {
            rotation = true
          }
          anchor_x = vx
        }
        for y = vy - 1; y <= vy; y = y + 1 {
          for x = vx - 1; x <= vx; x = x + 1 {
            if x < 0 || y < 0 || x >= model.nx || y >= model.ny {
              continue
            }
            let cell = y * model.nx + x
            if model.mask[cell] == 1 ||
              (density.length() > 0 && density[cell] <= 1.0e-3) {
              continue
            }
            for dy in 0..<2 {
              for dx in 0..<2 {
                let j = (y + dy) * w + x + dx
                if !seen[j] {
                  seen[j] = true
                  todo.push(j)
                }
              }
            }
          }
        }
      }
      if anchor_x < 0 || anchor_y < 0 || !rotation {
        return false
      }
    }
  }
  true
}
