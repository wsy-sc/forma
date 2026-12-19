# Forma · 纯 MoonBit 二维结构拓扑优化

**把同一份材料放到哪里，结构才更难变形？** 设定支撑和载荷，画出必须留空或保留的区域，让 Forma 在材料上限内降低柔顺度。每一帧都包含对应的平衡解、材料用量、收敛指标和数值残差。

[直接打开离线版](Forma.html) · [双工况项目](examples/two-loads.json) · [架构](docs/ARCHITECTURE.md) · [验算记录](docs/VALIDATION.md) · [开发者接口](pkg.generated.mbti)

![90×30 悬臂梁的实际运行结果](docs/workbench.png)

## 一分钟演示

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
| [contour](contour/svg.mbt) | Marching Squares 提取带孔的 SVG 轮廓，处理边界、等值点和鞍点 |
| [cmd/worker](cmd/worker/api.mbt) 与 [web](web/index.html) | MoonBit 导出数值接口，浏览器负责编辑、调度、绘图和文件读写 |
| [cmd/forma](cmd/forma/main.mbt) | Native 命令行，支持预设或 Problem JSON，逐帧输出 JSONL |
| [scripts/serve.py](scripts/serve.py) | 可选的本地 HTTP 适配器，负责静态资源和 Native 进程管理 |
| [tests](tests/README.md) | DTU 对照、独立稀疏矩阵求解、差分、故障样本、双端导出协议、HTTP 与真实浏览器测试 |

所有数值求解和 SVG 几何提取均由 MoonBit 标准库与项目代码完成。浏览器不依赖 CDN、外部数值库或远程计算服务。Python 用于构建打包、可选开发服务和独立测试。

## 开发与复现

在 Linux 或 WSL 项目根目录运行。发布构建需要 MoonBit、标准库、C 工具链与 Python 3。基础回归需要支持 Wasm-GC 的 Node.js，完整独立复算还需要 NumPy 和 SciPy。实测版本见[验证记录](docs/VALIDATION.md)。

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

## 使用 MoonBit 库

把本地模块作为依赖后，在消费方的 `moon.pkg` 导入 `"forma/topopt"`。下例创建半 MBB 梁并计算一帧。完整迭代时应在 `frame.converged` 为真后退出，显式处理 `Err`，并设步数上限。

~~~mbt
let problem = @topopt.preset(0, 60, 20, 0.4, 1.5).unwrap()
let session = @topopt.start(problem).unwrap()
let frame = session.step().unwrap()
println(frame.compliance)
~~~

可单独使用 [fem](fem/pkg.generated.mbti)、[design](design/pkg.generated.mbti) 和 [contour](contour/pkg.generated.mbti)。示例使用已知有效输入。调用方应在用户编辑后创建新会话。

## 范围与局限

- 网页提供三种支撑、三档网格、1 至 2 个等权单点工况，每个工况从四个轴向中选择。CLI 和库接受自定义固定自由度、多点分量力与最多 8 个正权重工况。权重直接参与求和，库不会自动归一化。
- 采用等尺寸方形单元、单位厚度、归一化材料常数与载荷。柔顺度是外力对位移的功，数值越低代表该载荷下越刚。比较不同模型时应同时核对网格尺度、力、约束与权重。
- 收敛表示当前 OC 提议的最大变量变化不超过 0.01。网页和 CLI 最多迭代 300 次。收敛不保证全局最优。平衡残差只检查离散方程求解精度。
- 应力为单元中心量，集中力与固定边附近可能存在奇异性。模型未覆盖屈曲、接触、塑性或疲劳。平滑预览和 SVG 轮廓不可替代重新网格化与工程验证。本项目用于概念设计、教学和算法研究。

数值基准出处与采样约定见 [tests/README.md](tests/README.md)。随附 MoonBit 标准库的[许可](third_party/moonbit-core/LICENSE)和[声明](third_party/moonbit-core/NOTICE)。
