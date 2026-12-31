# 第三十九版网页回归

在项目根目录使用安装了 Playwright、Chromium、Three.js、Spark 和 Vite 的环境。先构建静态网页，默认预览地址为 http://127.0.0.1:4190/ 。本机测试为 RTX 2060，图形计时期间串行执行任务。相机与高斯使用原有分辨率。对照图、测量值和场景资产只存本地。

## 版本与计时

设置 QIANLI_CHECK_DIR=checks/v39/ 。需要测历史版本时，将 QIANLI_REFERENCE_BUNDLE 指向该版本 Vite 构建的目录，静态资源共用本机的原始数据。测试当前预览前移除该覆盖变量。为免读到缺失的资源，不要在浏览器回归期间替换预览目录。

- 第 38 版基线为 ad1de8e。运行 node checks/v14/rapid.mjs oldRoute http://127.0.0.1:4190/ --stress --water --reverse-only ，改名为 oldA、oldB 各复测一次。第 39 版用 mountain 跑双向，去掉 --reverse-only 。再用 fastA 和 fastB 单测反向，用 resurvey 复测双向。另用 forensic 加 --profile 诊断双向，用 falls 加 --falls 测两条瀑布航线。两次普通双向和两次单测纳入反向汇总。诊断另列。
- node checks/v39/grid.mjs mountain fastA fastB resurvey forensic falls 先用暴力逐点计算核对空间索引，再检查窄视角与宽视角排序、模型到位和画布尺寸。node checks/v38/reverse.mjs mountain fastA fastB resurvey 核对每轮 P95 小于 70 毫秒与峰值小于 100 毫秒。
- 出帧间隔从按键开始，包含首次出帧。P95 对原始样本从小到大排序后取向上取整的第 95 百分位。它衡量应用提交绘制的间隔，不能直接代表显示器呈现时间。未舍弃首轮正向出现的长帧。
- 双窗口时将 LOAD 和 LIVE_WATER 设为 1，运行 node checks/v37/load.mjs segmentsA 0801 ，另取 B、C 各测一次。主窗口 1560 × 1014 快转 M-0801，前 10 帧为预热，随后 60 帧。副窗口 1118 × 806 连续播放 V-0802 并并发截图 7 次。跨过主窗口预热结束的副窗口间隔仍算预热。测试记录中的 A、B、C 是组内标识。
- 双窗口对照前缀依次为 control（上版）、send（仅瀑布分段）、ridge（增加背坡分段）、pipefall（尝试第二帧排队，已弃用）、slice（背坡分两次提交）、segments（最终分三次提交）。完整报表使用本机保留的试验记录。相同场景在不同时间也会有后台负载差异。
- node checks/v39/bands.mjs 0802 0404 0301 0302 0304 0401 0402 0403 0501 0801 0803 通过独立构建和 GPU 时间查询比较不同分段。改用 --ridge 可重新测 M-0801 的三个背坡角度。开发计时插桩不会进入静态网页。

## 画面与覆盖检查

- node checks/v39/parity.mjs 按相同相机、排序和时钟比对 20 组飞行像素。原先每帧提交数大于 10 万的前提对窄视角已不成立。改查驻留数，逐一验证 12 帧空间索引内的中心是否位于扩张视锥，确认可见中心没有漏绘。继续使用原来的色差与边缘强度上限。
- node checks/v39/shoulder.mjs 比对 M-0801 五个后视角的完整渲染、开启遮挡和开启分段。后两者须逐像素相同。node checks/v37/parity.mjs 覆盖三座山的另外 15 组机位。node checks/v37/visibility.mjs 后接上述 11 个瀑布编号，核对原始、压缩可见列表和遮挡计算后的 33 组画面。
- 运行 checks/v37/survey.mjs review 和 checks/v37/close.mjs review 。比较时将 FRAME_BASE 与 CONTACT_BASE 设为 ../v38/review ，FRAME_MASK 设为 ../v37/masks ，CONTACT_MASK 设为 ../v37/maskNear 。依次运行 checks/v37/seams.mjs review、checks/v37/contacts.mjs review 和 checks/v39/colours.mjs review 。分区沿用第 37 版材质标记，参见 checks/v38/README.md 。暖色样本含原有赭石，数值只反映局部色差。原画未展示的背坡依据可见山石设色推演。
- 沿用第 38 版整体验收的脚本与目录约定，包含 128 座独立山峰、几何、镜头避让、缩放、环绕、交互、场景和瀑布。最后一次在设置 TIMING=1 后运行 node checks/v28/orbit.mjs active 0801 ，补测变更的背坡绘制。第一次正向飞行未通过单轮长帧检查，因此另设 QIANLI_MOUNTAIN_RUN=resurvey 运行 node checks/v30/summary.mjs 汇总复测。完整报告保留首次正向失败、普通复测和计时诊断。
- node checks/v39/audit.mjs 汇总逐帧 CSV、各航线模型和检查结果。--profiles 只汇总计时数据。node checks/v39/report.mjs 用本地记录生成带对照图和曲线的离线网页。生成物不纳入代码仓库。
