# Forma 0.6.0 · 纯 MoonBit 二维结构拓扑优化

**把网格加密一倍，孔边应力会收敛吗？** Forma 是一个零第三方依赖的纯 MoonBit 二维平面应力拓扑优化与验证库，支持从密度优化、整格实体检验、低秩逐格加固、连续载荷罗盘到贴体平滑孔边加密对照的完整闭环。同一份 MoonBit 代码同时编译到 Native、Wasm-GC 与 JavaScript。

[在线工作台](https://wsy-sc.github.io/forma/) · [离线单文件](Forma.html) · [Mooncakes](https://mooncakes.io/docs/wsy-sc/forma) · [核心库用法](CORE.md) · [网格复验](docs/REMESH.md) · [孔边验算](docs/MESH.md) · [架构](docs/ARCHITECTURE.md) · [验收记录](docs/checks-v0.6.log)

## 快速开始

需要 MoonBit 工具链（`moonc 1.0.0-rc1` 及以上，实测 `v1.0.0-rc2+ca74ebe6d`）。核心包 `wsy-sc/forma` 零第三方依赖，可按以下任一方式立即体验：

~~~bash
# 1. 在自己的 MoonBit 模块中安装核心库
moon add wsy-sc/forma

# 2. 克隆源码后一条命令跑通最小示例（零额外依赖：优化 → 实体修复验算 → 孔边三档加密对照）
moon run examples/quickstart

# 3. 命令行直接求解预设或孔边基准
bash scripts/build.sh
_build/native/release/build/cmd/forma/forma.exe mbb > _build/strict.jsonl
_build/native/release/build/cmd/forma/forma.exe mesh single > _build/mesh-single.json
_build/native/release/build/cmd/forma/forma.exe remesh "$(cat examples/two-loads.json)" > _build/remesh.json
~~~

最小调用示例（完整流程见 [examples/quickstart/main.mbt](examples/quickstart/main.mbt) 与 [CORE.md](CORE.md)）：

~~~mbt
let p = @forma.preset(1, 30, 10, 0.4, 1.5).unwrap()
let panel = @forma.mesh_study(@forma.panel_example()).unwrap()
println(panel.fitted[2].peak)
~~~

也可直接打开 [在线工作台](https://wsy-sc.github.io/forma/) 或下载根目录 [Forma.html](Forma.html) 离线运行，无需联网或安装环境。

## 把网格复验直接用到自己的设计上（0.6.0）

打开工作台，在「实体检验」「逐格加固」或「等量优化」中任选预算内的合格实体，点击「网格复验」。引擎会保留原有集中点载荷、支撑与锁定格，先做半步长嵌套加密，再在同网格数下执行逐环等面积修圆，并用伽辽金正交性把同一载荷方向下的柔顺度差值逐格分解到每个原格。符合条件时可直接导出经三端逐字节核对的[修圆边界 SVG](examples/two-loads.remesh.svg)。

![网格复验差值贡献热图与前五热点格](docs/remesh-map.png)

| 双工况推荐实体（463 格） | 网格 | 最不利柔顺度 | 相对变化 | 应力峰值 |
| --- | --- | ---: | ---: | ---: |
| 原实体 | `60 × 20` | 213.483 | 基准 | 1.976 |
| 仅加密 | `120 × 40` | 222.837 | +4.38% | 2.522 |
| 等面积修圆 | `120 × 40` | 213.391 | −4.24%（较加密） | 2.408 |

**值得现场演示的发现**：只看首尾（`213.483 → 213.391`）几乎没有变化，但其实加密（`+4.38%`）与修圆（`−4.24%`）两种效应几乎相互抵消。在 **36** 组双工况（24 组回归 + 12 组未见算例）中，修圆后柔顺度 **36/36** 降低（中位降幅 `−6.45%` / `−6.42%`），30 组触发并完成了有界等量角点修复；但固定几何再加密时中心应力峰值仍上升约 **19% ～ 100%**，不能用刚度改善推断应力已经收敛。详见[实验报告与独立复算](docs/REMESH.md) · [局部放大图](docs/remesh-detail.png) · [窄屏实测](docs/remesh-mobile.png)。

## 阶梯孔与平滑孔边加密对照（0.5.0）

打开工作台点「孔边验算」，可在独立线程中对照同一材料面积下的直角阶梯孔与三次样条平滑孔。两套几何各自固定，按 `40×16`、`80×32`、`160×64` 三档嵌套加密，右端施加向下 `A`、向右 `B` 两组单位合力均布牵引。界面共用色标，白圈标出当前档峰值位置。

![阶梯孔与等面积平滑孔在三档固定几何网格下的并排对比](docs/mesh-comparison.png)

| 算例与序列 | 40×16 峰值 | 80×32 峰值 | 160×64 峰值 | 末次加密变化 | 整体柔顺度末次变化 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 单孔 · 阶梯实体 | 15.423 | 20.719 | 27.622 | +33.32% | +0.41% |
| 单孔 · 平滑重划网 | 13.191 | 14.346 | 16.109 | +12.28% | +0.18% |
| 双孔 · 阶梯实体 | 17.774 | 23.460 | 30.951 | +31.93% | +0.70% |
| 双孔 · 平滑重划网 | 15.175 | 16.702 | 18.274 | +9.41% | +0.28% |

**诚实边界**：末次加密时整体柔顺度已趋缓，但单孔阶梯峰值仍上升 **+33.32%**、单孔平滑仍上升 **+12.28%**（双孔分别为 +31.93% 与 +9.41%）。**两条序列均不能宣称峰值应力已收敛**，相邻加密级的变化率也不能当作真实误差界。平滑重划网只移除了阶梯直角这一强奇异源；[fem/panel.mbt](fem/panel.mbt) 对全部角点执行雅可比检查（平滑嵌入最小 `det J / h² = 0.168908`）并保留过薄单元拒绝条件。

经 SciPy 独立重建孔形并稀疏 LU 复算全部 12 组模型，孔边应力包络最大绝对差约 **7.36 × 10⁻¹⁰**，单孔与双孔各 17 份篡改样本全部拦截。详见[实验口径、完整数值表与局限](docs/MESH.md) · [窄屏实测](docs/mesh-mobile.png)。

## 转动载荷罗盘

1. 打开工作台，点「双工况示例」。第 175 帧收敛后点「实体检验」，保留推荐阈值 0.65，打开「载荷罗盘」。
2. 点「最大柔顺度」，再点「全场峰值应力」。最柔方向约为 21.0°，应力最大的方向约为 37.0°。角度表示两个载荷的混合比例。转动圆盘或用方向键切换组合，观察箭头和结构响应。
3. 点击任意实体格，再点「转至」查看该格的峰值。切到应力包络视图，可以同时看见每格在各自最不利方向上的最大值。

![双工况下的连续应力峰值与柔顺度方向](docs/compass-peak.png)

仅比较两个独立工况，最大单元中心等效应力为 1.5792。在系数满足 a² + b² = 1 的连续组合中，可达到 **1.9762**，高出 **25.13%**。算法直接求谱极值，圆盘上的采样曲线只用于显示。单元中心值不能代替实际构件应力或安全系数。

[计算原理和 360 个方向的独立复算](docs/COMPASS.md) · [双工况输入](examples/two-loads.json) · [应力包络报告](examples/two-loads.stress.json)

## 只多给一格材料，你会把它放在哪里？

下载后在本地打开 `Forma.html`。无需联网或安装依赖。按「单格挑战」进入双工况示例，从 201 个蓝色候选格中任选一格，点「验算这一格」。键盘可用左右键和回车。关闭挑战可继续编辑原项目。

![选择第一个蓝格后，工作台重新求解并显示该格和算法选点的结果](docs/trial-answer.png)

点「查看完整加固路径」→「收益热图」，拖动进度条，看每多一格材料，下一步最值得加固的位置如何变化。双工况示例从 463 格起步，预算为 480 格。下表对比同一支撑、载荷和用料下的结果。柔顺度越低，结构越刚。

| 用料 | 方案 | 最不利柔顺度 | 同材料对比 |
| ---: | --- | ---: | ---: |
| 463 格 | 阈值 0.65 的原始实体 | 213.483 | 基准 |
| 463 格 | 等量交换 6 次 | 210.887 | 降低 1.22% |
| 480 格 | 优先补回密度最高的合法格 | 207.102 | 基准 |
| 480 格 | 逐格加固 17 次 | 203.334 | 降低 1.82% |

![逐格加固的实际路径、同用料对照和全程误差](docs/boost-final.png)

在这个算例上，SciPy 重新组装并求解了全部 **3,394** 个候选，预测最不利柔顺度的最大相对误差小于 5.71 × 10⁻¹²。0.4.0 纯 MoonBit Native 的加固阶段实测中位耗时约 **62.42 ms**，逐候选完整分解约 **3,608.57 ms**，耗时比为 [57.81 倍](docs/benchmark-v0.4.json)。该计时不含前面的密度优化。详见[计时口径、全部样本与局限](docs/REINFORCE.md)。

## 如果没有合格的切割阈值

点「设计参数」右侧的「恢复初始参数」，网格改为 30 × 10，保留默认悬臂梁、40% 预算和 1.8 滤波半径。收敛后打开「实体检验」。当前可解实体需要 164 格，超出预算 44 格，无法直接导出。点「修复预算」，先逐格减至 120 格，再用同样多的材料做交换。点击「合格」和各步按钮，核对每一步移走的格子和补入的位置。

在首次评测前固定的[24 组双工况](docs/holdout.json)中，8 组需要修复预算，最终 24 组均通过复算。以各自首个合格实体为基准，保持格数做交换，23 组改善，1 组持平，同用料降幅中位数为 2.21%。下图是另一个用于开发的单工况示例。

![30×10 悬臂梁先达标，再在相同用料下把柔顺度从 308.916 降到 261.477](docs/refine-repair.png)

[可编辑的悬臂梁](examples/repair.json) · [修复报告](examples/repair-result.json) · [最终实体 SVG](examples/repair.svg) · [双工况加固报告](examples/reinforce.json) · [加固 SVG](examples/reinforce.svg)

## 先试一次会失败的切割

打开 [Forma.html](Forma.html)，点左侧「双工况示例」，等 175 帧求解完成，点顶部「实体检验」。在完全相同的载荷与支撑下，观察三个选择。

| 选择 | 材料 | 结论 |
| --- | ---: | --- |
| 阈值 0.50 | 486 格 | 可以求解，超出预算 6 格 |
| 查看失效 | 480 格 | 恰好用完预算，但两处只靠角点连接，不予通过 |
| 查看推荐 | 463 格 | 阈值 0.65，材料占比 38.58%，加权柔顺度 117.803 |

![只用角点相接的两个区域在图中有明确标记](docs/point-contacts.png)

在推荐方案中点击「最不利组合」。两个独立工况的平均柔顺度为 117.803。约束 a² + b² = 1 时，0.9337 A + 0.3580 B 对应柔顺度 213.483。显示倍率只影响变形图。报告包含各工况位移、组合位移和残差，可用 SciPy 独立复算。

![受检实体的载荷组合与位移](docs/load-envelope.png)

「实体 SVG」原样描出已通过检验的整格集合。以前的插值轮廓草图仍在主工作台的导出菜单中。两者几何不同，检验结论只对应前者的离散模型。[已验算的实体 SVG](examples/two-loads.solid.svg) · [全阈值报告](examples/two-loads.study.json) · [实验与边界说明](docs/STUDY.md)

## 从头设计一根梁

![90×30 悬臂梁的实际运行结果](docs/workbench.png)

1. 用桌面 Chrome 或 Edge 打开 `Forma.html`。文件已内嵌引擎、Web Worker 和界面，不需要联网、安装环境或启动服务。默认 90×30 悬臂梁，预算 40%，滤波半径 1.8。
2. 把橙色载荷从右端中点向下拖。松开后会启动新的求解。用「挖孔」画一个禁区，再用「保留」锁定一段材料。用「擦除」解除约束，或用 Ctrl Z 撤销。
3. 添加第二个工况，切换到「等效应力」看各单元承受的最大等效应力。切换到「位移幅值」，再分别选择 A、B，观察同一结构对两个工况的不同响应。
4. 拖动时间轴回到第一步，再点播放。打开网格可核对原始单元值。暂停求解后，可以单步向前。更改设计即清空旧求解结果。
5. 收敛后点「跨端复算」。离线版会用同一套 MoonBit 代码的 JS 编译目标重算一次。通过本地开发服务使用时由 Native 复算。每次对照都从原始输入重新开始。
6. 直接导入 [two-loads.json](examples/two-loads.json) 重现下图。导出项目用于再次编辑，导出当前场数据用于独立复算，CSV 保存已有迭代记录。PNG 保存视图，SVG 在密度 0.5 处提取闭合轮廓。

![带孔双工况设计，两个独立工况各占一半权重](docs/two-loads.png)

## 结构与数值方法

| 位置 | 职责 |
| --- | --- |
| [fem](fem/README.mbt.md) | Q4 平面应力、2×2 高斯积分、短边重排、带状 LDLᵀ 分解、复用分解求多载荷解、独立单元内力恢复 |
| [design](design/domain.mbt) | 固定材料与禁区、归一化密度滤波、转置梯度、体积可达范围和带移动限幅的 OC 更新 |
| [根包](engine.mbt) | 复制输入、连通性检查、加权柔顺度、平衡检查、接受更新、生成一致的快照 |
| [实体检验](study.mbt) 与 [组合载荷](envelope.mbt) | 删除空单元和无效自由度、分区约束检查、阈值筛选、最不利载荷谱分析和合成解复验 |
| [载荷空间](stress.mbt) | 1 至 8 个工况的连续应力包络、逐单元极值系数、任意单位方向的平衡复验 |
| [逐格加固](reinforce.mbt) 与 [单元增益](fem/addition.mbt) | 带内选择性求逆、静力凝聚、低秩刚度更新与逐步完整重解 |
| [预算修复](refine.mbt) | 在可解边界上删减，达到预算后做固定用料的单元交换 |
| [嵌套网格复验](remesh.mbt) 与 [角点修复](pinch.mbt) | 任意实体的半步长嵌套加密、逐格伽辽金差值分解、有界等量角点修复与修圆 SVG 门禁 |
| [孔边加密对照](mesh.mbt) 与 [贴体单元](fem/panel.mbt) | 物理坐标 Q4 积分、四角雅可比检查、独立内力恢复、固定几何三档嵌套加密对照 |
| [contour](contour/svg.mbt) | Marching Squares 提取插值草图，[整格边界](contour/solid.mbt)正交闭环 SVG 与[平滑孔形拟合](contour/openings.mbt)与[等面积修圆](contour/round.mbt) |
| [最小示例](examples/quickstart/main.mbt) | 零额外依赖的纯 MoonBit 入口，串联优化、实体修复检验与孔边加密对照 |
| [cmd/worker](cmd/worker/api.mbt) 与 [web](web/index.html) | MoonBit 导出数值接口，浏览器负责编辑、调度、绘图和文件读写 |
| [cmd/forma](cmd/forma/main.mbt) | Native 命令行，支持预设或 Problem JSON，逐帧输出 JSONL |
| [scripts/serve.py](scripts/serve.py) | 可选的本地 HTTP 适配器，负责静态资源和 Native 进程管理 |
| [tests](tests/README.md) | DTU 对照、独立稀疏矩阵求解、差分、故障样本、双端导出协议、HTTP 与真实浏览器测试 |

所有数值求解和 SVG 几何提取均由 MoonBit 标准库与项目代码完成。浏览器不依赖 CDN、外部数值库或远程计算服务。Python 用于构建打包、可选开发服务和独立测试。

## 在线部署

[验证与部署工作流](.github/workflows/verify.yml)在主分支和拉取请求上验证三个编译目标、独立数值复算、解包后的文档和源码重建。主分支通过后会上传含 `index.html`、`LICENSE` 和 `THIRD_PARTY_NOTICES` 的站点归档。未开启 Pages 时只保留归档，工作流摘要给出设置入口。

首次部署需在仓库的 **Settings → Pages → Source** 选择 **GitHub Actions**。在 **Actions → Verify and deploy Forma → Run workflow** 选择 `main` 即可部署。之后推送主分支会自动更新站点。离线打开 `Forma.html` 不依赖站点状态。

## 开发与复现

在 Linux 或 WSL 项目根目录运行。发布构建需要 MoonBit、标准库、C 工具链与 Python 3。基础回归需要支持 Wasm-GC 的 Node.js，完整独立复算还需要 NumPy 和 SciPy。实测版本见[验证记录](docs/COMPASS.md)。

~~~bash
bash scripts/build.sh
python3 -B scripts/serve.py --port 8787
~~~

浏览器打开 [本机工作台](http://127.0.0.1:8787/)。只在 127.0.0.1 提供服务，按 Ctrl C 退出。离线打开请用根目录的 `Forma.html`，开发源文件 `web/index.html` 需要 HTTP 来加载独立 Worker。

~~~bash
# 直接运行纯 MoonBit 后端。此处的 .exe 是 Moon 在 Linux 下生成的本机程序
bin=_build/native/release/build/cmd/forma/forma.exe
"$bin" mbb > _build/strict.jsonl
"$bin" "$(cat examples/two-loads.json)" > _build/two-loads.jsonl

# 在另一个终端调用可选开发服务
curl -N -H 'Content-Type: application/json' --data-binary @examples/two-loads.json \
  http://127.0.0.1:8787/api/solve > _build/two-loads-http.jsonl

# 默认回归、完整回归、单个网页快照的独立复算
bash scripts/check.sh
bash scripts/check.sh --full
python3 -B tests/snapshot.py examples/two-loads.snapshot.json
~~~

`mbb`、`bridge`、`cantilever` 使用 60×20、40% 和半径 1.5。`reference30` 与 `reference60` 仅用于复现 DTU 相对二分容差。网页和生产预设使用严格材料上限。CLI 接受单个 JSON 参数，受操作系统单参数长度限制。开发服务接受至多 120 KiB 的输入。请求和响应格式详见[测试说明](tests/README.md)。

## 复现实体验算

~~~bash
bin=_build/native/release/build/cmd/forma/forma.exe
"$bin" study "$(cat examples/two-loads.json)" > _build/cuts.json
"$bin" solid-svg "$(cat examples/two-loads.json)" > _build/chosen.svg
python3 -B tests/cuts.py _build/cuts.json --svg _build/chosen.svg --mutate
~~~

加固和修复使用独立的 CLI 子命令，见[复现步骤](docs/REINFORCE.md#从命令行复现)。`study` 从输入重新优化，并在收敛后输出完整报告。`solid-svg` 在无合格候选时以非零状态退出。单独检验网页导出的 JSON 和对应 SVG 也可以使用最后一条命令。默认检查用户选择的下标，命令行报告默认核对推荐项。

已配好 Playwright Core、Chromium 和科学计算环境时，`bash scripts/check.sh --e2e` 可从构建一直运行到浏览器下载物的独立验算。`python3 scripts/package_check.py` 只在本地生成核心压缩包，逐项核对文件和依赖，并在解包副本中运行测试和重新生成接口。

若要从分发包干净重建，运行 `python3 -B scripts/release.py --verify`。脚本使用 Git 隔离临时副本的忽略规则，重建引擎与离线文件，并逐字节核对重新生成的源码 ZIP。输出为 `Forma-source.zip` 和 `Forma-source.zip.sha256`，全过程只在本地进行。

## 使用 MoonBit 库

把本地模块作为依赖后，在消费方的 `moon.pkg` 导入 `"wsy-sc/forma"`。下例创建半 MBB 梁并计算一帧。完整迭代时应在 `frame.converged` 为真后退出，显式处理 `Err`，并设步数上限。

~~~mbt
let problem = @forma.preset(0, 60, 20, 0.4, 1.5).unwrap()
let session = @forma.start(problem).unwrap()
let frame = session.step().unwrap()
println(frame.compliance)
~~~

可单独使用 [fem](fem/pkg.generated.mbti)、[design](design/pkg.generated.mbti) 和 [contour](contour/pkg.generated.mbti)。示例使用已知有效输入。调用方应在用户编辑后创建新会话。

## 范围与局限

- 网页提供三种支撑、三档网格、1 至 2 个等权单点工况，每个工况从四个轴向中选择。CLI 和库接受自定义固定自由度、多点分量力与最多 8 个正权重工况。权重直接参与求和，库不会自动归一化。
- 采用等尺寸方形单元、单位厚度、归一化材料常数与载荷。柔顺度是外力对位移的功，数值越低代表该载荷下越刚。比较不同模型时应同时核对网格尺度、力、约束与权重。
- 收敛表示当前 OC 提议的最大变量变化不超过 0.01。网页和 CLI 最多迭代 300 次。收敛不保证全局最优。平衡残差只检查离散方程求解精度。
- 应力为单元中心量，集中力与固定边附近可能存在奇异性。模型未覆盖屈曲、接触、塑性或疲劳。平滑预览和 SVG 轮廓不可替代重新网格化与工程验证。本项目用于概念设计、教学和算法研究。

库名 `wsy-sc/forma`，使用 [Apache-2.0](LICENSE)。核心包的用户说明在 [CORE.md](CORE.md)。[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES) 随源码、浏览器引擎与离线文件分发。

数值基准出处与采样约定见 [tests/README.md](tests/README.md)。随附 MoonBit 标准库的[许可](third_party/moonbit-core/LICENSE)和[声明](third_party/moonbit-core/NOTICE)。
