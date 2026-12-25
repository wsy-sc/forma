# Forma · Architecture record 001

2026-12-19 · Accepted before implementation

The browser and the headless CLI use the **same** deterministic MoonBit engine. No remote compute or database is necessary. Model data stays local. The public engine never imports the UI or benchmark readers.

    web / editor & canvas  →  worker (generation, cancellation)  →  cmd/worker · Wasm-GC
                                                                         ↓
    terminal / JSONL     →  cmd/forma · Native  ───────────────────→  wsy-sc/forma
                                                                  ↙             ↘
                                                    design · filter & OC      fem · Q4 & LDLᵀ
                                                                  ↓             ↓
                                                                MoonBit standard library

1. Rectangular unit Q4 mesh. Screen coordinates, x right, y down. Row-major cells i = y * nx + x. Node n = y * (nx + 1) + x. Interleaved displacement components (x, y), positive down. Force and support arrays are per degree of freedom. Elastic modulus 1, minimum 1e-9, Poisson ratio 0.3, thickness 1. SIMP exponent 3.
2. Mask array values 0 designable, 1 permanent void, 2 permanent solid. Budget is the physical material fraction of the entire rectangle. Clamp both before and after filtering. Back-propagate through both masks and the transpose of the row-normalized filter. Explicitly handle a budget smaller than the unavoidable solid fraction or above the attainable volume.
3. Reorder equations along the shorter mesh dimension and use an SPD band solver. One factorization per state can serve multiple independent load cases. Explicit free-DOF residual, reaction forces, work and energy are recomputed outside the factorization. An unverified state may not drive an update.
4. One published frame is one equilibrium solve on one density field. Proposal, acceptance and display are separate. No pending density is exported under a stale objective. Cancelling an editor revision invalidates its worker and messages, never a UI-only pause flag.
5. Worker boundary uses scalar exports and indexed getters. Typed arrays are transferred to the UI only for checked frames. Wasm-GC is the primary target. A JS build of the same MoonBit code is a portable fallback. Browser JS handles edits, presentation and transport only. Native output can be checked independently.
6. Tests isolate element laws, material derivatives, state transitions, then compare fixed reference trajectories, a second assembly, both backends and browser interactions. Python handles offline packaging, optional local transport and numerical checks. No solver calls Python.

## 可执行约定

### 一帧的生命周期

1. `start` 校验并复制载荷、支撑和掩膜。每个受力连通分量都要约束两个平移和一个转动。初始密度按掩膜后的材料容量分配。
2. `step` 从当前设计变量 `x` 得到物理密度 `ρ`。先锁定输入，再滤波，最后锁定输出。固定实体及其影响邻域都计入预算。半径以单元边长计。密度不高于 10⁻³ 时，ρ³ 不高于最小刚度的量级，承载路径检查会忽略此单元。
3. 组装约束消元后的刚度矩阵，按短边重排自由度，直接分解一次。对每个独立工况回代求位移。应力是根据插值后的模量与单元中心应变计算的 von Mises 值。每个单元取各工况中的最大值。
4. 通过独立单元内力恢复计算自由度上的 `‖Ku−f‖₂ / ‖f‖₂`。每个工况相对残差上限为 10⁻⁸，正外功 `fᵀu` 与 `uᵀKu` 的相对差上限为 10⁻⁷。`energy` 字段指 `uᵀKu`，即两倍的弹性应变能。
5. 计算加权柔顺度 `C = Σ wⱼ fⱼᵀuⱼ`。对每个物理单元，梯度为 `−3(1−10⁻⁹)ρ² Σ wⱼ uₑⱼᵀK₀uₑⱼ`。通过带掩膜的滤波转置反传到设计变量。以 OC 提议下一步，单次移动上限 0.2。
6. 只有全部检查通过后才推进状态。帧内的密度、位移、应力和目标均对应更新前的同一个 `x`。`change` 等于下一次提议与当前设计的最大绝对差。出错不提交，收敛后不可继续推进。连通性检查是必要条件，无法排除所有柔弱机构。

### 运行时边界

- `web/app.js` 独立维护编辑历史、当前工况、回放位置和渲染任务。指针坐标与箭头绘制共用几何定义。粗化网格时保留所有被覆盖的锁定格。若新区同时有空洞与实体，拒绝切换。调节后旧 Worker 被终止，事件还会检查发送者身份。
- `web/worker.js` 每次处理一个新模型，管理运行、暂停和单步。`cmd/worker` 的负返回值代表失败，`errorUnit` 提供 UTF-16 诊断。由 `read` 索引读取数值并移交有所有权的数组缓冲，避免把 MoonBit 运行时对象暴露给 JS。
- `web/render.js` 密度图用三次插值加等值线提示，网格模式保留单元常量。应力使用工况包络，位移在所选工况的单元中心由四个节点插值。悬停值取自对应单元。图像插值结果从不送回求解器。
- `contour` 接收当前回放帧的原始密度，独立 Worker 生成 SVG。向边界常值外推，相邻密度之间做线性插值。双线性鞍点按强对角线连接，平局时两个实体角分开。闭环使用奇偶填充，坐标保留至 10⁻⁵ 单元。
- `scripts/serve.py` 是可选本机开发适配器。只接受白名单静态文件、同源请求和 JSON 格式输入，不做有限元计算。两个求解槽，每个任务单独启动 Native 子进程，最长 60 秒。流式响应已开始后，错误通过终止错误行返回。客户端必须核对最后一帧和完整性。

### 输入、快照与内存

`Problem` 使用七个字段。`nx`、`ny` 指单元数，`budget` 指 0 至 1 之间的正材料上限，`radius` 为 1 至 5。`mask` 长度为 nx × ny。`fixed` 与每个 `loads[j].force` 长度为 2(nx+1)(ny+1)。`loads[j].weight` 须为正数。上限为 240×120 的外接矩形、12000 个单元、短边最多 72 个单元。三个条件同时满足才受理。

Native `Frame` 含完整设计、梯度、单元功、支反力和场数据。`displacement` 和 `reaction` 属于工况 A，其余工况位移按输入顺序存入 `other_displacements`。浏览器的 `cases` 对应 Native 的 `case_compliance`。浏览器只保留重绘、回放与独立平衡验算所需的字段。所有数组按行排列，节点和单元从左上角零起算。

每帧只复用同一密度下的分解。令 n 为自由度数、b 为带宽、m 为工况数，分解复杂度为 O(nb²)，回代合计为 O(mnb)，带状矩阵空间为 O(nb)。浏览器最大 90×30 双工况，单帧场数据约 130 KiB，历史上限 300 帧。更大的模型通过库或 Native 运行，需考虑内存和输出大小。

## 0.2.0 · 从设计帧到实体的单向数据流

1. `web/study.js` 暂停时间轴，冻结模型和选中帧，在独立 Worker 中调用 `@forma.study`。工作台核对返回的迭代号、密度和源目标。关闭窗口会终止工作线程，过期结果不能写回设计。
2. `study.mbt` 只信任经过校验的物理密度与问题定义。源模型沿用 SIMP，各阈值改用 `@fem.factor_solid`。按共边划分实体，校验点接触、刚体模态约束和载荷节点，删去空单元和孤立方程。失败的样本保留几何与错误原因，无数值结果。超预算样本可查看解，不能成为推荐项。
3. `envelope.mbt` 在 1 至 8 维的工况系数空间求最大柔顺度。对每个可解实体，由 `@fem.audit_solid` 检验组合位移的平衡与外功。SIMP 更新和阈值推荐使用输入工况的加权柔顺度。
4. `@contour.solid_svg` 沿保留单元边界提取正交多边形。浏览器只从已通过检验的位图导出，CLI 的 `solid-svg` 从问题输入重新优化并输出推荐几何。`tests/cuts.py` 从导出的报告和几何重建载荷、稀疏系统与逐格填充。完整复现过程见[实验记录](STUDY.md)。

## 0.3.0 · 从实体到逐格加固与等量交换

`@forma.reinforce` 和 `@forma.refine` 各自从物理密度与阈值重建实体，复核载荷、支撑与平衡。两条路径都保持原掩膜，整格材料上限为 `floor(nx × ny × budget + 10⁻⁹)`。工作台使用选中的阈值，CLI 默认从 `study` 推荐项出发。仅在没有推荐项时，`refine` 和 `refined-svg` 才改用可解实体中格数最少的一项，同格数取首项。

### 单格增益与复算

1. 令 `K` 为实体自由度刚度矩阵，`F` 与 `U` 的各列分别为输入载荷和对应位移。工况系数满足 `‖a‖₂ = 1` 时，最不利柔顺度为 `G = sym(FᵀU)` 的最大特征值。每个候选位置都重新求最大特征值，允许最不利方向随结构改变。
2. `fem/addition.mbt` 只考虑与实体共边的空格。新格可沿边连接多个实体，不能与其他独立分量仅在角点相接。用 Takahashi 递推求 `K⁻¹` 的带内条目，每个布局只递推一次，耗时 O(nb²)，额外空间 O(nb)。同一候选格的旧自由度两两都在该带宽内。
3. 将 Q4 单元刚度写成 `BᵀB`，`B` 有五行。共边条件下最多新增四个自由度。用 Givens 旋转消去新增自由度，得到剩余行 `S`。令 `P` 提取单元上的旧自由度，约束和新增位置补零。取 `H = PK⁻¹Pᵀ`，由 Woodbury 公式得到 `ΔG = (SPU)ᵀ(I + SHSᵀ)⁻¹(SPU)`。每个候选的局部刚度更新只需求解至多五阶的系统。
4. `reinforce.mbt` 记录加格前的增益 `λ_max(G) − λ_max(G − ΔG)`，不可选位置记为 −1。以当前峰值的 10⁻¹⁰ 为容差，按行优先顺序取第一个增益超过容差且与最大增益相差不超过容差的位置。每步重新分解，要求峰值严格下降，预测与重解的峰值相对差不超过 10⁻⁸，加权柔顺度相对增幅不超过 10⁻⁸。各工况及最不利组合仍须通过平衡检验。
5. 加固起点必须满足预算。默认最多加 32 格，可设置为 1 至 64 格。预算已满或没有有效增益时停止。对照组按源物理密度从高到低逐步选择合法位置，无法补足同样格数时 `baseline` 为空。

### 预算修复与等量交换

1. `refine.mbt` 允许力学合格的超预算起点 `start`。按当前最不利组合下的单元功从小到大筛选可编辑边界格。删格与交换每轮最多扫描 256 个位置，对通过点接触检查的候选最多试删重解 32 次。修复时选择首个通过力学检验的删格方案，重新计算单元功，直至回到预算内。最多删 128 格。
2. 首个满足预算的布局记为 `feasible`。从这里开始，每次先删后补，临时减材状态也必须有解。每轮最多取四个可解的减材状态，分别按单格增益选择补入位置。交换后重新分解，要求峰值相对降幅大于 10⁻⁸，加权柔顺度相对增幅不超过 10⁻⁸。在合格方案中保留峰值最低者。默认最多交换 6 次，可设为 0 至 12 次。
3. `finish` 与 `feasible` 等量，降幅以 `feasible` 为基准。修复失败只说明本次有限搜索没有找到路径。两条路径均为局部搜索，不保证全局最优或用尽预算。

### 回放与独立复核

`web/reinforce.js` 按加格记录回放。`web/trial.js` 用独立 Worker 调用 `@forma.solve_solid` 重解用户选出的布局，不改动原设计。`web/refine.js` 从删减完成后开始回放交换，应力、位移与 SVG 使用最终布局。`tests/reinforce.mjs` 对比 Native、Wasm-GC 和 JS 的编辑路径、数值与导出。`tests/reinforce.py` 和 `tests/refine.py` 用 SciPy 重新组装并分解稀疏系统，独立核对最不利柔顺度与平衡。逐候选复算和 27 组对照实验的口径见[验证说明](../tests/README.md#reinforcement-and-budget-repair)。

## 0.4.0 · 载荷空间与连续应力包络

1. `@forma.load_space` 复用 `solve_solid` 的预算、锁定格和支撑检查。刚度矩阵只分解一次。`@fem.Factor::solve_tensor` 为每个工况保留单元中心三个带符号的应力分量，普通求解无需保存这些数组。
2. `LoadSpace::stress_map` 计算对称柔度矩阵、每格的等效应力上界和对应系数。对有 m 个载荷的模型，每格只求解阶数为 min(3, m) 的对称特征问题，再把解代回 m 维系数空间。最大主特征残差单独记录。复杂度与原理见[载荷罗盘](COMPASS.md)。
3. `LoadSpace::probe` 组合原始力和基位移，重新积分内力并检查外功。各格应力先按张量叠加再求等效值。输入、结果与内部基底各有独立数组。临界格的报告保留整个位移向量，供外部复算。
4. `web/compass.js` 只在双工况、预算内的可解实体上启动专用 Worker。每个角度通过 `probeLoads` 取得完整受检响应。拖动期间仅保留最新目标，关闭即终止任务。更改模型或几何会使原有基底失效。连续包络不对应单次共同加载，因此隐藏载荷箭头。

## 0.5.0 · 贴体四边形面板与孔边加密对照

1. `fem/panel.mbt` 实现物理坐标下的任意凸四边形 Q4 平面应力单元（2×2 高斯积分），支持左端固支与单轴拉伸补片滚动边界（`roller=true`）。对包含孔洞延拓在内的全网节点执行四角雅可比质量检查，通过独立应力恢复内力计算残差与支座反力。`edge_tensors` 计算孔边中点的单侧物理应力张量。
2. `contour/openings.mbt` 提取全部内部孔洞的封闭边界环，保证多环互不合并；通过一次循环平滑与周期均匀三次 B 样条采样生成平滑孔形，并在采样多边形上恢复原阶梯孔的面积与形心。
3. `mesh.mbt` 对单孔和双孔板在固定几何下分别做 2、4、8 倍嵌套加密（`40×16`、`80×32`、`160×64`），每档同时求解右端向下、向右两类均布牵引力以及连续组合空间下的最不利柔顺度和孔边中点等效应力包络。`change` 记录相邻网格的变化率。
4. `cmd/worker/mesh.mbt` 将独立的基准对照暴露给 Wasm-GC 与 JS Worker；`web/mesh.js`、`web/mesh.css` 在独立弹窗内提供取消、单双孔切换、三档缩放、共用色标对比和 JSON 报告下载，不覆盖编辑器中的设计。`tests/mesh.py` 独立重建孔环、样条和双线性网格并以 SciPy 稀疏 LU 复算全部 12 组结果。

## 0.6.0 · 任意设计实体的嵌套复验、误差定位与等面积修圆

1. `contour/round.mbt` 提取共享的 `trace_solid_rings` 闭合环追踪器；`round_grid` 在每条包含正负转角的闭合环上按有符号面积守恒移动未锁定转角（固定边中点、载荷点、支座点及锁定格角点）。`rounded_svg` 按 `10⁻⁶` 量化为 `Int64` 坐标、剔除共线顶点、核验连续与量化面积门禁，保证三端输出逐字节一致。
2. `fem/panel.mbt` 中的 `factor_mapped` 支持外框缺料与任意固定节点位置，保持物理坐标系下的四角雅可比质量门禁（`min det J / h² ≥ 0.025`）与独立内力平衡校验。
3. `remesh.mbt` 与 `pinch.mbt` 对任意合格二值实体执行半步长加密，在共享 worst-gap 载荷方向下以伽辽金正交性做逐格柔顺度差分解（`GridGap`），并提供显式可选的等量角点修复（`repair=true`，上限 16 处、8 邻域旁路连通、单步 `≤ 2%` / 累计 `≤ 5%`）。`remesh_svg` 复用同一校验与固定规则导出修圆 SVG。
4. `cmd/worker/mesh.mbt` 暴露 `remeshSolid` 与 `remeshSvg`；`web/remesh.js`、`web/remesh.css` 从「实体检验」「逐格加固」「等量优化」三个入口启动独立线程复验，展示三卡对比、前五贡献格、局部放大、同色标应力图、全场峰值定位及修圆 SVG 导出。
