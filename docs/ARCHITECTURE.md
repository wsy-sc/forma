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
3. `envelope.mbt` 在 1 至 8 维的工况系数空间求最大柔顺度。对每个可解实体，由 `@fem.audit_solid` 检验组合位移的平衡与外功。组合工况服务于评估，优化更新和候选排序继续使用输入工况的加权柔顺度。
4. `@contour.solid_svg` 沿保留单元边界提取正交多边形。浏览器只从已通过检验的位图导出，CLI 的 `solid-svg` 从问题输入重新优化并输出推荐几何。`tests/cuts.py` 从导出的报告和几何重建载荷、稀疏系统与逐格填充。完整复现过程见[实验记录](STUDY.md)。
