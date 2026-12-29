# 第九版 · 山势对照

本文记录当时的第九版。当前站点已更新到第十版，重建顺序和检查方法见 [第十版说明](./v10-notes.md)。对照页小图与近飞入口实拍已更新，历史截图保留在 checks/v9。

## 建议先看的三处

- [群山主峰 M-0801](http://127.0.0.1:4190/forms.html#M-0801) 先看斜后，再点右侧。对照两版山肩与下方的支脊。点「贴山飞行」从背坡接近山顶。
- [M-1207](http://127.0.0.1:4190/forms.html#M-1207) 从右侧观察次峰和鞍部起伏，再切俯瞰查看山脚走向。
- [隔江远山 M-0208](http://127.0.0.1:4190/forms.html#M-0208) 这段低山横向跨度较大。对比平望和右侧，可以观察俯角如何改变轮廓。

选择框和左右箭头可逐山切换。对照页大画面直接加载与主场景相同的独立高斯文件，点击「环转」即可围绕模型旋转。滚轮定位到指针附近，按右键或 Shift 拖动可横移。触屏使用单指拖转、双指推拉和平移。点预设视角复位。小图只用作旧版、新版和原卷的参考，不参与场景渲染。

[全景同机位对照](./checks/v9/wide-valleys.jpg)使用第八版和第九版网站的真实渲染。左列第八版，右列第九版。三组镜头分别为[群山侧望](http://127.0.0.1:4190/?focus=side)、[主峰背坡](http://127.0.0.1:4190/?focus=peak)和[峭壁近观](http://127.0.0.1:4190/?focus=rock)。两版的相机位置、目标、视野跨度与方位角逐项相同，记录见 checks/v9/v8-poses.json 和 v9-poses.json。用 `node valleys.mjs http://127.0.0.1:4190/ v9 side peak rock` 更新当前版本记录，再运行 `node valley-proof.mjs` 核对机位并生成大图。

## 建模依据

山体沿用图录的 128 个编号，其中有 14 组双峰或群山。第九版测量每个模型的峰顶线、山脚线、局部高差和峰间鞍部，沿 19 个采样位置提取正面青绿色变化。根据这些信息延伸背坡脊线，并在每个背坡生成不同的沟谷、侧脊和下部坡脚。25 个编号另调进深、山肩和侧向偏移，名单见 mountain_form.py。背坡高度限制在原画轮廓下方，曲面底部在边界接合。脚下共享地表和导航高度场随之重算。正面保留第八版位置、取色、协方差和透明度。

自由环绕时，山间连续地形和独立高斯山峰分别处理。valleys.py 按横向位置和高程统计正面矿物色，生成 256 × 12 个 RGB 颜色样本，保存在 mineral.json。渲染器依镜头朝向、距离和坡面位置调整山间地形的混色，减轻侧面可见的长条赭色。这个调整不作用在正交原色对照、独立山峰和六类单件近飞入口。三维山体仍由高斯组成。色带只供着色器取色。

精细山体共有 19,608,678 个高斯，其中正面 6,734,149 个。另有远景山体 1,746,843 个。检查文件记录逐峰比较、背坡变化、底面接缝、采样轴长等。隐蔽的山脚和主峰后方没有另一幅原画可以验证。模型独立展示时会露出底面、局部相邻景物的笔触和长岭边缘。贴近陡坡或从掠射角度看仍可能看到局部涂抹、相交和拉伸，远山的清晰度受原卷像素和设色限制。单件视窗的光学缩放不影响自由飞行的实际距离。

## 复核与重建

1. 工程包包含运行数据和原卷。依赖安装和完整场景重建见 README.md。只更新山体时，依次运行 `python -X utf8 peaks.py`、`python -X utf8 valleys.py`、`python -X utf8 update-mountains.py`、`python -X utf8 verify-form.py`、`python -X utf8 verify-register.py`、`python -X utf8 bake.py`。第八版正面校验值保存在 v8-forms.json，工程不重复打包旧站。
2. 依次运行 `python -X utf8 terrace.py`、`python -X utf8 sightlines.py`、`python -X utf8 verify-feet.py` 和 `python -X utf8 flight-register.py`，再构建网页。旧版的六类独立物件和动作范围保持不变。精细地表模式下，2,705 个物件横竖屏初始视线的地形评分都不超过 0.52。104 处重点入口重新实拍，横屏平均 0.018，竖屏平均 0.017。2,502 个模型的局部接触抽样通过。视线分数只描述指定入口，不是遮挡面积。模型相交、局部贴合与移动后的遮挡需分别判断。
3. 构建并在 4190 端口预览。运行 `node turn-proof.mjs after`、`node panorama9.mjs after` 和 `node backproof.mjs` 更新山峰实拍、成组对照和历史设色索引。运行 `node pass8-test.mjs after` 和 `node passages.mjs` 更新 104 处横屏入口。复用 checks/v8 中的近飞检查路径，第七版是初始样本，第九版是当前结果。第八版两套山体参考缩略图在 public/register/v8-side 和 v8-back。两版机位朝向相同，画幅按各自轮廓独立适配，勿直接用像素宽度推算比例。
4. 重新构建并预览，运行 `node forms-test.mjs`、`node mountains-test.mjs`、`node inspection-test.mjs`、`node check.mjs`、`node compare.mjs`、`node flight-test.mjs` 和 `node motion-test.mjs`。手机为 Chromium 触屏模拟。checks/v9/geometry.json 记录 128 处几何校验，turns.json 记录 384 个三维视图，inspection.json 记录新页面检查。after0.jpg、after32.jpg、after64.jpg、after96.jpg 每组左图第八版、右图第九版。
5. Python 脚本 pack-summits.py 导出 128 个独立的 3DGS PLY 和坐标表。运行 pack.py 生成静态网页包并在临时子目录试部署。运行 verify-v8.py、source_package.py 和 verify-delivery.py 检查并打包。静态站点不需要外部接口。
