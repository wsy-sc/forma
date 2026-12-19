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
  if report.recommended < 0 {
    fail("no verified cut within budget")
    return
  }
  let cut = report.cuts[report.recommended]
  let solid = if action == "solid-svg" {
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
fn main {
  let args = @env.args()
  let action = if args.length() >= 3 { args[args.length() - 2] } else { "" }
  let batch = action == "study" ||
    action == "solid-svg" ||
    action == "reinforce" ||
    action == "reinforced-svg"
  let mode = if args.length() > 1 { args[args.length() - 1] } else { "--help" }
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
