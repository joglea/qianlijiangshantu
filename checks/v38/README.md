# 第三十八版网页复测

在项目根目录操作，使用同一份本地场景数据、Spark 2.4.0、Three.js、Chromium 与显卡。所有逐帧 JSON、图片、报告和构建目录留在本地。预览默认使用 4190 端口。检查脚本通过环境变量 `QIANLI_CHECK_DIR=checks/v38/` 选择输出目录。正式计时请串行执行，避免其他测试窗口争用显卡。

## 调度、飞行与画面

- `node checks/v38/takeoff.mjs` 检查山脊和远岸预取、压低显存余量时的分配次序。
- `node checks/v38/resume.mjs` 检查瀑布晚帧在 GPU 完成后能否立即恢复、慢速起飞的提交间距与最多两帧排队。
- `node checks/v38/depth.mjs` 检查横移时的深度等价，以及转向、升降和出谷后对遮挡计算的选择。近似地形高度只决定是否启用额外的光学计算，像素遮挡始终取自原始高斯及其透明度。
- `node checks/v38/parity.mjs` 在同一帧的排序、镜头和动画时钟下，分别渲染优化前后的飞行画面。读取 GPU 前暂时解绑异步使用的像素缓冲区，恢复绑定后继续绘制。20 组读回独立于计时。
- `node checks/v37/visibility.mjs` 和 `node checks/v37/parity.mjs` 检查瀑布与山地环绕的遮挡结果。
- `node checks/v14/rapid.mjs route http://127.0.0.1:4190/ --stress --water` 连跑山地正向、反向。加入 `--reverse-only` 可单测反向，加入 `--falls` 可改测瀑布航线。统计包含起飞首帧，全程模拟 350 ms 请求延迟。输出文件用首个参数命名。
- `node checks/v38/reverse.mjs route` 额外检查单轮反向的 P95 小于 70 ms、峰值小于 100 ms。它是单机压力目标，报告保留所有轮次及未达标的数字。

## 同机对照

第 37 版的对照提交是 `efb6004`。将对照和当前版分别用各自的 Vite 配置构建，在同一公共场景源上切换 `QIANLI_REFERENCE_BUNDLE` 指向两套构建目录。对照两边同时提供 HTML、JS、CSS 及 Worker。

设置 `LIVE_WATER=1` 和 `LOAD=1`，执行 `node checks/v37/load.mjs controlA 0801`。另五轮的参数依次为 `finalA`、`finalB`、`controlB`、`controlC`、`finalC`。control 使用上一版，final 使用整合版。主窗口先进行十帧预热再计六十帧。副窗口播放 V-0802 并截图七次。用两边的实际出帧时间确认重叠。

反向独立飞行按 `control1`、`final1`、`final2`、`control2` 交替测量，另保留整合版的双航线 `mountain` 和瀑布 `falls`。所有测试保持 1560 × 1014 主画布。性能记录统计应用出帧间隔，不能代替屏幕输入延迟或真机测量。

## 同机位视觉回归

用第 37 版运行 `checks/v37/survey.mjs review` 和 `checks/v37/close.mjs review` 取得对照。材质区域沿用 `checks/v37/identity.mjs masks` 的输出，用该构建分别在第 37 版目录采集 `masks` 和 `maskNear`。当前版另存到 `checks/v38/review`。测量时将 `FRAME_BASE` 和 `CONTACT_BASE` 设为 `../v37/review`，`FRAME_MASK` 设为 `../v37/masks`，`CONTACT_MASK` 设为 `../v37/maskNear`。依次执行 `node checks/v37/seams.mjs review`、`node checks/v37/contacts.mjs review` 和 `node checks/v38/colours.mjs review`。斜纹测量沿四个倾斜方向取样，边缘强度按同机位无损图计算。暖亮像素中包含天然赭石。

## 整体验收与报告

继续采用 `checks/v30/summary.mjs` 的文件约定。用 `node check.mjs` 在 `checks/v38/ui/` 输出完整交互结果，恢复原输出目录后执行汇总。其余项目包括 `checks/v27/summits.mjs`、`clearance11.mjs`、`checks/v26/dolly.mjs`、`checks/v20/flow.mjs`、`checks/v27/transition.mjs`、`checks/v29/peaks.mjs`、`checks/v28/orbit.mjs timed`（设置 `TIMING=1`）、`checks/v29/sweep.mjs`（final 1200 home、final 390 home、final 1200 0906）、`checks/v30/start.mjs`（home 1200 --ring、phone 390 --ring）和 `checks/v37/colours.mjs`。清除版本覆盖变量再测默认网页。

用 `node checks/v38/audit.mjs` 汇集复测数据，生成逐帧 CSV 和四条航线的模型记录。加 `--profiles` 可仅检查计时记录。加 `--takeoff` 可单列提前预取的起飞调整组（route、take1、take2）。加 `--pressure` 可单列复测的双窗口数据（sendA、sendB、sendC）。加 `--bank` 可单列另外四组航线（shipRoute、ship1、ship2，commitRoute、commitA、commitB，readyRoute、readyA、readyB 和 finishRoute、finishA、finishB，瀑布用 commitFalls）。正式汇总使用 `node checks/v38/audit.mjs --pressure --takeoff --bank`。最后执行 `node checks/v38/report.mjs`，从本地两版画面与原卷参照生成离线对照页。
