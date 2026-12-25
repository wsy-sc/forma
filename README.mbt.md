# Forma · 纯 MoonBit 二维结构拓扑优化

A dependency-free MoonBit library for two-dimensional plane-stress topology optimization. Design a structure under a material budget, check a binary layout, and explore combinations of up to eight loads. Native, Wasm-GC and JavaScript share the same implementation.

[在线工作台](https://wsy-sc.github.io/forma/) · [项目主页](https://github.com/wsy-sc/forma) · [离线工作台](https://github.com/wsy-sc/forma/blob/main/Forma.html) · [核心库示例](https://github.com/wsy-sc/forma/blob/main/CORE.md) · [独立复算](https://github.com/wsy-sc/forma/blob/main/docs/COMPASS.md)

![Two-load stress envelope and interactive load compass](https://raw.githubusercontent.com/wsy-sc/forma/main/docs/compass-peak.png)

## Install and run

Use MoonBit with moonc 1.0.0-rc1 or newer. Run `moon add wsy-sc/forma` in your own module. In a checkout of the [source repository](https://github.com/wsy-sc/forma), run `moon run examples/quickstart` for an end-to-end optimization, solid check and separate opening study. This example only needs the SDK.

## Fitted openings

Use `mesh_study(panel_example())` to compare a stepped panel with a separately meshed, area-matched spline opening. Each geometry stays fixed across three refinements. The maximum opening stress is sampled at boundary edge midpoints over continuous combinations of two uniform tractions. Corner stresses can remain mesh sensitive. See the [model, limits and independent checks](https://github.com/wsy-sc/forma/blob/main/docs/MESH.md).

## First solve

Import `"wsy-sc/forma"` in `moon.pkg`. The snippet uses a known valid input. Check each result before proceeding when the model comes from an editor.

~~~mbt nocheck
let p = @forma.preset(1, 60, 20, 0.4, 1.5).unwrap()
let session = @forma.start(p).unwrap()
for _ in 0..<300 {
  let frame = session.step().unwrap()
  if frame.converged {
    let checked = @forma.study(p, frame.density).unwrap()
    println(checked.recommended)
    break
  }
}
~~~

A frame contains the displacement, compliance, volume and equilibrium diagnostics for the same physical density. In a study, a negative recommendation means no sampled cut met both the material and mechanical checks.

## Working with a verified solid

- `solve_solid` reassembles a binary mesh with its void cells removed.
- `reinforce` ranks eligible additions and checks the chosen shape after each step.
- `refine` can bring an over-budget cut within its limit, then exchange cells at fixed volume.
- `load_space` reuses a factorization across input loads. Call `stress_map` for the cellwise envelope or `probe` to audit a specific combination.
- `remesh` rechecks any verified binary cut at half spacing with cellwise Galerkin gap localization, equal-area per-ring corner rounding and opt-in bounded junction repair. `remesh_svg` exports the verified rounded boundary SVG. See [the nested remesh study](https://github.com/wsy-sc/forma/blob/main/docs/REMESH.md).

The load coefficients have unit Euclidean norm. Each cell can attain its maximum at a different direction. Results describe the chosen discrete model. They do not establish structural safety, manufacturing feasibility or global optimality.

## 在浏览器中复验

从上方的离线工作台链接下载 `Forma.html`，本地打开后点「双工况示例」。收敛后进入「实体检验」和「载荷罗盘」，选择「最大柔顺度」或「全场峰值应力」。示例中两个方向分别约为 21° 和 37°。角度表示两种载荷的组合系数。可以导出应力包络报告，按[验证步骤](https://github.com/wsy-sc/forma/blob/main/tests/README.md)用独立的稀疏矩阵求解器重算。
