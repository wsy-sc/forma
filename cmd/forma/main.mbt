///|
fn fail(message : String) -> Unit {
  println(@json.to_json({ "error": message }).stringify())
  @env.exit(2)
}

///|
/// Batch reports start from the converged physical density. The SVG follows
/// exactly the same audited recommendation and sequence of additions as JSON.
fn print_batch(
  action : String,
  p : @topopt.Problem,
  frame : @topopt.Frame,
) -> Unit {
  let report = match
    @topopt.study(p, frame.density, source_iteration=frame.iteration) {
    Err(e) => {
      fail(e)
      return
    }
    Ok(r) => r
  }
  if action == "study" {
    println(@json.to_json(report).stringify())
    return
  }
  let refining = action == "refine" || action == "refined-svg"
  let mut seed = report.recommended
  if refining && seed < 0 {
    // The least over-budget stable cut is only a starting point.
    for i, c in report.cuts {
      if c.result is Some(_) && (seed < 0 || c.cells < report.cuts[seed].cells) {
        seed = i
      }
    }
  }
  if seed < 0 {
    fail("no verified cut within budget")
    return
  }
  let cut = report.cuts[seed]
  if action == "remesh" {
    match @topopt.remesh(p, cut.solid) {
      Err(e) => fail(e)
      Ok(r) => println(@json.to_json(r).stringify())
    }
    return
  }
  if action == "remesh-svg" {
    match @topopt.remesh_svg(p, cut.solid) {
      Err(e) => fail(e)
      Ok(svg) => println(svg)
    }
    return
  }
  if action == "stress-map" {
    let space = match @topopt.load_space(p, cut.solid) {
      Err(e) => {
        fail(e)
        return
      }
      Ok(v) => v
    }
    match space.stress_map() {
      Err(e) => fail(e)
      Ok(map) => println(@json.to_json(map).stringify())
    }
    return
  }
  let solid = if refining {
    let path = match
      @topopt.refine(
        p,
        frame.density,
        cut.threshold,
        source_iteration=frame.iteration,
      ) {
      Err(e) => {
        fail(e)
        return
      }
      Ok(v) => v
    }
    if action == "refine" {
      println(@json.to_json(path).stringify())
      return
    }
    let mask = path.initial.copy()
    for cell in path.removed {
      mask[cell] = false
    }
    for step in path.swaps {
      mask[step.out_cell] = false
      mask[step.in_cell] = true
    }
    mask
  } else if action == "solid-svg" {
    cut.solid
  } else {
    let reinforcement = match
      @topopt.reinforce(
        p,
        frame.density,
        cut.threshold,
        source_iteration=frame.iteration,
      ) {
      Err(e) => {
        fail(e)
        return
      }
      Ok(r) => r
    }
    if action == "reinforce" {
      println(@json.to_json(reinforcement).stringify())
      return
    }
    let mask = reinforcement.initial.copy()
    for step in reinforcement.steps {
      mask[step.cell] = true
    }
    mask
  }
  match @contour.solid_svg(p.nx, p.ny, solid) {
    Err(e) => fail(e)
    Ok(svg) => println(svg)
  }
}

///|
#derive(FromJson)
priv struct CutInput {
  problem : @topopt.Problem
  solid : FixedArray[Bool]
}

///|
fn main {
  let args = @env.args()
  let action = if args.length() >= 3 { args[args.length() - 2] } else { "" }
  let batch = action == "study" ||
    action == "remesh" ||
    action == "remesh-svg" ||
    action == "stress-map" ||
    action == "solid-svg" ||
    action == "reinforce" ||
    action == "reinforced-svg" ||
    action == "refine" ||
    action == "refined-svg"
  let mode = if args.length() > 1 { args[args.length() - 1] } else { "--help" }
  if action == "remesh-solid" ||
    action == "remesh-repair" ||
    action == "remesh-solid-svg" {
    let cut : CutInput = @json.from_json(
      @json.parse(mode, reject_duplicate_keys=true),
    ) catch {
      _ => {
        fail("expected problem and solid")
        return
      }
    }
    if action == "remesh-solid-svg" {
      match @topopt.remesh_svg(cut.problem, cut.solid) {
        Err(e) => fail(e)
        Ok(svg) => println(svg)
      }
      return
    }
    match
      @topopt.remesh(cut.problem, cut.solid, repair=action == "remesh-repair") {
      Err(e) => fail(e)
      Ok(r) => println(@json.to_json(r).stringify())
    }
    return
  }
  if action == "mesh" {
    let plate : @topopt.PanelInput = match mode {
      "single" => @topopt.panel_example()
      "pair" => @topopt.panel_example(pair=true)
      s =>
        @json.from_json(@json.parse(s, reject_duplicate_keys=true)) catch {
          _ => {
            fail("expected single, pair or PanelInput JSON")
            return
          }
        }
    }
    match @topopt.mesh_study(plate) {
      Err(e) => fail(e)
      Ok(v) => println(@json.to_json(v).stringify())
    }
    return
  }
  let reference = mode == "reference30" || mode == "reference60"
  if batch && reference {
    fail("studies require a strict preset or problem")
    return
  }
  let input = match mode {
    "reference30" => @topopt.preset(0, 30, 10, 0.4, 1.5)
    "reference60" | "mbb" => @topopt.preset(0, 60, 20, 0.4, 1.5)
    "cantilever" => @topopt.preset(1, 60, 20, 0.4, 1.5)
    "bridge" => @topopt.preset(2, 60, 20, 0.4, 1.5)
    "--help" | "-h" => {
      println(
        "forma [reference30|reference60|mbb|cantilever|bridge|<Problem JSON>]  -> frame JSONL",
      )
      println(
        "forma refine <strict preset|Problem JSON> -> budget repair and exchange report",
      )
      println(
        "forma refined-svg <strict preset|Problem JSON> -> budget-feasible refined geometry",
      )
      println(
        "forma stress-map <strict preset|Problem JSON> -> continuous stress envelope JSON",
      )
      println(
        "forma mesh <single|pair|PanelInput JSON> -> fitted mesh comparison JSON",
      )
      println(
        "forma remesh <strict preset|Problem JSON> -> compare the recommended solid at half spacing",
      )
      println(
        "forma remesh-solid <JSON with problem and solid> -> recheck a supplied cut",
      )
      println(
        "forma remesh-repair <JSON with problem and solid> -> allow equal-area pinch repair",
      )
      println(
        "forma remesh-svg <strict preset|Problem JSON> -> rounded boundary SVG of the recommended solid",
      )
      println(
        "forma remesh-solid-svg <JSON with problem and solid> -> rounded boundary SVG of a supplied cut",
      )
      println("forma study <strict preset|Problem JSON> -> binary audit JSON")
      println(
        "forma solid-svg <strict preset|Problem JSON> -> recommended cell geometry",
      )
      println(
        "forma reinforce <strict preset|Problem JSON> -> reinforcement report JSON",
      )
      println(
        "forma reinforced-svg <strict preset|Problem JSON> -> reinforced cell geometry",
      )
      return
    }
    s => {
      let p : @topopt.Problem = @json.from_json(
        @json.parse(s, reject_duplicate_keys=true),
      ) catch {
        _ => {
          fail("expected a preset name or Problem JSON")
          return
        }
      }
      Ok(p)
    }
  }
  let p = match input {
    Ok(v) => v
    Err(e) => {
      fail(e)
      return
    }
  }
  let session = match @topopt.start(p, reference~) {
    Ok(s) => s
    Err(e) => {
      fail(e)
      return
    }
  }
  for i = 0; i < 300; i = i + 1 {
    match session.step() {
      Err(e) => {
        fail(e)
        return
      }
      Ok(frame) => {
        if batch {
          if !frame.converged {
            continue
          }
          print_batch(action, p, frame)
          return
        }
        println(@json.to_json(frame).stringify())
        if frame.converged {
          return
        }
      }
    }
  }
  fail("iteration limit reached")
}
