# 千里江山图 · 入画

## 全卷入画 · 第四十四版

[实体全卷](scroll.html) 包括 128 座独立山峰、连续江岸、林木和村落。拖动上方长卷选段，点「寻山」可按编号检索，选定山峰后点「独峰」可单看该山与坡麓。点「原画对照」可核对当地正面，退出后回到原机位。

运行 `npm run bake:scroll` 生成本地取色和建模数据，运行 `npm run build:scroll` 生成可独立静态部署的 `dist-scroll/`。输入文件、验收命令和推演范围见 [全卷验收记录](checks/v44/README.md)。

## 云起千峰 · 第四十三版

先看 [实体山谷](valley.html)，支持自由环绕、缩放、飞行、原画对照和 30 秒路线正放与倒放。首批覆盖开卷山谷与 M-0906 近景。高斯全卷从 [第四十一版](index.html) 进入。两者通过「近观山水」与「游览指南」互相切换。

独立版使用 `npm run build:valley` 生成到 `dist-valley/`，部署时把目录内的全部内容放在同一个静态站点。资源准备、坐标、复测和已知差异见 [山谷验收记录](checks/v43/README.md)。

## 运行网页

Git 仓库包含网页、着色器、索引、生成程序与测试源码。模型数据、原卷、历史包与验收截图随本地交付物保存。使用完整工程包时，直接在含 package.json 和 public 的目录执行下列命令。仅从 Git 克隆时，先从同版本工程包复制整个 `public/`，其中包括 `atlas/`、`relief/`、`register/`、字体、授权说明和附属页面。只有静态网页包时，可将包内除 `assets/`、`index.html`、`scroll.html`、`valley.html`、`folio.html`、`mountains.html`、`forms.html`、`review.html` 外的内容按原目录放进 `public/`。缺少资源会使模型加载失败。

```sh
npm install
npm run build
npm run preview
```

已有静态网页包可以直接解压后通过 HTTP 提供整个目录，免去构建步骤。页面需要 WebGL 2。文档中的原卷、验收记录与测试截图链接指向本地工程包。

## 第三十五版　远峰皴纹、岩台交界与快速环绕

[打开网页](http://127.0.0.1:4188/) · [21 组画面对照与逐帧曲线](checks/v35/第三十五版网页验收.html) · [验收记录](checks/v35/verified.json)

- 沿用第三十四版的 `public/` 资源。保留正面登记的高斯，在深度大于 8.5 个场景单位的突出山肩内侧补一层短高斯。两侧岩石依据同一高度与矿物色场过渡。背坡属于推演，斜向纹理和岩台交界在局部仍然可见。
- 重访相同机位时，在相机、投影与模型对应的条件下复用高斯排序。如果 Spark 调整了模型在累积缓冲区中的起始地址，按 2,048 个记录一行重新定位。循环缓冲区在桌面最多占 36 MiB，窄屏为 6 MiB。每帧仍按实际中心深度在 GPU 上细排并合成。
- 桌面暂停环境动画时，允许对相同机位、模型和材质复用全分辨率遮挡统计，最多十份、总计 128 MiB。只有 M-0906 的遮挡预计算限制在 2.7 个环绕半径内，颜色绘制继续保留全部深度。缓存不存储画面。开启动画、切换场景或恢复 WebGL 上下文会清除相关数据。
- 固定观察瀑布时，对山体采用独立的位移边界，水流和飞溅仍保留完整余量。V-0802、V-0404、V-0301 共九组开关对照，其中八组逐像素相同，V-0404 在 11.75 秒处仅一个像素的一个通道相差 1 级。画外筛选减少了送往 GPU 的高斯数量，实际耗时也受同时运行的窗口与场景覆盖面积影响。
- 本地自动化使用 Chromium，竖屏为模拟视口。完成第三十四版相同的采样后，将两个版本的对照截图、材质遮罩、全分辨率相机序列及压力测试数据放在 `checks/v35/`。用 `node checks/v35/history.mjs` 核对地址迁移、覆盖失效及投影变化。用 `node checks/v35/seams.mjs review`、`node checks/v35/colours.mjs` 量化岩台与颜色。设置 `QIANLI_CHECK_DIR=checks/v35/` 后执行 `node checks/v30/summary.mjs` 和 `node checks/v35/verify.mjs`。

在 V-0802 机位固定且上一帧已等待四个刷新间隔时，会先给浏览器一次显示机会，约下一次刷新再绘制。水流仍按实际时间推进，繁忙时更新次数可能减少。M-0801 与 V-0802 并行测试在中间版本出现过 157.3 毫秒长帧。最后调整后的三轮最慢为 131.9、131.1 和 107.5 毫秒，低于前次记录的 144.8 毫秒。这次用相同脚本重测第三十四版，三轮最慢为 97.6、83.8 和 104.1 毫秒。一次采样的峰值受并发时序和 GPU 负载影响。

复测先将对应站点提供在 4190 端口。相机测试依次执行，每个新实验使用单独标签。压力测试保持两个 Chromium 实例同时渲染，关闭 `LOAD` 后可单独检查快转。

```powershell
node checks/v35/history.mjs
node checks/v35/pacing.mjs
node checks/v35/visibility.mjs
$env:QIANLI_CHECK_DIR='checks/v35/'
node checks/v33/bench.mjs single35 0906 0803 0801
$env:LOAD='1'
$env:LIVE_WATER='1'
node checks/v33/bench.mjs concurrent35 0801
Remove-Item Env:\LOAD, Env:\LIVE_WATER
```

## 第三十四版　远峰斜纹、背坡与瀑布并发渲染

[打开网页](http://127.0.0.1:4188/) · [19 组画面对照与逐帧曲线](checks/v34/第三十四版网页验收.html) · [验收汇总](checks/v34/summary.json) · [性能记录](checks/v34/verified.json) · [静态网页包](千里江山图-第三十四版-静态网页.zip)

- 沿用第三十三版的 `public/` 数据。沿原卷视线调整补面高斯的纵深、半轴和矿物颗粒分布，单独限制远景高斯的厚度。正面登记数据保持原位。背坡颜色、山脊和植被属于推演，局部岩台仍有浅色交界。
- 固定机位查看瀑布时，分时筛选 Spark 已完成排序的地址，保留着色器在动画位移前使用的画外余量。新列表就绪前绘制完整排序。相机矩阵、投影、排序版本或模型变化时放弃旧结果。每帧重新渲染水束、飞溅、雾气、涟漪与其他可见的三维高斯。瀑布岩壁保留原有皴纹的主体，细纹使用三维矿物纹理，和上一版的局部笔触有区别。
- 机位固定且筛选完成时，瀑布最多有一帧等待 GPU 完成。旋转中允许 GPU 绘制与下一帧排序重叠，若前帧耗时长且队列仍有积压，拉开连续提交的间隔。没有改变画布分辨率。
- 180° 背坡的固定区域中，右上两处斜纹的亮度起伏从 8.85 降到 5.788，四处浅赭色接缝的像素从 783 降到 157。35 组运动与停稳截图的全图单通道均值偏移最大 0.59 级。137 组清晰度对照中有 30 组尚有细节加载，未观测到超过阈值的锐度损失。竖屏数据来自 Chromium 模拟。M-0906 快转另做交替复测，上一版两次中位帧间隔均为 34.4 毫秒，本版为 36.7 和 39.0 毫秒。
- 两个 Chromium 实例分别在 1560 × 1014 的 M-0801 快转和 1118 × 806 的 V-0802 持续播放，后者另截取 7 张图。上一版同机复测最慢 279.9 毫秒。中途版本仍有一次 197.6 毫秒。最终版三轮各 60 帧，最慢分别为 113.7、144.8 和 144.8 毫秒。高负载下仍会掉帧，以上为本机测试结果。

### 复测要点

在项目目录下运行 `npm run build`，将构建后的站点通过 HTTP 提供在 127.0.0.1 的 4190 端口。下列检查使用本地 Chromium、Playwright 和 sharp。不同 GPU 会影响耗时，计时期间分开运行各组测试。

```powershell
node checks/v32/shoulders.mjs
node checks/v33/queue.mjs
node checks/v34/order.mjs
node checks/v34/pressure.mjs
node checks/v34/visibility.mjs
node checks/v34/water.mjs perf 0802 0404 0301
$env:QIANLI_CHECK_DIR = 'checks/v34/'
$env:LOAD = '1'
$env:LIVE_WATER = '1'
node checks/v33/bench.mjs steady1 0801
Remove-Item Env:\LOAD, Env:\LIVE_WATER
```

`checks/v34/survey.mjs` 记录首页、斜侧、背坡和建筑机位。`identity.mjs masks` 生成材质分层诊断构建。`seams.mjs review` 需要同机位的第三十三版截图、旧版材质遮罩及本版截图，分别放在 `checks/v34/old/`、`masks/`、`review/`。`images.mjs orig perf` 比较两个版本的瀑布近景，`visibility.mjs` 在同一浏览器切换完整列表和筛选列表，分别核对九组无损截图。完成全部测量并保留两版参考结果后，依次运行 `node checks/v34/colours.mjs`、`node checks/v30/summary.mjs` 和 `node checks/v34/verify.mjs`。本地测量数据、诊断构建、验收截图和网页压缩包不进入仓库。

## 第三十三版　背坡接缝、近景快转与并发渲染

[打开网页](http://127.0.0.1:4188/) · [同机位对照](checks/v33/第三十三版网页验收.html) · [验收汇总](checks/v33/summary.json) · [性能记录](checks/v33/verified.json) · [静态网页包](千里江山图-第三十三版-静态网页.zip)

- 沿用第三十二版的 `public` 数据。打包地形时，根据沿原卷观察方向的深度与折线变化，在浅色山脚补窄边，在较深的岩层交界补有厚度的三维高斯。正面登记数据不变，侧背坡属于推演。近处仍能看到少量岩层交界。
- 镜头、动画时间、材质、模型和渲染目标均未变化时，重用 GPU 已合成的高斯颜色层。滚动、旋转、缩放、动态水流、载入新模型以及 WebGL 上下文恢复都会使它失效。未使用预渲染视频或二维精灵。
- 近景同步模式复用 Spark 的高斯缓冲区，最多保留最近 16 组岩石细分数据，小屏最多 6 组。重访相同投影与物件时，仍按当前视角执行投影和深度排序。近景先以完整分辨率统计覆盖率、深度均值和方差。只有像素覆盖已满且深度均值接近观察目标时才写入远端深度界限，默认保留均值之后至少 2.6 个环绕半径，M-0906 的独立校验值为 1.15。两者同时保留至少 16 个标准差。设备不支持浮点颜色附件时使用原有绘制路径。
- 旧版的 545 毫秒数据来自另一浏览器同时巡检多个瀑布的情况。固定并发测试改用第二个 Chromium 实例在 V-0802 连续截图，前台在 M-0801 快转。被选物件的动画一旦出现 GPU 积压，就将未完成的渲染限制在一次。并发的 GPU 占用会随任务重叠时间和显存压力变化。

### 复测

使用项目根目录、4190 端口和 Chromium。对照构建取自第三十二版，保留其 index.html 和 assets 到 `checks/v33/reference/`。基线图录为 `checks/v32/final/full.json`。各项计时单独运行，两个浏览器的并发测试由同一个脚本启动。

```powershell
$env:QIANLI_CHECK_DIR = "checks/v33/"
$env:QIANLI_REFERENCE_BUNDLE = "checks/v33/reference"
node checks/v33/bench.mjs base 0906 0803 0801
$env:LOAD = "1"
node checks/v33/bench.mjs start 0801
Remove-Item Env:\QIANLI_REFERENCE_BUNDLE
node checks/v33/bench.mjs pair1 0801
node checks/v33/bench.mjs pair2 0801
$env:LIVE_WATER = "1"
node checks/v33/bench.mjs playing 0801
Remove-Item Env:\LIVE_WATER
Remove-Item Env:\LOAD
node checks/v33/bench.mjs confirm 0906 0803 0801
node checks/v33/queue.mjs
node checks/v33/still.mjs
node checks/v33/survey.mjs old review
node checks/v33/seams.mjs review
```

在改动补坡之前用 `node checks/v33/identity.mjs` 构建材质分类版本，设置 `QIANLI_REFERENCE_BUNDLE=checks/v33/id` 后运行 `node checks/v33/survey.mjs masks` 保存遮罩，然后清除该变量。遮罩用于上面的 seams 测试。可选的 coord 和 gpu 分别用于定位重叠地层、读取支持该扩展的设备上的 GPU 计时。`node checks/v33/reference.mjs` 生成仅关闭远端深度剔除的校验构建。在该构建及正式版本运行 `checks/v31/pixels.mjs`，相同几何下分别采集 0906 和 0803，然后用 `checks/v33/pixels.mjs` 比较两个目录。

全套验收沿用下文的 orbit、rapid、start、sweep、transition、peaks、dolly、pivot、clearance11、supports、summits、flow 和 check 测试，输出目录使用 `checks/v33/`，其中 check 单独写入 `checks/v33/ui/`。用本版目录运行 `checks/v30/summary.mjs` 和 `checks/v33/verify.mjs` 汇总。所有截图、构建和模型数据保留在本地。

## 第三十二版　山脚补色、背坡疏林和快转

[打开网页](http://127.0.0.1:4188/) · [同机位对照](checks/v32/第三十二版网页验收.html) · [验收汇总](checks/v32/summary.json) · [静态网页包](千里江山图-第三十二版-静态网页.zip)

- 把地形分组边长由 16 缩到 8 个场景单位，按组内高斯的长短轴限定近景细分候选。排序仍按当前视角更新。原有画布尺寸、模型精度档、最大细分预算和高斯半径不变。
- 在测绘坡面露出赭色的位置沿原始观察方向向内补充三轴高斯。原始高斯仍然排在记录前部，瀑布和物件索引继续使用原地址。背面山石、疏林、柱础及横枋均为推演。
- `groves32.py` 使用 Python、NumPy、SciPy 和原有 `reverse14.py` 的枝叶生成算法。已有本版完整静态资源时无需运行。沿用第三十一版资源时，请从项目根目录执行 `python groves32.py` 生成 `groves32.json` 和 `public/relief/grove-*.gsz`。870 棵树各有独立的三维树干、树根、分枝和叶簇，树位在 35 个分区通过筛选。30 号分区没有同时满足坡度、遮挡和根部距离条件的位置，未额外植树。
- 在 H-0806 原有的两排长柱上补充石础、横枋及斜撑。楼板、窗扇与屋顶保持原位。结构件与岩台分开着色。

### 复查方法

沿用下文第三十一版的构建和浏览器测试步骤，输出目录调整为 `checks/v32/`。三座山连续快转统一使用 `0801 0906 0803` 的顺序。第三十一版专用的 perf、leads、colour、rims 不参与本版判定。运行以下新增测试时使用本地 4190 预览。旧版构建的 HTML 和 assets 放入 `checks/v32/reference/`，旧版图录结果使用 `checks/v31/final/full.json`。新旧版本在相同场景和分辨率分别记录两次，另保留一组并发压力观察。

```powershell
$env:QIANLI_CHECK_DIR = "checks/v32/"
node checks/v32/shoulders.mjs
node checks/v32/groves.mjs
node checks/v32/pier.mjs
node checks/v32/survey.mjs old-scene review
# 下面的 identity 构建使用第三十一版渲染源码，保留本版检查脚本。
node checks/v32/identity.mjs
$env:QIANLI_REFERENCE_BUNDLE = "checks/v32/id"
node checks/v32/survey.mjs masks
Remove-Item Env:\QIANLI_REFERENCE_BUNDLE
node checks/v32/seams.mjs review
```

首次基准与正式版的计时目录分别为 `original` 和 `timed`，独立复测使用 `clean` 和 `v32test`，并发测试使用 `control` 和 `repeat`。旧版计时设置 `QIANLI_REFERENCE_BUNDLE=checks/v32/reference`，新版使用正式构建。测试完运行 `node checks/v30/summary.mjs` 和 `node checks/v32/regression.mjs`。四个山脚窗口以原先地形层的材质分类作遮罩，统计较浓的赭色像素。此数据不能推算全卷还原率。原始验收使用第三十一版材质遮罩。复测需在旧版源码上运行 identity 并使用生成的分类构建，避免把新增树冠算进原先地形。

## 第三十一版　背坡、山居和快转

[网页首页](http://127.0.0.1:4188/) · [M-0801 背面](http://127.0.0.1:4188/?item=M-0801&angle=back) · [M-0801 侧坡](http://127.0.0.1:4188/forms.html?angle=side#M-0801) · [画面对照](checks/v31/第三十一版网页验收.html) · [验收汇总](checks/v31/summary.json) · [静态网页包](千里江山图-第三十一版-静态网页.zip)

- **山体**　从每座山的已登记正面高斯中分别提取五组颜色，在山体坐标中沿脊线、凹槽和坡脚分布。分离山脊墨点与原有植被，按位置间断恢复岩色。正面图录继续按原卷登记，侧坡、背面设色和被遮挡的地形属于推演。
- **建筑**　对有独立模型的建筑记录检查支撑，避免把建筑群和单体重复计算。根据实体底部和附近坡面采样，为 122 处配置岩托或木桩，原始高斯和动画索引保持不变。山坡起伏与木桩为补全推演，局部仍可见地形交界和遮挡。
- **快转**　在较大山体内部离线提取内接球。在当前相机下逐块验证遮挡，只跳过被完整遮住的高斯分组。内接球只参与可见性计算。实际图像来自原三维高斯及着色器，画布尺寸不变。站定时在桌面端额外预取一座大山的源数据，不增加 GPU 显示预算。
- **数据复建**　完整模型资源就位后，可用安装了 NumPy 和 SciPy 的 Python 环境运行 `interiors.py`、`foundations.py`、`pigments31.py` 生成对应 JSON。这些数据已提交，正常运行网页不需要 Python。
- **复测条件**　下列测试从项目根目录运行，使用已构建的本地 4190 预览和 Chromium。计时应单独运行。快转比较需要先在第三十版上按相同顺序将 `timed` 改成 `baseline` 跑一次。原有设色比较使用第三十版的 `pigment-base/full.json`，墨线比较使用调整前的 `rim-old` 侧视图。本地截图、模型、压缩包和测试结果不提交到仓库。

```powershell
$env:QIANLI_CHECK_DIR = "checks/v31/"
$env:TIMING = "1"
node checks/v28/orbit.mjs timed 0906 0801 0803
Remove-Item Env:\TIMING
node checks/v31/perf.mjs timed
node checks/v14/rapid.mjs mountain http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs falls http://127.0.0.1:4190/ --water --stress --falls
node checks/v31/leads.mjs
node checks/v30/start.mjs home 1200 --ring
node checks/v30/start.mjs phone 390 --ring
node checks/v29/sweep.mjs final
node checks/v29/sweep.mjs final 390
node checks/v29/sweep.mjs final 1200 0906
node checks/v27/transition.mjs
node checks/v29/peaks.mjs
node checks/v31/colour.mjs final
$env:STAGE = "rim-final"
node checks/v29/peaks.mjs 0801 0803 0906 0507 0101
Remove-Item Env:\STAGE
node checks/v31/rims.mjs rim-final
node checks/v31/houses.mjs houses
node checks/v31/supports.mjs
node checks/v20/flow.mjs
node checks/v29/pivot.mjs
node checks/v26/dolly.mjs
node clearance11.mjs
node checks/v27/summits.mjs
$env:QIANLI_CHECK_DIR = "checks/v31/ui/"
node check.mjs
$env:QIANLI_CHECK_DIR = "checks/v31/"
node checks/v30/summary.mjs
```

## 第三十版　首屏与环视

[打开首页](http://127.0.0.1:4188/)后，拖动鼠标进入环视，滚轮推近或拉远。首页尚未进入环视时，滚轮保持展卷功能，也可以按住 Ctrl 加滚轮直接缩放。按 F 飞行，WASD 移动，R 返回首页。

首屏、环视与缩放共用一套 Three.js 透视相机、Spark 三维高斯和自定义着色器。远景使用长焦对齐画心，推近时连续缩短镜头距离。首页不再先绘制只含正面的模型。原色对照、全卷俯览和独立图录的正面保留各自的登记视角。鼠标按下时锁住悬停视差，切入飞行时先保持视角，移动后平滑打开视场。

青绿山体与空白绢底分开处理。雾层独立，山石不再因远近被削减不透明度。使用固定的模型顺序打破同一深度分桶里的排序平局，并按斜角预取岸坡与山脊。原卷只在离线烘焙和验收时读取。正面尽量保持原卷构图和设色，侧背坡、遮挡处的植被与地形仍属推演。局部山脚、远山衔接和个别建筑的支撑关系仍有偏差。

[网页验收与滑动对照](checks/v30/第三十版网页验收.html) · [测试汇总](checks/v30/summary.json) · [静态部署包](千里江山图-第三十版-静态网页.zip)

使用本地完整资源构建后，在 4190 端口启动预览。在另一个 PowerShell 窗口执行以下命令。对照旧版需要本地保留的第二十九版验收画面和原卷采样数据。

```powershell
$env:QIANLI_CHECK_DIR = "checks/v30/"
node checks/v30/start.mjs home 1200 --ring
node checks/v30/start.mjs phone 390 --ring
node checks/v29/sweep.mjs final
node checks/v29/sweep.mjs final 390
node checks/v29/sweep.mjs final 1200 0906
$env:TIMING = "1"
node checks/v28/orbit.mjs timed 0906 0801 0803
Remove-Item Env:\TIMING
node checks/v14/rapid.mjs mountain http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs falls http://127.0.0.1:4190/ --water --stress --falls
node checks/v27/transition.mjs
node checks/v29/peaks.mjs
node checks/v20/flow.mjs
node checks/v29/pivot.mjs
node checks/v26/dolly.mjs
node clearance11.mjs
node checks/v27/summits.mjs
node checks/v30/compare.mjs
$env:QIANLI_CHECK_DIR = "checks/v30/ui/"
node check.mjs
node checks/v30/summary.mjs
```

## 第二十九版　转动与推近

[打开首页](http://127.0.0.1:4188/)后横拖环绕，滚轮改变观察距离，按 F 飞行。可直接查看 [M-1207 的树丛与岩壁](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-1207)、[M-0107 的深青岩层](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-0107) 和 [M-0801 侧面](http://127.0.0.1:4188/forms.html?angle=side#M-0801)。

- 缩放时继续按投影范围选择中景山体。以观察中心为基准，先在内存里准备可能进入视野的山峰、山脚、两侧岸线与林木小样。离开当前区域或开始飞行后恢复常规缓存管理。预取增加初始流量和内存，慢网与远距离跳转仍可能需要加载。
- 桌面高速飞行时，预测路径中即将进入视野的完整山峰可以优先使用原本留给旧山体的短时保留空间。两部分合计仍受 211 万条源记录和既有 GPU 行数预算约束。
- 岩石断面、阴影和干笔使用预先计算的三维色场。极近处让背坡子高斯的深色切口向内凹，浅色棱边略微凸起。斜视时限制高斯切平面上较长轴对纹理过滤的影响。主场景保留高斯的颜色与透明度，在重叠较多的区域减少边缘重复着色。旋转与缩放不触发画布降分辨率。
- 以第二十八版的固定数据识别 51 座近景偏弱的山峰，分五组设置笔触强度，存入 `rock-pressure.json`。同一座山的系数不随转向和操作速度变化。原卷正面保留登记关系，侧背、补植、岩石起伏和微观皴纹均为推演。
- 复用第二十八版完整素材时，安装 NumPy 后运行 `python mineral-facets.py` 生成 `public/facets29.bin`。保留 `public/strata28.bin` 和 128 个中景模型。第二十九版静态包已含这些文件。

### 复验与对照

先构建并在 4190 端口预览。测试在另一终端按顺序执行，测速时避开其他显卡负载。`sweep.mjs` 对每条输入轨迹逐次采样，再反向停稳核对每个机位。图像采样与快转计时分开进行。窄屏在桌面浏览器模拟。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v29/'
node checks/v28/gpu.mjs
node checks/v27/summits.mjs
node checks/v26/dolly.mjs
node checks/v26/cells.mjs
node clearance11.mjs
node checks/v29/pivot.mjs
node checks/v29/sweep.mjs softer
node checks/v29/sweep.mjs softer 390
node checks/v29/sweep.mjs softer 1200 0906
node checks/v28/orbit.mjs softer 0906 0801 0803
$env:MOTION = '1'
node checks/v28/home.mjs active29
Remove-Item Env:\MOTION
$env:TIMING = '1'
node checks/v28/orbit.mjs soft-time 0801 0906 0803
node checks/v28/orbit.mjs soft-repeat 0906 0801 0803
Remove-Item Env:\TIMING
node checks/v14/rapid.mjs approach http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs impact http://127.0.0.1:4190/ --water --stress --falls
node checks/v14/rapid.mjs approach2 http://127.0.0.1:4190/ --water --stress
node checks/v29/peaks.mjs
node checks/v27/transition.mjs
node checks/v26/motion.mjs after
node checks/v26/turn.mjs final
node checks/v20/flow.mjs
node checks/v26/focus.mjs final29 solo 0107 1207 0405 0507 0706 0610 1204 0906
```

本地保留上一版 `checks/v28/full.json`、`checks/v28/verified-time/metrics.json`，并将第二十八版 index.html、forms.html、assets 及 full.json 放入 `checks/v29/reference/`。如需重新生成上版对照图，可运行以下命令。仅需网页时无需运行验收脚本。`checks/v29/pressure.mjs` 可从上述旧数据重建随代码提交的笔触系数。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v29/reference'
$env:STAGE = 'before'
node checks/v29/peaks.mjs 1207 0107 0405 0507 0706 0801 0803 0906 0610 1003
node checks/v29/sweep.mjs before
$env:TIMING = '1'
node checks/v28/orbit.mjs baseline-time 0801 0906 0803
Remove-Item Env:\TIMING
node checks/v26/focus.mjs prev29 solo 0107 1207 0405 0507 0706 0610 1204 0906
Remove-Item Env:\QIANLI_REFERENCE_BUNDLE
Remove-Item Env:\STAGE
node checks/v29/report.mjs
```

## 第二十八版　首页旋转与岩面近观

[打开首页](http://127.0.0.1:4188/)后横向拖动鼠标，滚轮进入近景，按 F 进入飞行。也可以直接查看 [M-0906 背坡](http://127.0.0.1:4188/?item=M-0906&angle=back) 和 [M-0801 第 13 档](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-0801)。

- 首次展卷会准备相邻山脚和首页附近几个方向的中景模型，并预热 WebGL 程序。加载时长和内存开销会增加。中景保留正面高斯及山脊笔触，背坡密集区按空间合并，另带原有背坡树木。离开这片山景后，相邻山脚回到常规缓存管理。
- 环绕观察时，CPU 按当前相机裁剪并分桶，WebGL 2 读取 Spark 世界坐标，在每组四条索引内按实际深度排序。该过程只细化相邻顺序，仍是近似的全局排序。持续飞行和正面正交展示仍使用 Spark 原有排序。当前帧会重做投影与遮挡，模型可复用。显卡最多积压两次环绕绘制，等待时不缩小画布。
- 岩层、断口、干笔和细颗粒存为三维色场。后台线程根据上次与本次机位预测细分，只有由当前相机选中的子高斯能进入画面。正面登记内容可以逐条核对。背坡、补植和极近处皴纹均属于推演。

### 构建和复验

如果沿用第二十七版完整的本地素材，先安装 Python、NumPy 并执行以下生成步骤。第二十八版静态包已包含结果。静态站点更新时同步替换页面、脚本及模型文件。

```powershell
python orbit-bake.py
python mineral-volume.py
npm run build
python checks/v28/validate-arcs.py
npm run preview
```

预览服务使用 4190 端口。以下测试在另一终端顺序运行。性能测试期间关闭其他占用显卡的程序。桌面和窄屏复验均使用设备原有的画布尺寸，窄屏通过 Chromium 模拟。两组缩放画面取景不同，边缘指标无法单独判定原作还原度。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v28/'
node checks/v28/gpu.mjs
node checks/v27/summits.mjs
node checks/v28/home.mjs verified
node checks/v28/home.mjs verified 390
$env:MOTION = '1'
node checks/v28/home.mjs actual
Remove-Item Env:\MOTION
$env:TIMING = '1'
node checks/v28/orbit.mjs verified-time 0906 0801 0803
Remove-Item Env:\TIMING
node checks/v28/orbit.mjs verified 0906 0801 0803
node checks/v28/peaks.mjs
node checks/v27/transition.mjs
node checks/v26/turn.mjs final
node checks/v26/motion.mjs after
node checks/v26/cells.mjs
node checks/v26/dolly.mjs
node clearance11.mjs
node checks/v20/flow.mjs
node checks/v14/rapid.mjs final http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs falls http://127.0.0.1:4190/ --water --stress --falls
```

对照报告还会读取本地留存的第二十七版计时与逐峰数据。将上一版的 index.html、forms.html 与 assets 保存在 `checks/v28/reference/`，将 `checks/v27/full.json` 复制为 `checks/v28/before/solo.json`，保留 `checks/v27/final-time/metrics.json`。在具备上述基线的工作区执行以下命令，生成 `checks/v28/验收报告.html`。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v28/reference'
node checks/v28/home.mjs before
node checks/v26/focus.mjs prev28 solo 0906 0801 0803 1207
Remove-Item Env:\QIANLI_REFERENCE_BUNDLE
node checks/v26/focus.mjs final28 solo 0906 0801 0803 1207
node checks/v28/report.mjs
```

## 第二十七版　旋转、变焦与近景岩面

[主场景](http://127.0.0.1:4188/)支持拖转、滚轮缩放和按 F 飞行。可直接查看 [M-0906 背坡](http://127.0.0.1:4188/?item=M-0906&angle=back)、[M-0803 背坡](http://127.0.0.1:4188/?item=M-0803&angle=back) 和 [M-0801 皴纹第四档](http://127.0.0.1:4188/forms.html?angle=brush&step=4#M-0801)。

- 模型按需载入，在本地坐标建立空间索引，保留原来的高斯编号。近观时按母高斯缓存子高斯的位置、三轴、朝向和颜色，重访同一岩面时可直接复用。缓存有上限，超出后允许重新生成。
- 主场景在取景跨度小于 340 的环绕视图、飞行拖转及滚轮观察中使用当前机位的深度顺序。独立山体页的透视观察也启用该路径。显示索引、子高斯与母体覆盖表一起交接。原画正面正交视图、远景和持续飞行保留 Spark 原有路径。无法从单幅原卷验证的侧背岩层和微观皴纹属于推演。
- 主场景近距离观察时，支持浮点颜色附件的设备用相同的可见高斯预先统计深度与遮挡，减少低贡献区域的皴纹计算。高速飞行和原卷正面使用独立的单次绘制着色器。所有分辨率都按现有设备像素预算确定，拖动时不再额外缩小缓冲区。

### 复验

在完整工作区构建并通过 4190 端口提供生产预览。旧版的基线目录 `checks/v27/reference/` 存放第二十六版的 index.html 和 assets 文件夹，比较时使用同一批本地模型。验收图、静态包及本机数据不随代码上传。计时应独占显卡，避免同时运行截图与其他性能测试。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v27/'
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v27/reference'
node checks/v27/orbit.mjs baseline
$env:TIMING = '1'
node checks/v27/orbit.mjs control-time
Remove-Item Env:QIANLI_REFERENCE_BUNDLE
node checks/v27/orbit.mjs final-time
Remove-Item Env:TIMING
node checks/v27/orbit.mjs final
node checks/v27/summits.mjs
node checks/v27/all-peaks.mjs
node checks/v27/transition.mjs
node checks/v26/dolly.mjs
node checks/v26/turn.mjs release
node checks/v26/motion.mjs release
node checks/v20/flow.mjs
node checks/v14/rapid.mjs isolated http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs isolated-falls http://127.0.0.1:4190/ --water --stress --falls
node checks/v14/rapid.mjs retest http://127.0.0.1:4190/ --water --stress
node checks/v14/rapid.mjs retest-falls http://127.0.0.1:4190/ --water --stress --falls
node checks/v27/report.mjs isolated isolated-falls retest retest-falls
node checks/v27/offline.mjs
```

[本机验收报告](./checks/v27/验收报告.html)包含三峰的同机位对照、逐山记录和高速飞行数据。同一机位的边缘比反映操作时的稳定性。放大后取景范围会变化，不能从这个比值推断任意倍率都同样锐利。极近绕山仍可能出现长帧。移动端以浏览器模拟尺寸测试。

## 第二十六版　山地反向高速飞行与第 13 档近观

[浅青山石](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-0906)、[树冠与岩壁](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-1207)、[青绿色层](http://127.0.0.1:4188/forms.html?angle=brush&step=13#M-0801)可直接打开第 13 档。主场景支持拖动旋转和滚轮缩放，按 F 飞入，按住 Shift 和方向键加速。

[完整验收报告](./checks/v26/验收报告.html)保留了 128 张原画局部、两版五档截图、旋转与停稳帧对照和六轮反向航线记录。解压第二十六版离线验收包后打开 index.html 可离线查看。第二十六版静态网页包可独立部署，两包分别校验了 1820 张图片和 3001 个网站文件。

### 飞行与画质

Spark 2.4.0 排序后只需上传实际使用的整行索引。Vite 构建时校验接口，保留显示纹理与 CPU 图像，复用备用数组。每行容纳 16384 个高斯索引。手机端让已入镜的两座山峰与岸线一同开始加载，模型预算保持不变。

在原有三维高斯上按投影尺度衔接山石和矿物设色。局部晶格保留石沿、断裂切面和短皴。过滤时综合两个方向的像素覆盖范围，过渡时补偿笔触对比。补树的叶簇在近距离收紧轮廓。正面 128 张截图与上版逐字节一致，背坡和超过原卷可辨范围的微观细节属于推演。

上版第 13 档比第 4 档柔和的 127 座山，极近景边缘对比均值从 13.12 变为 17.50，八像素间隔的明暗对比从 16.19 变为 19.98。两项指标逐座均提高。仍有 117 座的末档比本版第 4 档柔和。倍率变化会改变取景范围，这些指标无法衡量原画还原率。

### 本机全分辨率复验

两版均以 1200 × 780 视口、1560 × 1014 内部尺寸开启水流，给资源加载增加 350 毫秒延迟，交替运行生产构建。以下数据取网页实际提交绘制的间隔，含起飞第一帧。手机尺寸由 Chromium 模拟。

|航线|上版帧/秒|本版帧/秒|上版 P95 毫秒|本版 P95 毫秒|上版最长毫秒|本版最长毫秒|
|---|---:|---:|---:|---:|---:|---:|
|反向六轮|41.45|46.04|53|41|89|68|
|山地双向|46.93|50.07|43|37|80|53|
|瀑布|43.93|43.20|42|44|68|60|

反向六轮包含两轮山地测试中的反向段，再追加四轮。本版的最长间隔依次为 53、53、54、56、68、47 毫秒。833 帧均未降低分辨率，未检出所需山峰迟到。上一次验收的 116 毫秒为历史单次结果。本轮计时在手机端入镜山峰提前加载的补丁前完成，该调整仅针对窄屏，之后另测了桌面与手机宽度的移动和缩放。补丁后的生产构建还单独复跑了反向段，135 个绘制帧用时 3.008 秒，平均 44.88 帧/秒，最长间隔 60 毫秒。这一轮单列，未计入六轮对照。

四组单山图录和两组主场景各连续输入八帧，操作帧相对于停稳帧的整体边缘对比最低为 99.49%，单独比较九区时最低为 97.39%。三座山在细分延迟 350 毫秒下往返缩放 48 次，最低为 99.97%。已核对 133 处切换和 104 处直接飞入。

### 全站验收与复跑

验收机使用 NVIDIA GeForce RTX 2060。已复验 8 组鼠标和触摸手势、36 段高空总览、7 组视角切换、同机位跨入口对照、线程回退与 11 处瀑布。网页正播、倒放与触摸飞行通过。标称 30 秒的网页时间轴本次实测用时 31.20 秒。操作帧对比测量的是局部纹理的稳定性，不保证所有硬件上都能达到相同的显示帧率。

“千里江山图-第二十六版-静态网页.zip”可直接解压到静态服务器。将第二十六版工程增量包叠加到第十八版完整工程目录即可恢复累计工程。离线验收包可独立查看，网页本身不依赖截图。

在 4190 端口提供本版生产预览。把 QIANLI_REFERENCE_BUNDLE 指向第二十五版静态包解压目录。计时测试应与其他占用显卡的程序分开。下列命令的 all 可换为 timed、interaction、peaks、scene 或 report。pack.py 在临时目录独立构建，校对脚本内容，并解压到子目录实测。visual.py --full 要求所有回归数据齐备，再核对本地报告、图片和静态网页包。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v26/v25-bundle'
node checks/v26/accept.mjs all
python pack.py --fresh
python checks/v26/visual.py --full
python source_package.py --incremental
python verify-delivery.py --incremental
```

如需仅导出专项记录，可依次运行 node checks/v26/report.mjs --visual、node checks/v26/offline.mjs 和 python checks/v26/visual.py。专项结果不能替代全站验收，恢复完整报告时需重新运行 report 及后续打包命令。

## 第二十五版　山地高速飞行与中景皴纹

[打开 M-0801 第 4 档](http://127.0.0.1:4188/forms.html?angle=brush&step=4#M-0801)可在三维图录直接复现缩放位置。[主场景](http://127.0.0.1:4188/?item=M-0803&angle=back)可用滚轮推近，按 F 切换飞行，按住 Shift 和方向键或移动键加速。[交互验收报告](./checks/v25/验收报告.html)提供九区对照、按山峰和档位切换的截图、移动和停稳帧以及逐段飞行间隔。报告的截图需要保留 checks/v24 和 checks/v25 的相对目录，静态网页不依赖报告。

### 飞行与切换

高斯中心和透明度在第一组记录中。投影前先按中心做带余量的视野检查，保留树梢、水花及岩层位移所需的范围。确定无法进入画面的高斯直接跳过第二组记录的读取。连续飞行时根据浏览器实际回调间隔调整提交时刻，最多保留两次未完成的提交。显卡积压时逐步撤回提前量。仅在细分高斯的最大透明度都低于原有着色阈值时跳过整批细分任务。

窄屏飞行在原有预算内将邻峰提前纳入首轮排序。近岸地形和对应岩层排在远侧山脊之前。跳转到新机位时，若仍显示上一处地形，先准备新地形的排序，最多等 1.2 秒。动手改变镜头会结束等待。正常飞行途中不走这个跳转流程。

### 近观与原画

M-0801 第 4 档曾在两套笔触过渡时丢失石沿。本版用投影尺寸在远景设色、中景岩棱与近景细纹之间连续混合。三维皴纹沿山体坐标生成。128 张正面图与第二十四版逐字节相同。背坡、侧面和超出原画可辨范围的细节均属推演。

M-0801 第 4 档中央边缘对比在第二十三、二十四和二十五版分别为 10.15、9.45、14.84。整张截图九区均高于前两版。128 座山按 4、6、9、11、13 档共比较 640 对截图，各自同档指标均提高。127 座山的第 13 档仍比本版第 4 档柔和。不同倍率的取景范围会变化，边缘对比只能反映局部明暗变化，不能当作原画还原率。

### 本机复测

同一浏览器运行两版生产构建，开启动态水流，给资源加载增加 350 毫秒延迟。视口 1200 × 780，内部绘制尺寸 1560 × 1014，两版均未动态降采样。每条路线各执行两轮，顺序为旧、新、新、旧。帧率以网页实际提交绘制的帧数除以用时计算，含起飞第一帧。P95 和最长间隔单位为毫秒。结果受显卡、后台负载和启动状态影响。

|航线与版本|绘制帧数|帧/秒|P95|最长|超过 160 毫秒|
|---|---:|---:|---:|---:|---:|
|山地 · 第二十四版|490|40.69|56|90|0|
|山地 · 第二十五版|557|45.95|46|116|0|
|瀑布 · 第二十四版|464|38.32|47|103|0|
|瀑布 · 第二十五版|521|43.10|43|70|0|

常规山地测试在 1040 × 676 下为 53.55 帧/秒。桌面和手机宽度分别采集放大、缩小、平移与冲刺共 8 组画面，与各自同机位停稳帧比较，九区最低边缘对比为 98.99%。三座山在细分延迟 350 毫秒时各往返缩放 16 次，操作帧最低为同档停稳帧的 99.93%。手机宽度由 Chromium 模拟。测试覆盖 11 处瀑布、133 处近景切换、104 处直接飞入和 8 组操作。网页时间轴标称 30 秒，本次播放耗时 30.89 秒。

### 部署与复查

静态网页包“千里江山图-第二十五版-静态网页.zip”可独立部署。将“千里江山图-第二十五版-工程增量.zip”解压到第十八版完整工程上即可恢复累计工程。复查时在 4190 端口提供本版构建，参考目录指向解压后的第二十四版静态网页。计时测试与其他显卡测试分开运行。命令中的 all 可换为 speed、peaks、scene 或 report。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v25/v24-bundle'
node checks/v25/accept.mjs all
python pack.py --fresh
python source_package.py --incremental
python verify-delivery.py --incremental
```

## 第二十四版　近观浅青色山体与移动清晰度

打开 [M-0906 浅青色岩面](http://127.0.0.1:4188/forms.html?angle=macro#M-0906)或 [M-0201 背坡](http://127.0.0.1:4188/forms.html?angle=macro#M-0201)，可用滚轮和加减按钮查看岩层。主场景可从 [M-0803](http://127.0.0.1:4188/?item=M-0803&angle=back) 开始连续缩放，或从[亭下飞瀑](http://127.0.0.1:4188/?item=V-0402)按 F 飞入，用 Shift 加方向键加速。

[离线验收报告](./checks/v24/验收报告.html)提供 128 座山的分档对照、正面与推演背坡、移动和停稳时的同机位截图及逐帧航线计时。旧版图片复用 checks/v23/after-solo 与 checks/v23/after-orbit，移动对照保存在 checks/v24 的 before-motion 和 after-motion。查看时请保留目录关系。部署网页无需这些截图。

### 移动与缩放

主场景现在只使用一套与输出画布同尺寸的绘制缓冲。尺寸随窗口和像素密度变化，受原有约 320 万像素上限约束。速度不会降低内部分辨率。飞行时继续限制半透明边缘的绘制范围，并使用非阻塞同步标记控制提交节奏。480 毫秒的异常标记回收时间只用于避免失去响应，不是帧耗时目标。

山体笔触根据投影大小连续过渡。快速平移不再强制关闭近景细分。相同的山体集合只改变顺序时不再重建局部高斯。只要用到的源模型仍然在场景内，工作线程准备替换数据时保留已显示的细节。树、屋和船等小物件在等候新笔触时短暂保留旧笔触。窄屏飞行按镜头内实际采样点的覆盖情况给山体排序，避免画面两侧仍占较大面积的山坡被过早换回粗略模型。图录在视角大幅跳转后也检查绘制触发的异步排序，等待有效的前后关系再显示。

### 浅青色山石

细节来自三维高斯、局部岩层和三维着色。岩石采用相对相机附近原点的坐标计算微小位移，以减轻长卷远端高倍率下的精度损失。浅青色区域增加沿坡向断开的积墨、切面和亮色石沿。原有正面登记保持独立，背坡与原卷分辨率以外的细纹属推演。

将上版每座山第 13 档截图中央的 240 × 240 像素用 Sharp 缩至 1 × 1 像素，按缩略图色值选取浅青色样本。绿色通道至少为 142，比红色通道高至少 15，且与蓝色通道之差不低于 −5。按同一组山峰计算分档边缘对比与八像素间隔对比。清晰度指标不能代表原画还原率。

### 本机飞行压测

在 1200 × 780 视口下开启水流，额外延迟 350 毫秒加载资源。瀑布和山地各按旧版、新版、新版、旧版的顺序执行，每轮 2 段。时间取按下加速键至网页实际提交绘制的间隔，包含第一帧。表中的降采样帧仅统计因运动或显卡积压而缩小内部画布的帧。

|四段合计|绘制帧|降采样帧|P95 毫秒|最长毫秒|超过 160 毫秒|
|---|---:|---:|---:|---:|---:|
|上版瀑布|318|318|99|187|2|
|本版瀑布|305|0|79|153|0|
|上版山地|410|399|68|151|0|
|本版山地|248|0|91|135|0|

此次加压测试中，稳定清晰度使山地路线单位时间内提交的帧数下降。不同机器、后台负载和路线可能出现不同的停顿情况。移动图像测试单独执行，以免同步读图影响航线计时。移动帧与停稳帧按同一镜头、相同缩放对齐。另用延迟 350 毫秒的细分任务验证两座山的快速往返缩放。

### 部署和复验

「千里江山图-第二十四版-静态网页.zip」可独立部署。「千里江山图-第二十四版-工程增量.zip」用于叠加在第十八版完整工程的解压目录。工程增量累计收录后续版本的源代码和验收资料。

使用 4190 端口提供本版生产预览。将 QIANLI_REFERENCE_BUNDLE 指向解压后的第二十三版静态网页目录。下列复验命令从完整工程的根目录运行。将 all 换成 speed、peaks、scene、report 可单独运行航线与移动对照、山体、场景或报告检查。运行速度测试时请避免同时执行其他显卡任务。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v24/v23-bundle'
node checks/v24/accept.mjs all
python pack.py --fresh
python source_package.py --incremental
python verify-delivery.py --incremental
```

## 第二十三版　飞越瀑布与岩层近观

[亭下飞瀑](http://127.0.0.1:4188/?item=V-0402)可以用 M 切换动态，用 F 飞入，再按住 Shift 和 D 横向加速。打开 [M-0803 背坡](http://127.0.0.1:4188/?item=M-0803&angle=back)后，滚轮可连续推近。也可以在[单山图录](http://127.0.0.1:4188/forms.html?angle=macro#M-0803)里查看其他山峰。

[交互验收报告](./checks/v23/验收报告.html)可离线查看。主场景保留连续缩放的 15 个画面。山体全貌将原机位正面与推演背坡并排显示，部分山体还可切换到坡脚、山脊、侧面等视角。单山近观按 5 档对照两版截图。下方的逐帧图可以切换四条航段以及首轮和复跑。报告使用 checks/v23 下的 after、after-solo、after-orbit 和 checks/v22 下的 after-solo、after-orbit，保留相对目录即可。网页本身不依赖验收截图。

### 飞行负载

自由飞行通过 WebGL 2 同步标记检查已提交的绘制工作，每次轮询的超时参数为零。正常情况下最多保留两次尚未完成的提交，上一轮积压较重时在起飞前收紧至一次。如果浏览器长时间无法确认完成，180 毫秒后丢弃对应标记继续调度。此保护不保证每帧在 180 毫秒内完成。按投影和运动速度调整半透明高斯的边缘范围，高速平移时只保留一层较粗的矿物色。桌面端扩大起飞前的山体预取范围，仍遵守原有高斯总量预算。

高速系数超过 0.95、最近一次标记确认用时超过 62 毫秒时，本次冲刺会临时使用预分配的较小绘制缓冲。每边为原生采样的 80%，总量最多约 76 万像素。1200 × 780、像素比为 1 的加压测试内部尺寸为 960 × 624。减速后恢复，滚轮缩放和原地转向不会单独触发该策略。单山图录大角度切换预设时，等 Spark 为新方向排序后才提交新画面，手动拖动和连续旋转不等待。

本机在开启水流、1200 × 780 视口和资源额外延迟 350 毫秒的条件下，按第二十二版、第二十三版、第二十三版、第二十二版的顺序分别复测瀑布与山地路线。每次跑两个起点。统计从按键开始到网页提交绘制的各次间隔，保留首帧，跳过未绘制的动画回调。显示器实际呈现时间可能不同。

|四段合计|绘制帧数|P95 毫秒|最长毫秒|超过 160 毫秒|精细山体迟到帧数|
|---|---:|---:|---:|---:|---:|
|上版瀑布|238|172|266|14|24|
|本版瀑布|248|91|126|0|0|
|上版山地|279|119|172|2|7|
|本版山地|293|72|88|0|0|

上次验收记录的瀑布最长间隔为 281 毫秒。本轮现场重测上版的最长间隔为 266 毫秒。新版瀑布 248 帧、山地 287 帧启用了临时小缓冲。部分航段仍有低帧率。测试只代表本机，不能保证其他显卡或后台负载下的帧率。

### 山石与原卷

保留原有正面登记与三维高斯数量预算。工作线程按世界坐标给背坡相邻子高斯分配同一组斜向岩层，改变厚度方向的起伏和设色。近景着色器在三维格点之间做四面体线性插值，形成有转折的岩面，按投影尺度逐级加入断续积墨和亮色石沿。背坡、细小裂隙和矿物颗粒均为推演。局部灰度差能反映一定尺度上的对比变化，不能换算为原画还原度。

### 部署和复验

「千里江山图-第二十三版-静态网页.zip」可独立部署。「千里江山图-第二十三版-工程增量.zip」以第十八版完整工程为基底，包含之后的累计变更。完整工程中的旧版截图用于对照。重新测试时在 4190 端口提供本版生产构建，将 QIANLI_REFERENCE_BUNDLE 指向解压后的第二十二版静态网页目录，飞行压测时单独运行测试。

```powershell
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v23/v22-bundle'
node checks/v23/accept.mjs all
python pack.py --fresh
python source_package.py --incremental
python verify-delivery.py --incremental
```

也可将 all 替换成 speed、peaks、scene 或 report，分别运行航线、山体、场景或报告检查。需要显卡计时时，可在 checks/v14/rapid.mjs 的参数末尾加 --profile。正式速度对照关闭这项采样。

## 第二十二版　近观山石

进入[近景蓝峰的背坡](http://127.0.0.1:4188/?item=M-0803&angle=back)后用滚轮向前推近，也可以在[单山图录](http://127.0.0.1:4188/forms.html?angle=macro#M-0803)选择另一座山。M-0803 是连续缩放的复现机位。[逐档验收报告](./checks/v22/验收报告.html)保留两版截图和分档指标，请将报告与同目录的四个截图文件夹放在一起。

### 镜头与细分

镜头沿当前观察方向利用剩余的地形净空。观察中心在山体内部时，仍为岩面留出安全距离。单山图录在近看时根据模型包围盒在视线上的投影调整镜头距离，远景和原始正面构图保留原有设置。

stone.worker.js 根据投影尺寸与前后遮挡选择局部椭球，沿原有旋转轴在切平面与厚度方向生成 8、20 或 44 个小高斯。Spark 将子高斯与场景一并排序。仅当对应子高斯进入显示列表时，中心高斯才收缩并减少不透明度。原始记录与物件编号保持不变。每个视图最多增加 65,536 个高斯，窗口宽度小于 700 像素时上限为 28,672 个。高速平移时暂停细分，工作线程不可用时保留基础模型。

微小岩面、干笔和矿物颗粒是按原有几何与颜色推演的细节。近景着色使用随世界坐标固定的多尺度色层，距离越远，越细的笔触会逐渐淡出。原图没有记录的微观结构无法从单幅画中直接验证。

### 部署与复验

「千里江山图-第二十二版-静态网页.zip」可独立部署。第二十二版工程增量包含第十九至二十二版的改动，直接覆盖到一份解压后的第十八版完整工程。工程包内的历史截图供对照用，生成网页无需读取这些截图。

下列命令在完整工程中运行。先构建并启动本机 4190 端口预览，再在另一个终端执行。保留工程包中的旧版采样时，可以跳过旧版采集命令。重新采集时，将 QIANLI_REFERENCE_BUNDLE 设为第二十一版网页包解压后的目录，再执行带有 before 或 old 的测试。飞行性能测试应逐条运行。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v22/'
$env:QIANLI_BASELINE = 'checks/v21/after/'
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v22/v21-bundle'
node checks/v22/focus.mjs before orbit
node checks/v22/focus.mjs before solo
$env:QIANLI_REFERENCE_BUNDLE = $null
node checks/v22/dolly.mjs
node checks/v22/cells.mjs
node checks/v22/recovery.mjs
node checks/v22/focus.mjs after orbit
node checks/v22/focus.mjs after solo
node checks/v15/texture.mjs
node checks/v15/macro.mjs
node checks/v14/scan.mjs
node checks/v14/runs.mjs
node checks/v14/transitions.mjs
node checks/v14/same.mjs
node checks/v14/heights.mjs
node checks/v18/records.mjs
node checks/v18/fallback.mjs
node checks/v16/field.mjs
node checks/v15/nibs.mjs
python checks/v14/models.py
node clearance11.mjs
node zoom-sweep.mjs after
node gestures11.mjs
foreach ($name in 'old-pair','new-pair','new2-pair','old2-pair') {
    if ($name.StartsWith('old')) { $env:QIANLI_REFERENCE_BUNDLE = 'checks/v22/v21-bundle' }
    else { $env:QIANLI_REFERENCE_BUNDLE = $null }
    node checks/v14/rapid.mjs $name http://127.0.0.1:4190/ --water --stress
}
$env:QIANLI_REFERENCE_BUNDLE = $null
node checks/v14/rapid.mjs release http://127.0.0.1:4190/ --water
node checks/v14/rapid.mjs release-falls http://127.0.0.1:4190/ --water --stress --falls
$env:QIANLI_REFERENCE_BUNDLE = 'checks/v22/v21-bundle'
node checks/v14/rapid.mjs reference-falls http://127.0.0.1:4190/ --water --stress --falls
$env:QIANLI_REFERENCE_BUNDLE = $null
node checks/v14/rapid.mjs repeat-falls http://127.0.0.1:4190/ --water --stress --falls
node check.mjs
node checks/v22/report.mjs
node checks/v22/offline.mjs
python pack.py --fresh
python source_package.py --incremental
python verify-delivery.py --incremental
```

## 第二十一版　山色、飞瀑与卷边

转动鼠标时，旧版按镜头朝向混合后坡设色、山脚色带和雾色，同一座山会随着转向整片变色。本版按山体表面和山脊剖面区分原有正面与推演区域。鼠标转向仍会改变可见的表面、远近和半透明高斯的遮挡。原画模式保留正面登记。画心横向范围为 682 至 14244，纵向为 0 至 580。自由浏览保留山体背坡体积和取景留白。裁切只作用于显示，源文件保持完整。

快速飞行时优先显示当前视野需要的完整模型，按 Spark 每行 2048 个记录的对齐方式控制预测加载量，避免临时跨过 8388608 条记录引起大块显存扩容。已在排序时合并高速更新。普通像素密度的屏幕在冲刺时使用原生分辨率，减速后恢复额外采样。高分屏仍受原有总像素上限约束。

### 十一处飞瀑

[双层瀑布](http://127.0.0.1:4190/?item=V-0501)和[亭下飞瀑](http://127.0.0.1:4190/?item=V-0402)可用 M 切换动态，F 飞入。移动端点开「近观」切换「风、水与人物动态」。系统偏好减少动态时初始关闭。原卷正面、单件静态图录和关闭动态时保持静态。主场景沿用同一条 30 秒时间轴，进入自由浏览后按实时钟循环。

原画和原有瀑布模型提供水口与落点的参考。cascade20.py 逐股读取实际高斯，计算落差和位置。watercourse.js 为 28 股水束分别指定宽窄、偏向与转折。分段高度、湿岩、岩台、水雾和池面范围依据原画推演。十一处共有 28 个末端落点和 18 处中段接水位置。cascade.js 在六个原始图块加载时追加 43,008 颗定向高斯，使用原图块的排序与绘制。原有 93,720 颗瀑布高斯的索引保留。没有新增帧循环、视频或精灵层。

水纹用匀加速下落的时间计算相位，经过岩台后重新加速。每段沿用上一段的到达时刻。喷溅的水珠沿抛物线抬升回落，薄雾渐隐，破碎的涟漪由两组沿水面切向排列的高斯构成。参数是画面尺度下的艺术设定，未进行流体力学求解。远处的细小效果逐渐淡出。

[离线验收报告](./checks/v21/验收报告.html)含原卷局部、前后两版的瀑布、转向和卷边截图。报告中的三维链接使用本机 4188 端口，可用 npm run preview -- --port 4188 启动。网页验收自动化使用 4190 端口。

## 第十九版　近看山石与高速飞行

[磨坊后山背坡](http://127.0.0.1:4190/?item=M-0807&angle=back)可按 F 进入飞行，按住 Shift 加速。另可直接进入[极近景](http://127.0.0.1:4190/forms.html?angle=macro#M-0511)。[离线对照](./checks/v19/验收报告.html)可逐峰查看第十八版和第十九版的近景、极近景。M-0511 另有斜后方弯线的同机位大图。

本版为附近的岸线高斯预留两个小请求，避免相邻区段全部在等主队列时画面停住。快速平移期间在相同分辨率和同一批三维高斯上简化颜料采样，松开加速键后恢复细皴。水面仍按原来的时钟运算。窄暗线测试用于辅助检查，也会统计正常笔触，不能当成还原度。侧背面由各山峰的正面设色推演，登记正面按原取景单独保留。

静态网页压缩包解压后可直接用 HTTP 服务部署。工程增量包需覆盖到一份新解压的第十八版完整工程中，先解压旧工程，再将增量包解压到同一目录。原卷及 public 资源与第十八版相同。不要把工程增量包部署为网页。

### 复验第十九版

启动 4190 端口的构建预览。按下面的顺序执行，期间保持 dist 不变。第十八版的两档原始飞行记录保存在 checks/v19/before 开头的 JSON 文件中。若需重测旧版，可将旧静态包的 index.html 和 assets 解压到单独的目录，把 QIANLI_REFERENCE_BUNDLE 设为该目录，使用下方 rapid.mjs 命令，依次将 after、after-heavy 与 repeat-heavy 改为 before、before-heavy 与 before2-heavy。测新版前清除该变量。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v19/'
$env:QIANLI_BASELINE = 'checks/v18/after/'
node checks/v18/records.mjs
node checks/v18/fallback.mjs
node checks/v16/field.mjs
node checks/v15/nibs.mjs
python checks/v14/models.py
node checks/v17/targets.mjs after
node checks/v15/texture.mjs
node checks/v15/macro.mjs
node clearance11.mjs
node zoom-sweep.mjs after
node gestures11.mjs
node checks/v14/scan.mjs
node checks/v14/runs.mjs
node checks/v14/transitions.mjs
node checks/v14/same.mjs
node checks/v14/heights.mjs
node checks/v14/water.mjs
python checks/v19/lines.py
foreach ($trial in 'after','repeat') {
    node checks/v14/rapid.mjs $trial
    node checks/v14/rapid.mjs "$trial-heavy" http://127.0.0.1:4190/ --stress
}
node check.mjs
node checks/v18/report.mjs
node checks/v15/offline.mjs
```

执行 python pack.py 打包与复查独立网页。需要制作增量工程时，在项目目录保留第十八版工程压缩包，执行 python source_package.py --incremental。再执行 python verify-delivery.py --incremental 交叉核对两版工程、网页与本地 PLY 归档，程序会检查基础包的 SHA-256。去掉 --incremental 时生成或核对完整工程包。

## 第十八版　快速飞行与近景加载

从[磨坊后山背坡](http://127.0.0.1:4190/?item=M-0807&angle=back)进入，按 F 飞行。可在[逐峰复验](./checks/v18/验收报告.html)查看原画局部、正背坡、极近景和快速飞行的两档实测。背坡沿用第十七版根据正面推演的设色和山形，保留全部正面高斯的登记关系。

大块高斯数据在后台线程内合并、重排和拆分长笔触。桌面最多使用两个打包线程，窄屏或小于六个逻辑核心的设备使用一个。启动失败时自动在主线程完成打包。如果任务已转移内存，则重新取回所需数据。桌面自由飞行在起步前提前准备邻近山峰，预留的高斯数量和窄屏加载范围沿用上版。背坡着色前先检查视锥，保留浮雕和风动所需的边缘余量。

第十八版可直接使用第十七版的整个 public 目录。部署「千里江山图-第十八版-静态网页.zip」时保留 assets 中的模块脚本和文件名。建议允许同源 Worker。完整可复验工程保存在「千里江山图-第十八版-工程与原卷.zip」。

### 复验

在完整工程包中启动 4190 端口的构建预览。第十七版截图、打包数据摘要及两档旧版飞行记录已保留。性能测试请逐条运行，每档包含两条方向相反的路线。测试在起飞后对指定资源额外加延时，结果受显卡负载和缓存影响。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v18/'
$env:QIANLI_BASELINE = 'checks/v17/after/'
node checks/v18/records.mjs
node checks/v18/fallback.mjs
node checks/v16/field.mjs
node checks/v15/nibs.mjs
python checks/v14/models.py
node checks/v17/targets.mjs after
node checks/v15/texture.mjs
node checks/v15/macro.mjs
node clearance11.mjs
node zoom-sweep.mjs after
node gestures11.mjs
node checks/v14/scan.mjs
node checks/v14/runs.mjs
node checks/v14/transitions.mjs
node checks/v14/same.mjs
node checks/v14/heights.mjs
node checks/v14/water.mjs
foreach ($trial in 'after','repeat') {
    node checks/v14/rapid.mjs $trial
    node checks/v14/rapid.mjs "$trial-heavy" http://127.0.0.1:4190/ --stress
}
node check.mjs
node checks/v18/report.mjs
node checks/v15/offline.mjs
```

## 第十七版　十座山峰的设色与近景

在[磨坊后山](http://127.0.0.1:4190/forms.html?angle=back#M-0807)选择背坡设色中的版本，可原位比较第十五版、第十六版和第十七版。依次查看「坡脚」「极近」和「斜后」，也可打开[十峰与全卷的离线对照](./checks/v17/验收报告.html)。带「本轮」标记的山峰额外收录七组角度与局部。

本轮调色范围由上一版的对照结果确定，包含 0413、0507、0510、0603、0801、0807、0808、0902、1007 和 1008。每座山分别调整上坡、山腰和坡脚的明暗及色相，沿三维坡面起伏过渡。其余山峰沿用第十六版设色。侧背坡依照可见的正面推演，正面登记保持不变。全部 128 座山的极近景新增断续的皴纹、暗口和细亮边，随世界空间中每个像素覆盖的尺寸逐渐淡出。

本版发布包为「千里江山图-第十七版-静态网页.zip」和「千里江山图-第十七版-工程与原卷.zip」。第十七版复用完整的第十六版 public 目录，无需重新生成模型。

## 第十六版　依山设色

[打开背坡](http://127.0.0.1:4190/forms.html?angle=back#M-0803)，切换「第十五版」和「第十六版」可在当前角度比较两种背坡。正面沿用原卷登记。背面山形、皴纹与色层是艺术推演，原卷没有记录这些视角。

每座山用本山的正面高斯提取石青、石绿和赭色随高度与横向位置变化的规律。根据山脊的实际高度与坡长，在三维高斯中心计算着色与浅浮雕起伏。沿明暗交界处的坡面切线布置浓淡成对的短笔。近景和远景共用色层数据，贴山飞行和单山环看的画面都由 Spark 实时绘制。

本版静态部署包为「千里江山图-第十六版-静态网页.zip」。完整工程包为「千里江山图-第十六版-工程与原卷.zip」。运行前请确认 `public/strata16.gsz` 随模型一起复制。已有上一版完整模型时，可使用安装了 NumPy 的 Python 运行 `python strata16.py` 生成这个文件。

[逐峰验收报告](./checks/v16/验收报告.html)提供上一版与本版同角度对照、原卷局部、正背面、皴纹及极近景。

## 第十五版　背坡极近景

打开[山体极近景](http://127.0.0.1:4190/forms.html?angle=macro#M-0206)，用上一座、下一座切换山峰。点「皴纹」退回较远的观察位置，点「极近」回到同一处放大九次的位置。拖动可以绕山旋转，双指或滚轮可以继续缩放。

原画可见的正面沿用原有登记。背坡山石、皴法和色层为推演。长墨线按椭球长宽比分为三、五或七个高斯，保留基础数据，在运行时细化。近距离采样三维矿物色层，按投影像素对应的实际尺寸过滤过细的色点。完整数据与方法见[背坡验收报告](./checks/v15/验收报告.html)。

静态部署使用「千里江山图-第十五版-静态网页.zip」。可重建工程包为「千里江山图-第十五版-工程与原卷.zip」。早期独立 PLY 包保留基础高斯，网页着色与飞行时的分段细化需要在浏览器中查看。

## 第十七版复验

在完整工程包中复查时，先启动 4190 端口的构建预览。下面的命令会更新本版验收记录。第十六版的同机位截图及本版改动前另拍的十组多角度截图保留为对照基准。两组快速飞行测试应单独进行，避免其他渲染任务影响计时。

```powershell
$env:QIANLI_CHECK_DIR = 'checks/v17/'
$env:QIANLI_BASELINE = 'checks/v16/after/'
node checks/v16/field.mjs
node checks/v15/nibs.mjs
python checks/v14/models.py
node checks/v17/targets.mjs after
node checks/v15/texture.mjs
node checks/v16/palette.mjs
node checks/v16/switch.mjs
node checks/v15/macro.mjs
node clearance11.mjs
node zoom-sweep.mjs after
node gestures11.mjs
node checks/v14/scan.mjs
node checks/v14/runs.mjs
node checks/v14/transitions.mjs
node checks/v14/same.mjs
node checks/v14/heights.mjs
node checks/v14/water.mjs
node checks/v14/rapid.mjs repeat
node checks/v14/rapid.mjs after
node check.mjs
node checks/v15/report.mjs
node checks/v15/offline.mjs
```

## 第十四版　全卷俯览、瀑布与侧背坡

[全卷俯览](http://127.0.0.1:4190/?view=overview)在顶部显示整幅画心，拖动范围框选景，按 F 从当前所选位置飞入。按 Y 可随时开关全景。高空飞行会减弱雾化，爬升时尽量保留正在观察的山谷。

[背坡](http://127.0.0.1:4190/?item=M-0803&angle=back)与[山势对照](http://127.0.0.1:4190/forms.html?angle=back#M-0803)加入依据当地山色和坡面推演的岩片与疏林。[亭下飞瀑](http://127.0.0.1:4190/?item=V-0402)和[双层瀑布](http://127.0.0.1:4190/?item=V-0501)可用 M 切换水流。详情见[本轮说明](./v14-notes.md)与[离线验收报告](./checks/v14/验收报告.html)。

## 第十三版　飞行衔接、屋瓦与枝叶

请从[交互网页](http://127.0.0.1:4190/)或[屋檐近观](http://127.0.0.1:4190/?item=H-0704-04&study=close)进入。按 F 从近观切入飞行，WASD 移动，Q、E 升降，按住 Z 慢飞或 Shift 加速。离开物件后会恢复山体衔接和云气。按 V 控制云气，按 J 对照枝叶、屋瓦与舟船的三维细节。

第十三版调整环绕路径和飞行机位，增加山石长笔的分段、树皮与叶脉、瓦缘与船板细节。单件 PLY 保留基础模型，网页运行时按观察位置细化。[本轮说明](./v13-notes.md)和[离线验收报告](./checks/v13/验收报告.html)包含范围、原卷依据与复验方法。

## 第十二版　近观枝叶、屋瓦和舟船

打开[屋瓦](http://127.0.0.1:4190/?item=H-0704-04&study=close)、[松枝](http://127.0.0.1:4190/?item=T-0302-34&study=crown)、[双人小舟](http://127.0.0.1:4190/?item=B-0503&study=close)或[远岸篷舟](http://127.0.0.1:4190/?item=B-0607&study=close)。按 J，或在「近观」里切换「枝叶、屋瓦与舟船细节」。按 M 暂停动态，按 H 隐藏界面。J 控制近景高斯，V 控制谷中云气，L 控制近景地表。

从[主峰侧望](http://127.0.0.1:4190/?focus=side)或[主峰背坡](http://127.0.0.1:4190/?focus=peak)观察山脚随地势过渡的青绿和赭石。[近观对比](./checks/v12/close.jpg)与[山脚对比](./checks/v12/slopes.jpg)来自两版相同观察点、相同视野的浏览器截图。第十二版的细部高斯由网页按需生成。独立 PLY、原卷和基础场景继续保留，单件源文件本身不含这层运行时细节。详见[本轮说明与验证](./v12-notes.md)。

## 第十一版　缩放与云气

打开[主峰背面](http://127.0.0.1:4190/?focus=peak)，在环绕模式下用滚轮或双指反复缩放。[山体侧面](http://127.0.0.1:4190/?focus=side)可观察山脚石坡，[隔谷望山](http://127.0.0.1:4190/?focus=backrange)可按 V 或在「近观」切换山谷云气。

本版修复了放大时焦点山体突然切回简化模型的问题。近壁时改用镜头放大，遇到相邻山脊自动抬高视点。加入衔接山脚的岩台、谷间云气、贴近岩面可见的矿物颗粒与单件近观笔触。共享地形和渲染有更新，独立模型沿用第十版。详见[第十一版说明](./v11-notes.md)和[缩放复验](./checks/v11/zoom.jpg)、[近距离岩面](./checks/v11/rock.jpg)、[山谷对照](./checks/v11/valley.jpg)。

## 独立山体与笔墨近观

[进入山势对照](http://127.0.0.1:4190/forms.html#M-0801)可逐一查看 128 个独立山体。在「笔墨近观」选择[脊线](http://127.0.0.1:4190/forms.html?angle=crest#M-0801)、[皴纹](http://127.0.0.1:4190/forms.html?angle=brush#M-0801)或[坡脚](http://127.0.0.1:4190/forms.html?angle=foot#M-0801)，可拖动旋转和放大。侧面和背坡小图为第九、第十版网页实拍，主视窗加载当前三维高斯。另有[山势对照大图](./checks/v10/slope.jpg)和[近飞对照大图](./checks/v10/flight.jpg)。

第十版重新采样背坡，按每座山正面设色分布叠染石青、石绿和赭石，增加了沿山脊和沟谷转折的墨线、成组长短皴与坡脚灌丛。原有 6,734,149 个正面精细高斯逐字节保留。新增植被是对隐藏坡面的推演，不计入已判读的原画树木。见[第十版说明与核验](./v10-notes.md)。

## 历版记录

[全景同机位对照](./checks/v9/wide-valleys.jpg)展示侧望、背坡、近观三处全景变化。[山势对照](http://127.0.0.1:4190/forms.html#M-0801)可在 128 处山体间逐处切换，查看正面、左右侧、斜后、背坡、俯瞰、平望七个角度。拖动旋转，滚轮围绕指针缩放，右键或双指平移。环转可连续观察侧后轮廓，点击任一视角复位。「贴山飞行」进入全景。第九版的山势记录见 checks/v9。

第九版重建背坡、支脊、山肩和坡脚，保留山体正面 6,734,149 个精细高斯。逐个文件与第八版比对，正面数据完全一致。原卷没有描绘的部分按山体自身的轮廓和色带推演。见[第九版说明和复查方法](./v9-notes.md)。

第八版加入了水流、树梢、人物和舟船动态，重新设色 128 处山体的侧面与背坡，并修整 104 处物件周围的地表。见 [第八版说明](./v8-notes.md)、[近飞入口对照](http://127.0.0.1:4190/passages.html#T-0306-15)、[山背设色对照](http://127.0.0.1:4190/backs.html#M-0801)。自由探索中按 M 切换动态，按 L 切换岸坡精细度。展卷时动作跟随同一时间轴。

本阶段提供交互网页、原画依据和实现。等待网页确认后，再从同一相机时间轴输出竖屏短片并制作声音。网页审阅版无声。

## 第七版复看和近飞记录

[逐件复看 22 处](http://127.0.0.1:4190/review.html?pass=7#T-0147-04)可按旧编号核对本轮依据。扩大上下文后，4 处校正保留，4 处删除，3 处并入邻树，另有 11 处被遮挡或缺少可独立辨认的树干，继续默认隐藏。

打开工程内的「山林近飞-同机位对照.html」可在 7 个位置拖动分界线查看第六、七版网页实拍。图像均来自同一分辨率和相机参数，原画局部供辨位。进入[松林](http://127.0.0.1:4190/?item=T-0302-34&view=fly&angle=close)、[卷首崖边](http://127.0.0.1:4190/?item=T-0147-04&view=fly&angle=close)、[坡上院落](http://127.0.0.1:4190/?item=H-0704-04&view=fly&angle=close)或[渔舟](http://127.0.0.1:4190/?item=B-0503&view=fly&angle=close)近飞后，按 L 或在「近观」中勾选「近景地表精细化」。可在同一机位比较基础和精细地表。此开关只控制近处地表层，独立模型一直保留。

在保留的 2,219 个带树根坐标的物件中，1,458 个重新确定纵深。按原卷视线固定横纵位置，在邻近岸坡和独立山峰正面估算落点。与最近地表高斯中心相距超过 2 个场景单位的从 253 处降到 3 处。第 99 百分位从 63.08 降至 1.13。该指标使用基础地表，表示局部中心间距，不能直接换算成树根离地高度，也不能判断整株与山石之间有无相交。另检查了 85 栋屋舍、198 块石头。21 处额外补上根须、屋基或石脚，逐个回读高斯验证连接。

执行 `python -X utf8 verify-feet.py` 可检查精细层实际接触情况。检查 2,219 棵树和 85 栋房屋的底部，以及 198 块山石的下半部。逐件采样，2,502 件都至少有一个模型高斯中心落在邻近地表高斯三倍标准差的椭球内，包含基础层中心间距超过 2 个单位的 3 个树根。详见 checks/v7/feet.json，每件依次列出抽样最小中心间距和最小标准化距离。该检查只验证局部相接，不排除部分支脚悬空或模型之间相交。

## 从原卷复核

工程根目录的「近飞复查清单.csv」先列出本轮复看的 104 件，再按两个屏幕比例中较高的地表遮挡分数降序排列，附原卷框、落点间距和跳转链接。分数越高越建议查看实景，不能直接当作被遮挡的画面比例。没有单独测过落点的记录留空。执行 `python -X utf8 flight-register.py` 可重新生成此表。

[打开逐件复核页](http://127.0.0.1:4190/review.html)。进入后用左右方向键翻看，选择「净图」隐藏标记。「对照」中橙色虚线表示旧框，浅绿色实线表示本次判断，树木还标出根部和估计冠顶。点击「下载明细」可按旧编号检查处理结果。补录与原待辨分栏计数。静态站点内从图录页底部进入。

| 第五版待辨来源 | 校正保留 | 删除 | 合并 | 改类 | 仍待辨 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1,209 棵墨线候选 | 830 | 352 | 22 | 0 | 5 |
| 另 20 处原树木标记 | 4 | 9 | 1 | 0 | 6 |
| 3 条疑似舟船 | 2 | 1 | 0 | 0 | 0 |
| 8 位舟中人物 | 8 | 0 | 0 | 0 | 0 |
| 1 处疑似桥梁 | 0 | 0 | 0 | 1 | 0 |
| 1,241 件合计 | 844 | 362 | 23 | 1 | 11 |

- [第八段 Q-0802](http://127.0.0.1:4190/review.html#Q-0802)下方是连续岸坡。屋顶和立柱按四栋村舍重建，保留旧编号到新组 H-0880 的对应关系。
- [B-0203](http://127.0.0.1:4190/review.html#B-0203)处墨点沿远岸延续，删除舟体。[B-0503](http://127.0.0.1:4190/folio.html?solo#B-0503)补上两人，[B-0607](http://127.0.0.1:4190/folio.html?solo#B-0607)增加船篷。
- 共补录 571 棵树、10 位船上人物及 4 栋村舍。含上面改类产生的 4 栋。仍待辨的 11 处均为树木。模型包单独分目录，网页默认关闭。进入单个待辨物件链接会临时显示。
- 原作和重建的差异包括遮挡处、极小轮廓和一处墨点究竟对应几株树等。判读是基于该扫描件的建模决定，无法替代博物馆考证。删除和合并只操作独立高斯及当前图录，原卷和其原始取色地形均未改写。

## 六类物件与近景飞行

可直接在浏览器打开工程内的「六类物件-近景对照.html」，逐项对照七个样本的原卷局部、正背面与飞行截图。对照页离线可看，跳转三维页面需要本机 4190 端口运行预览。

交互版先看[右岸密林](http://127.0.0.1:4190/folio.html?objects&solo#T-0105)。点击「逐棵查看」进入同一片林的单株列表，点「下一棵」顺着画卷从右向左切换。选择「原卷标注」可核对框位，红点对应树根估计位置，虚线表示树根到树冠的横向偏移。正、侧、背面和自由环绕使用同一组高斯。选择「近飞」进入实景，按住 Z 配合 WASD 细移。主站「近观」里可以切换待辨树木。

| 类别 | 单件 | 可辨 | 待辨 | 示例 |
| --- | ---: | ---: | ---: | --- |
| 树木 | 2,281 | 2,270 | 11 | [松林](http://127.0.0.1:4190/folio.html?solo#T-0302) · [单株近飞](http://127.0.0.1:4190/?item=T-0105-16&view=fly&angle=close) |
| 房屋 | 172 | 172 | 0 | [山中院落](http://127.0.0.1:4190/folio.html?solo#H-0301) |
| 石头 | 252 | 252 | 0 | [临水碎石](http://127.0.0.1:4190/folio.html?solo#K-0606) |
| 舟船 | 58 | 58 | 0 | [扳罾渔舟](http://127.0.0.1:4190/?item=B-0601&view=fly&angle=close) |
| 人物 | 69 | 69 | 0 | [舟首渔人](http://127.0.0.1:4190/?item=P-0601&view=fly&angle=close) |
| 桥梁 | 8 | 8 | 0 | [长桥](http://127.0.0.1:4190/?item=Q-0401&view=fly&angle=close) |
| 合计 | 2,840 | 2,829 | 11 | 群组不重复计数 |

六类共 2,840 个单件，其中 2,829 件有可辨的原卷依据。切换筛选「单件 · 排除待辨」即可隐藏待辨树木。高斯主干按可见下段和分枝位置建模。近景按相机与每组物件包围盒的距离切换精度，优先保留眼前细枝和选中物件。

树冠按根部位置、树高和倾斜度分枝，岩石使用卷面局部颜色与不规则岩层，房屋带屋脊、瓦垄、格窗和立柱。飞行中靠近物件时切换到完整高斯。每件均有独立编号、局部包围盒和可单独载入的高斯范围。网页按位置和群组分文件，合看和单件查看共用高斯。原画对照层、共享地表中的原笔迹和场景模型有重叠，近距离可能见到残影。人物面部、细枝、屋檐等在极近距离仍可能发软。

执行 `python -X utf8 pack-objects.py` 导出六类 PLY。包内每个单件一份，人物从所属舟船、楼阁从所属桥体扣除，支持整体导入时分件调整。按 positions.json 记录的 translation 平移，坐标系为 Y 向上。若只要可辨件可直接导入该目录。全卷网页另保留原先 128 个山峰编号和其他类别。

## 128 处山峰

从「近观」进入[山峰图录](http://127.0.0.1:4190/mountains.html)。每行依次显示原卷裁切、单件正面、推演背坡。后两张缩略图来自实际 Spark 视窗。点击后加载真实高斯，可拖动旋转、滚轮或双指缩放，使用固定的正面、侧面、背坡机位，也可在 128 处之间翻页。以群山主峰为例，可查看[原画位置](http://127.0.0.1:4190/folio.html?mountains#M-0801)、[三维背坡](http://127.0.0.1:4190/folio.html?mountains&solo&angle=back#M-0801)或[贴山飞行](http://127.0.0.1:4190/?item=M-0801&view=fly&angle=close)。

128 个编号各有独立的三维高斯模型、离远时使用的简化模型、局部坐标原点和包围盒。其中 114 处为单峰或单条山岭，另 14 处按原标注保留为双峰或群山组合。峰数沿用原图录的观察范围。正面色彩来自原卷，山顶线由分段标定生成。侧面、进深、底部和背坡依据画面推演。各山在全景中与连续地形衔接，近景存在交叠，个别模型的正面仍带相邻山峰、树木或建筑笔迹。近距离环绕会显出山脚的边缘和局部形变。

独立查看直接加载 public/atlas/peakNNNN.gsp。全景按相机与山体的距离调度 peakNNNN 和 ridgeNNNN 两档。封面与正交视图只调入邻近模型的正面部分，避免推演背坡重叠在正面笔迹上。新的导航高度图同时考虑独立山体、共享山脚和原有岸线，升降间距按地形控制。全部 128 个物件另可用 pack-summits.py 导出为局部坐标的 3DGS PLY，positions.json 给出场景平移量。PLY 保留高斯和取色，网页专属着色器需在本项目中查看。

## 原卷图录

网页左上方的「图录」打开 [全卷物件索引](http://127.0.0.1:4190/folio.html)。拖动原卷或下方缩略卷定位，滚轮或双指缩放。点击小圆标或右侧列表选择物件，方向键逐项查看。可切换六景、十八类和建模状态，或按名称、编号检索。右侧「导出全卷」下载完整 CSV。为减少遮挡，距离很近的圆标会自动合并显示，放大画面后再点选。

- [江上长桥](http://127.0.0.1:4190/folio.html#Q-0401)含四处可另看的亭阁。[扳罾渔舟](http://127.0.0.1:4190/folio.html?solo#B-0601)下可另看挑杆与网、两位渔人和船桨。点子件信息中的「查看所属物件」返回整件。
- [立式水轮](http://127.0.0.1:4190/folio.html?solo#L-0801)可单件旋转，也可[回到溪上磨坊](http://127.0.0.1:4190/?item=L-0801)查看上下层关系。原图可见的立轮和楼上陈设作为定位依据，轮叶数、传动细部及遮挡结构为推演。水磨的辨识亦参考[宋代建筑资料](https://www.sohu.com/a/209349353_660430)。
- 道路、水道等「仅定位」项点「原位对照」进入全景正交视图。它们的海拔来自共享地形，未做独立切割。可以切换环绕或飞行检查周边。

清单覆盖画心十二个观察窗口。每两个窗口合并为一个网页检索分区，沿用六景标题，便于导航。编号由类别字母、两位分段号、两位段内序号构成。四角框是依据原卷勾定的检视范围，取色为框内的中位色。尺寸与朝向是建模参数，场景单位没有现实长度标定。分段标定存在近似误差，水面细舟、人物及树木局部的位姿尤其需要逐件复核。

本版有 3,283 条记录，含 3,008 个单件、213 个群组和 62 个区段。3,185 条可独立环看，98 条仅供定位。六类目标物件均有模型，其中 182 条为群组，2,840 条为单件。子件编号追加两位序号。群组与子件重叠，不能把高斯数相加。

原卷图像仅在独立图录页展示。单件环看从场景二进制文件中按起始位置与数量提取高斯，用同一套 Three.js、Spark、GLSL 渲染。全景正交对照及封面保留原有高斯地表的笔迹，省去重复覆盖的新增近景组件。全景其他机位依空间调入这些组件。

## 近观

点左上角「近观」，可直接进入[主峰山背](http://127.0.0.1:4190/?focus=peak)、[烟柳拂岸](http://127.0.0.1:4190/?focus=grove)、[桥亭重檐](http://127.0.0.1:4190/?focus=eaves)、[系舟江畔](http://127.0.0.1:4190/?focus=cabin)、[水村人家](http://127.0.0.1:4190/?focus=village)或[渔舟撒网](http://127.0.0.1:4190/?focus=fisher)。拖动环绕，按 F 切入飞行，按住 Z 慢行。相机接近地表时会自动抬升。屋檐、树木、舟船没有独立的碰撞体。

独立文件「近观对照.html」保留初版与第二版的十对同机位网页截图和当时的六窗误差记录，可直接用浏览器打开。第三版和本版的对照数据分别见 checks/base3/compare.json 和 checks/compare.json。原图和对照截图不参加主网页的三维渲染。

## 查看

- [卷首](http://127.0.0.1:4190/) 用主峰作封面。按空格从第一景开始。双左箭头倒放，拖动时间条可任意定位。
- [从画心右端开始对照](http://127.0.0.1:4190/?view=raw) 关闭艺术调色，采用正交投影。下方滑条从画心右端走到左端。拖动画面平移，滚轮缩放。点击「原色对照」退出。
- [桥亭环绕](http://127.0.0.1:4190/?view=orbit&t=7.2) 可以直接看到桥柱、桥下舟、岸边篷船和柳树。拖动可接管相机，按 O 切换自动旋转，双指捏合或滚轮推拉。
- [主峰飞行](http://127.0.0.1:4190/?view=fly&t=18.6) 拖动转向。WASD 移动，Q 下降，E 上升，Shift 加速。触屏有摇杆和升降键。
- 数字 1–6 选景，F 进入或退出飞行，R 回到封面，H 隐藏界面，G 隐藏全部场景高斯，只余背景色和网页控件。

## 部署

解压本版静态网页包，将解压目录作为静态站点根目录或子目录并以 HTTP(S) 访问，URL 末尾保留斜杠。可以用 Python 在解压目录运行 `python -m http.server 4190 --bind 127.0.0.1`。WebGL 2 和浏览器图形加速是必需条件，直接双击 HTML 会受浏览器的本地文件限制。站点内含运行库、题字字体子集、授权文件和 36 个区块的高斯数据，无需外网或 API。请按普通二进制文件提供 .gsp，应用在浏览器内部解压。

## 空间和精度

- 依据[北京故宫博物院藏品说明](https://www.dpm.org.cn/collection/paint/228354.html)和[39,974 × 1,600 全卷](https://commons.wikimedia.org/wiki/File:Wang_Ximeng._A_Thousand_Li_of_Rivers_and_Mountains._%28Complete%2C_51%2C3x1191%2C5_cm%29._1113._Palace_museum%2C_Beijing.jpg)。核对装裱、题字、画心和卷后跋文，三维主体取画心。原文件在 reference/scroll.jpg。
- 本作依据单幅画的人工标定与程序化建模。山脊、水岸来自分段勾定。溪岸村舍、桥亭、树木、舟船和人物有独立三维结构。原画未呈现的山背和房屋背面均为推演，未对每一株远树和每一栋房屋单独建模。靠得极近、掠过陡峭轮廓或钻入建筑时，局部仍会变软、拉伸或露出接缝。
- 独立山峰 22,632,901 个精细高斯，加上原卷正面与水岸 9,319,137 个、精细地形 6,209,039 个、远空与水面补充 879,503 个、其他独立景物 26,785,829 个、山脚衔接与云气 2,238,725 个，基础场景合计 68,065,134 个。第十二版按需生成的近观高斯另计。另有 8,423,599 个远景简化高斯。按相机和目标位置动态调入。所有高斯的三轴尺度均经检查且非零。Spark 2.4.0 负责高斯排序与泼溅，Three.js 控制相机与绘制。GLSL 在高斯投影内恢复空间坐标，加入细密岩纹和波纹。全屏通道仅作显色与合成。
- 近景地表是替换层。全卷 36 个区块合计把 2,157,454 个长轴高斯细分成 5,206,764 个较小的定向高斯，再把卷首 T-0147 局部的 9,261 个替换为 21,888 个重新计算曲面方向和尺度的高斯。这些差量文件不计入上面的基础总数。按需加载时不会将同一区块的新旧地表叠放。
- 第七版对 2,705 个树木、房屋、山石单件按横屏和竖屏分别评分。两种比例下各有 101 个物件的地表遮挡分数高于 0.52，合并去重共 104 个。第八版逐件重算局部坡面并扩大机位搜索范围，详见近飞入口对照页和近飞复查清单。
- 「原色对照」采用三维高斯正交渲染。928 × 580 视窗与六处 2,560 × 1,600 原卷局部缩小图相比，8 位 RGB 每通道平均绝对误差为 3.27，第七版为 3.29。六处误差各自为 2.95 至 3.69。局部高反差结构有偏移。该结果只度量六处正面投影，无法验证三维真实性、单件模型或背面。
- 网页使用单一时间函数 `timeline.js`。六个镜头按时间选景剪辑，展卷模式可以手动倒放。对照和飞行模式可以看镜头之间的区域。

## 工程与验证

1. 在含 package.json 的目录安装依赖后，执行 `npm run build` 和 `npm run preview`。已含预计算的 public/atlas，常规构建无需重算。项目内也可复用上级 GaussianSplatting 的依赖。
2. 重算需要 Python 3.12、NumPy、SciPy、Pillow 和 reference/scroll.jpg。完整重建顺序为 `python -X utf8 peaks.py`、`python -X utf8 valleys.py`、`python -X utf8 probes.py`、`python -X utf8 bake.py`、`python -X utf8 populate.py`、`node folio.mjs`、`python -X utf8 verify-register.py`，最后重新构建网页。summits.py 和 ridges.py 保存标定线，peaks.py 构建独立山峰，relief.py 构建共享地形和衔接，floorplan.py 合并导航数据，craft.py、rivercraft.py 和 grove.py 生成建筑、船和植被。若换用另一张扫描图，需重新生成 reference/colors.npy 并重标坐标。
3. 使用 Playwright Chromium 执行 `node check.mjs` 验证完整 30 秒连续播放、倒放、目录、时间条、画心两端、视差、环绕、键盘飞行、模拟触屏升降和横竖屏布局。检查结果保存在 checks/results.json。浏览器测试是本机 GPU 上的 Chromium 桌面和触屏模拟，尚未在实体手机上测帧率。执行 `node compare.mjs` 生成六窗误差记录 checks/compare.json。执行 `node look.mjs` 抽查多角度画面。
4. 执行 `node flight-test.mjs` 检查六处近观、Z 慢行及触屏操作。`node details.mjs after` 抽取新版机位，`node compare-page.mjs` 核对两版机位并重建对照页，`node proof-test.mjs` 核验十组对照和下潜时的最低高度。
5. 执行 `python -X utf8 pack.py` 生成静态部署包并在独立 HTTP 子路径核验六个入口。请按二进制文件提供 .gsz 与 .gsp，应用会自行解压。片名使用 Ma Shan Zheng 子集，授权和来源见 public/ 中的 txt 文件。

### 图录重建与验收

原卷标框保存在 surveys.py。修改后依次执行 `python -X utf8 populate.py`、`node folio.mjs`、`python -X utf8 verify-register.py`、`npm run build`。若缺少地表缓存，先完整执行一次 bake.py。register.py 生成 public/register/items.json 和 items.csv，components.json 为建模过程的原始组件索引。figures.py 与 landmarks.py 分别生成人物和新增景物。folio.mjs 生成缩略图与高清分片。类别与件数统计、模型范围及投影偏差检查见 checks/register.json。校验只会提示明显偏离标框的模型中心，不能验证形状或推演背面。

预览运行时执行 `node folio-test.mjs` 验证检索、切换、独立高斯数、原位跳转及模拟触屏。执行 `node turn10.mjs` 逐峰检查并生成正背面和侧面缩略图到 public/register/peaks 与 public/register/v10-turn，接着运行 `npm run build` 更新发布目录。执行 `node mountains-test.mjs` 验证总览检索、直接打开背坡、连续切换、手机入口和六处飞行离地间距。执行 `node summit-preview.mjs` 记录固定视角。网页和工程包分别由 pack.py 和 source_package.py 输出。网页包解压后应完整保留 register 文件夹。

### 单件数据和检查

- stems.txt 和 stems-west.txt 逐行记录每组树木的相对树根横纵坐标、树高和可选冠心偏移。groups.txt 记录院落、石块和人物的局部框。banks.txt 限定补录树木的原画窗口，shores.txt 记录增补山石。measure.py 负责成组与坐标折算。每次修改标注后需要重新生成缩略图与数据。
- populate.py 在生成基础场景后自动保存 checks/base4 中间缓存并执行 objects.py。后者按部件范围重新采样细长笔画，生成 botany.py 的树冠和石体、细化人物、导出精细和简化两套文件。需完整运行一次 populate.py 后才能独立重跑 objects.py。工程压缩包已含运行所需的最终数据，不含中间缓存。
- `python -X utf8 verify-objects.py` 核验三维秩、群组与子件范围、树干下段覆盖及远景数据。checks/six.json 的根部距离仅检查新增高斯是否覆盖所标位置，不评估原画判读准确度。执行 `node objects-test.mjs` 验证逐棵按钮、状态筛选、六类环看与近飞以及模拟手机页面。检查记录和网页截屏在 checks/small 中。六类 PLY 的回读结果见 checks/six-ply.json。

执行 `node proof-six.mjs` 可用上述测试的截图重建对照页。重新生成后可在本地浏览器直接打开 HTML。

### 第六、七版复核数据和重建

v5-pending.json 固定了前版 1,241 条单件标记。banks.txt 给出十二段的观察区域。trunk-review.txt 逐区列出原候选结论和新增点，顺序对应同一组内的编号升序。k 表示复核保留，d 表示重复段，b 表示侧枝，s 表示其他地貌笔迹，f 表示建筑或设施，u 表示遮挡待辨。竖线右侧记录根部、树高及偏移，+ 表示另见树干。review_records.py 依据原图下干明暗微调横坐标，处理邻段落点重合及其余 32 条标记。若与旧组重合，优先保留已标记的树。每个判断的依据类别、前后框位和跳转编号见 public/register/review.csv。少数过小或遮叠的树干可能仍然误判或漏计。

复核底图在 checks/v6。一个区块对应 banks.txt 的一处，三色圆点从右至左对应旧编号，浅蓝十字为邻近标记。weak0、weak30 记录第二轮放大核对时的 57 处局部，最新结论以复核表为准。完成上面的重建后，依次执行 `python -X utf8 verify-review.py` 和 `node review-test.mjs` 检查旧编号、独立数据、复核页面与跳转。复核测试输出见 checks/v6-proof.json 和 checks/v6-visual.json。发布包可用 `python -X utf8 verify-delivery.py` 交叉验证。

第七版的 22 处局部底图见 checks/v7/full0.jpg、full1.jpg，复看结论见 second_read.py。objects.py 自动调用 contact.py 重新估计落点，随后生成 shore_detail.py 的岸坡细分、ledge.py 的卷首局部坡面和 sightlines.py 的近飞初始视角。重建完成后执行 `python -X utf8 verify-contact.py`。anchors.json 记录各件的原高度、调整结果和所属地表，contacts.json 记录高斯接触、延伸结构与区块校验。ledge.json 记录重算坡面的投影残差和邻树间距。sight.json 按物件存放两种屏幕比例下的视线评分，内层数组顺序为调整前、后。

预览运行时执行 `node focus-test.mjs` 核对 22 件桌面和模拟触屏页面，验证近飞时切换地表前后相机位置一致。执行 `node proof-contact.mjs` 从 checks/v7 内已有截图生成离线对照页，执行 `node contact-page-test.mjs` 检查两个离线页面。要重新拍摄第六版和第七版同机位截图，需要将另存的第六版静态站点放入 checks/base6/site，运行 `python -X utf8 pair_server.py`。工程包保留对照用截图和相机记录，未重复打包旧站。
