# 第四十版旋转与缩放检查

本版保留原始三维高斯。交互观察依据投影包围盒决定绘制哪些山，进入观察区域的山体统一使用完整模型。轨道相机以旋转中心为基准，飞行相机以视点为基准。纯键盘高速平移沿用流式加载。未在原卷展示的侧坡、背坡依据正面设色推演。

## 重现

从项目目录运行，使用本地 Chromium、Three.js、Spark、Playwright 和现有静态资源。构建后用 4190 端口预览。将环境变量 QIANLI_CHECK_DIR 设为 checks/v40/ 。除独立的模型检查外，下面的脚本均使用本地预览或它产出的结果。正式计时请串行执行。

- node checks/v40/levels.mjs 验证桌面和模拟手机的 28,928 个相机位置。它检查同一个山峰、河岸与地形区块是否发生精度切换。第 39 版使用同一脚本加参数 oldlevels 记录修复前的测量，旧版断言预期失败。该项是模型计划检查，位置跳转计入统计。
- node checks/v40/tour.mjs release 在同一个浏览器场景按目录打开 128 座山，每座从正面开始连续旋转和缩放，记录 6 个实际提交的画面。检查选中山峰、活动的精确排序、实际绘制的模型、画布分辨率和画面边缘强度。最后可附加山峰数字编号单测。
- node checks/v29/sweep.mjs final 1200 home 分别改用 390 home、1200 0801、1200 0803、1200 0906，合计 207 帧。每条路径先连续移动，再按逆序回到相同机位，等待细节到位后核对像素。node checks/v37/colours.mjs 检查其中三组路径的颜色。
- node checks/v30/start.mjs home 1200 --ring 测首页转一周、轻拖和缩放复位。node checks/v40/walls.mjs 读取本版与第 39 版 home 下的固定区域。局部对比包括纹理、笔触和颗粒，不单凭它判定清晰度。
- node checks/v27/transition.mjs 测轨道相机与自由飞行切换。交互整体验收使用 node check.mjs，执行时将输出目录临时改为 checks/v40/ui/，测试结束后恢复。
- 环境变量 TIMING=1 时运行 node checks/v28/orbit.mjs timed ，随后移除 TIMING。node checks/v14/rapid.mjs back http://127.0.0.1:4188/ --stress --water --reverse-only 检查同一构建的反向高速飞行。设置 LOAD=1 与 LIVE_WATER=1 后，node checks/v37/load.mjs twin 0801 同时测主窗口快转与瀑布持续播放。数值是应用提交间隔，不能直接代表显示器延迟。
- node checks/v40/report.mjs 生成离线对照报告。需要上述记录及上一版对照图。媒体、场景资产、逐帧数据和构建目录仅留在本地。
