// Offline, self-contained handoff. No image data is checked into Git.
import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = process.env.QIANLI_CHECK_DIR || "checks/v39/";
const read = (t) => JSON.parse(fs.readFileSync(root + t + ".json", "utf8"));
const test = read("verified"),
  s = test.summary,
  c = test.contact,
  pressure = test.benchmark,
  flights = test.results;
const pages = [],
  images = {};
const after = "review/",
  before = "../v38/review/";
async function pair(
  title,
  a,
  b,
  note,
  l = "第三十八版",
  r = "第三十九版",
  crop = null,
) {
  let width;
  const src = async (f) => {
    const key = f + (crop ? "-far-sample" : "");
    if (images[key]) return key;
    const q = sharp(root + f);
    const meta = await q.metadata();
    if (width) assert.equal(meta.width, width);
    else width = meta.width;
    const bytes = crop
      ? await q
          .extract(crop)
          .resize({ width: crop.width * 3, kernel: sharp.kernel.nearest })
          .png()
          .toBuffer()
      : f.endsWith(".png")
        ? await q.jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer()
        : fs.readFileSync(root + f);
    images[key] =
      "data:image/" +
      (crop ? "png" : "jpeg") +
      ";base64," +
      bytes.toString("base64");
    return key;
  };
  pages.push([title, await src(a), await src(b), l, r, note]);
}
const controls = {
  cutD: "岩台极近景",
  cutC: "岩脚过渡",
  cutB: "岩台转折",
  cutA: "浅赭外沿",
  ridgeA: "远峰左脊",
  ridgeB: "远峰右脊",
};
for (const [id, title] of Object.entries(controls)) {
  const file = id + ".png";
  await pair(
    title,
    before + file,
    after + file,
    "相机实际移近到该位置，画布为 1430 × 936。细节测量使用原始无损画面，报告中的近景以高质量 JPEG 展示。",
  );
}
await pair(
  "右上远峰 · 原像素放大",
  before + "back-180.jpg",
  after + "back-180.jpg",
  "相同区域按像素放大三倍，观察峰顶下方斜向的明暗交替。",
  "第三十八版",
  "第三十九版",
  { left: 1212, top: 203, width: 216, height: 211 },
);
for (const [id, name] of Object.entries({
  "back-180": "背坡全景",
  "start-0": "首页正面",
  "crest-166": "山脊 · 166°",
  "back2-193": "背坡 · 193°",
  "slant-138": "山腰 · 138°",
  "west-90": "侧望 · 90°",
  "east--70": "东坡 · −70°",
  "tilt-35": "斜前方 · 35°",
  "H-0806-135": "H-0806 山居",
  "H-0703-165": "H-0703 山居",
  "H-0408-150": "H-0408 山居",
  "H-0807-01-159": "H-0807 山居",
  "H-0805-145": "H-0805 山居",
})) {
  const file = id + (id === "start-0" ? ".png" : ".jpg");
  await pair(
    name,
    before + file,
    after + file,
    "对照同一观察角度的矿物色、岩层衔接和山体轮廓。背坡和遮挡位置由原画可见部分推演。",
  );
}
await pair(
  "原画与网页首页",
  "../v30/ref.jpg",
  "home/first.jpg",
  "参照原卷比较构图、设色和主要峰形。三维场景可绕行，正面仍有局部差异。",
  "原画局部",
  "三维首页",
);
await pair(
  "首页微转",
  "home/first.jpg",
  "home/tiny.jpg",
  "冻结动画后横向微拖 4 像素。",
  "首屏",
  "轻拖后",
);
await pair(
  "模拟竖屏 · 环绕一周",
  "phone/first.jpg",
  "phone/turn360.jpg",
  "以 390 × 760 的触控视口模拟手机，未进行实体手机测试。",
  "首屏",
  "转回 360°",
);
for (const id of ["0801", "0803", "0906"])
  await pair(
    "M-" + id + " · 独立山体",
    "final/" + id + "-back.jpg",
    "final/" + id + "-13.jpg",
    "观察独立模型的背面和第 13 档近景，二者取景距离不同。",
    "背坡",
    "第 13 档",
  );
for (const id of ["0402", "0802"])
  await pair(
    "V-" + id + " · 水流",
    "samples/V-" + id + "-still.jpg",
    "samples/V-" + id + "-active.jpg",
    "画面记录同一瀑布的暂停和流动时刻。水流、飞溅、水雾与涟漪分层检查。",
    "暂停",
    "流动",
  );
const fix = (n, d = 1) => n.toFixed(d);
const sum = (rows) => rows.reduce((v, t) => v + t[1], 0);
const pct = (a, b) => fix((100 * (a - b)) / a) + "%";
const names = {
  control: "第 38 版",
  waterOnly: "第 39 版 · 仅瀑布分段",
  ridge: "背坡分段",
  queued: "试验 · 双帧排队",
  two: "试验 · 两段",
  delivered: "第 39 版",
};
function table(keys, rows) {
  return (
    "<table><thead><tr>" +
    keys.map((k) => "<th>" + k + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((x) => "<td>" + x + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
const summary = (rows) =>
  table(
    ["场景", "样本", "均值", "中位数", "P95", "峰值", "≥100 ms"],
    rows.map(([name, a]) => [
      name,
      a.n,
      a.mean,
      a.median,
      a.p95,
      a.max,
      a.over,
    ]),
  );
const curves = Object.entries(flights).flatMap(([k, t]) =>
  t.runs.map((v, i) => [names[k] + " · 反向飞行 " + (i + 1), v.values]),
);
for (const [i, prefix] of [
  "control",
  "send",
  "ridge",
  "pipefall",
  "slice",
  "segments",
].entries())
  for (const tag of ["A", "B", "C"]) {
    const q = read(prefix + tag + "/trace")["0801"];
    curves.push([
      Object.values(names)[i] + " · 瀑布 " + tag,
      q.water.slice(1).map((v, j) => +(v - q.water[j]).toFixed(1)),
    ]);
    curves.push([
      Object.values(names)[i] + " · 主窗口 " + tag,
      [...q.warmup, ...q.rows].map((t) => t.dt),
    ]);
  }
for (const [run, names] of [
  ["mountain", ["正向首轮"]],
  ["resurvey", ["正向复测"]],
  ["forensic", ["正向诊断", "反向诊断"]],
  ["falls", ["瀑布航线一", "瀑布航线二"]],
]) {
  const tests = read(run + "-rapid").tests;
  names.forEach((name, i) => {
    const { stats, rows, drawTimes } = tests[i];
    const frames = rows
      .filter((r, j) => !j || r.frames !== rows[j - 1].frames)
      .slice(-stats.draws);
    const samples = frames.map(
      (r, j) => +(r.t - (frames[j - 1]?.t || 0)).toFixed(2),
    );
    assert.equal(samples.length, drawTimes.length);
    assert(Math.abs(Math.max(...samples) - drawTimes.at(-1)) < 0.05);
    curves.push(["第 39 版 · " + name, samples]);
  });
}
const flightTable = summary(
  Object.entries(flights).map(([k, a]) => [names[k], a]),
);
const waterTable = summary(
  ["early", "live", "main", "warm"].flatMap((scene, i) =>
    Object.entries(pressure)
      .filter(([k]) => k === "control" || k === "delivered")
      .map(([k, t]) => [
        ["瀑布预热", "瀑布持续播放", "主窗口快转", "主窗口预热"][i] +
          " · " +
          names[k],
        t[scene],
      ]),
  ),
);
const trials = table(
  [
    "双窗口方案",
    "预热三轮峰值",
    "预热 P95",
    "水流持续峰值",
    "主窗口快转 P95",
    "快转峰值",
  ],
  Object.entries(pressure).map(([k, t]) => [
    names[k],
    t.startupPeaks.join(" / "),
    t.early.p95,
    t.live.max,
    t.main.p95,
    t.main.max,
  ]),
);
const last = flights.delivered,
  original = pressure.control,
  now = pressure.delivered;
const intervals = table(
  ["版本", "各轮出帧数", "各轮 P95", "各轮峰值", "前半秒峰值"],
  Object.entries(flights).map(([k, a]) => [
    names[k],
    ...["n", "p95", "max", "first"].map((m) =>
      a.runs.map((t) => t[m]).join(" / "),
    ),
  ]),
);
const data = [
  ["远峰斜向明暗差", ...c.diagonal.map((a) => sum(a) / a.length)],
  ["远峰色调起伏", ...c.distant.map((t) => t.band)],
  ["远峰明暗起伏", ...c.distant.map((t) => t.contrast)],
  ["岩台平均色差", ...c.joint.map((t) => t.mean)],
  ["强色差样本", ...c.joint.map((t) => t.high)],
];
const rows = table(
  ["固定区域", "第 38 版", "第 39 版", "降幅"],
  data.map(([n, a, b]) => [n, +a.toFixed(4), +b.toFixed(4), pct(a, b)]),
);
const contacts = table(
  ["机位", "第 38 版暖色像素", "第 39 版暖色像素", "边缘强度比"],
  Object.entries(controls).map(([k, n]) => {
    let t = c.close[k];
    return [n, t.old.lit, t.now.lit, fix(t.ratio * 100, 2) + "%"];
  }),
);
const routes = table(
  ["航线", "出帧数", "P95", "峰值", "模型待更新"],
  test.routes.map((t, i) => [
    [
      "山地正向",
      "山地反向",
      "瀑布航线一",
      "瀑布航线二",
      "正向复测",
      "反向复测",
      "正向诊断",
      "反向诊断",
    ][i],
    t.draws,
    t.drawP95,
    t.drawWorst,
    t.displayGaps,
  ]),
);
const angles = table(
  ["快转", "中位数", "P95", "峰值"],
  Object.entries(s.rotation).map(([k, v]) => ["M-" + k, ...v]),
);
const moving = table(
  ["机位", "分辨率", "采样帧", "最小边缘强度比", "等待细节请求"],
  s.moving.map((t, i) => [
    ["桌面", "模拟竖屏", "M-0906"][i],
    t.w + " × " + t.h,
    t.frames,
    fix(t.low * 100, 2) + "%",
    t.loading,
  ]),
);
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 第三十九版验收</title>
<style>
body{background:#f8f4e8;font:16px/1.7 system-ui;color:#173932;max-width:1080px;margin:26px auto;padding:0 16px}
h1,h2{font:600 30px "Songti SC",SimSun,serif;letter-spacing:.06em;margin:12px 0}h2{font-size:21px;margin-top:25px}
select,button{font:inherit;color:inherit;padding:5px 11px;border:1px solid #ada992;border-radius:5px;background:#fffbee;cursor:pointer}
header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:16px 0}
figure{position:relative;margin:auto;--x:50%}img{width:100%;display:block;user-select:none}
#b{position:absolute;inset:0;clip-path:inset(0 0 0 var(--x))}i{position:absolute;top:0;bottom:0;left:var(--x);border-left:2px solid #fff9ea;box-shadow:0 0 4px #0006}
input{width:100%;cursor:ew-resize;accent-color:#165d54}
p{margin:8px 0}small{color:#79542d}table{border-collapse:collapse;width:100%;margin-top:14px}
@media (max-width:550px){table{display:block;overflow-x:auto}td{white-space:nowrap}h1{font-size:23px}}th,td{padding:.38rem .12rem;border-bottom:1px solid #cdc7b1;text-align:left;font-size:clamp(12px,2.2vw,16px)}th{color:#755028}
a{color:#0c6a61}#note{min-height:42px}main{padding-bottom:45px}div.plot{border:1px solid #d1c9b3;background:#fffcf2;border-radius:6px;padding:12px 15px;margin:16px 0}.plot svg{width:100%}.plot p{color:#005d59;font-weight:500}.alert{padding:12px 18px;border-left:3px solid #996238;background:#eee4cf} td{font-variant-numeric:tabular-nums}tr:last-child{border-bottom:1px solid #9e967f}button:hover{background:#e2e9dd}figcaption{color:#5b5344}footer{margin-top:26px;padding-top:12px;border-top:1px solid #ada992}
</style>
<small>第三十九版　／　Three.js · Spark · WebGL 2　／　本机测试</small>
<h1>千里江山图 · 反向飞行与背坡设色</h1>
<p>选择对照项，拖动滑块查看同机位的变化。两侧版本按钮可切换整幅画面。</p>
<header><select id="view" aria-label="对照项目"></select><div><button id="l"></button> <button id="m">左右对照</button> <button id="r"></button></div></header>
<figure id="frame"><img id="a"><img id="b"><i></i></figure>
<input type="range" aria-label="对照分界" id="slider" value="50"><p id="note"></p>
<main>
<h2>反向高速飞行</h2>
<p>本机 RTX 2060，Chromium，主画布 1560 × 1014。按住加速横移约 1120 个场景单位，山体和地形请求另加 350 毫秒延迟。统计应用提交的出帧间隔，单位为毫秒，含起飞首帧。P95 为第 95 百分位。未直接测量显示器呈现或手指到屏幕的延迟。</p>
${flightTable}
${intervals}
<p>本版在桌面近景飞行时按空间分组，跳过视野外的高斯。水雾与飞溅保留额外的活动范围。镜头变化时重新计算可见顺序，允许处理器在显卡绘制上一帧时准备下一帧。宽视角与窄屏继续使用原来的排序。</p>
<p>对照组使用上版同机三轮独立起飞。交付组第一轮与第四轮接在正向飞行之后，另两轮独立起飞。另有一次启用显卡查询的诊断飞行，单列在航线表中。合并统计使用全部出帧间隔。交付组有 ${last.runs.filter((r) => r.p95 < 70).length} 轮 P95 低于 70 毫秒，共 ${last.runs.length} 轮。此前记录的反向峰值为 93.7 毫秒，瀑布预热峰值为 92.9 毫秒。</p>
<div class="plot"><select id="run" aria-label="逐帧测试组"></select>
<svg viewBox="0 0 900 227" role="img" aria-label="出帧间隔走势"><g stroke="#d4cfbd"><path d="M55 20H888M55 80H888M55 140H888M55 200H888"/></g>
<g fill="#745c37" font-size="16"><text x="7" y="25" id="topTick">150</text><text x="7" y="85" id="midTick">100</text><text x="7" y="145" id="lowTick">50</text><text x="22" y="205">0</text></g>
<path id="hundred" stroke="#ac622e" stroke-dasharray="7 5"/>
<path id="target" stroke="#177770" stroke-dasharray="2 4"/>
<polyline id="trace" stroke-width="2.6" fill="none" stroke="#176558"/><path id="guide" d="M0 12V207" stroke="#8d5424" stroke-width="1.5"/><circle id="dot" r="5" fill="#974420"/></svg>
<input type="range" id="at" aria-label="帧序号" min="1"/><p id="duration"></p>
<small>切换各次实测，默认定位该组最慢的一帧。青色虚线标记 70 毫秒，赭色虚线标记 100 毫秒。主窗口前 10 帧为预热。横轴表示帧序号。</small></div>
<h2>双窗口压力测试</h2>
<p>每组方案测三轮，按实际出帧间隔统计。主窗口绕 M-0801 快速往返，每 10 帧换向。副窗口以 1118 × 806 连续播放 V-0802，同时截取 7 张图片。两窗口独立记录，主窗口正式计时期间副窗口实测出帧数为 ${now.concurrent.join("、")}。预热结束点取主窗口第 10 帧，跨越结束点的瀑布间隔计入预热。两个窗口的计时原点可能相差一次浏览器通信的时间。</p>
${waterTable}
<details><summary>展开各次中间试验与峰值</summary>${trials}</details>
<p class="alert">瀑布副窗口含预热的三轮峰值为 ${now.peaks.join("、")} 毫秒，旧版为 ${original.peaks.join("、")} 毫秒。主窗口正式计时达到或超过 100 毫秒的帧数为 ${now.main.over}，峰值 ${now.main.max} 毫秒。主窗口预热峰值为 ${now.warm.max} 毫秒。GPU 共享与浏览器调度仍会影响结果，不能保证所有设备没有长帧。</p>
<p>副窗口预热峰值逐轮为 ${now.startupPeaks.join("、")} 毫秒。上版为 ${original.startupPeaks.join("、")} 毫秒。中间版本分别测量每处瀑布的遮挡和着色耗时，仅对收益较大的六处调整分段。中间版副窗口预热峰值为 ${pressure.waterOnly.startupPeaks.join("、")} 毫秒。最终版将同时环绕的 M-0801 背坡分成三段按原顺序提交，固定瀑布仍只保留一个未完成的绘制。独立测量确认分段和整段绘制的五张图逐像素一致。各轮后台负载会变化，不能把单次峰值差异全归因于某一项改动。三维高斯的透明度、运动、半径和颜色计算保持原样。</p>
<h2>远峰斜纹与岩台交界</h2>
<p>山脚岩台两侧校正矿物色的明度，远峰使用起伏更缓的青绿底色。轮廓和几何位置沿用原模型。原卷未呈现的背面和遮挡处属于推演。相对第 38 版，首页平均通道差为 ${fix(c.front, 3)} 级，满量程 255。</p>
${rows}
<p>用第 37 版材质分区固定测量区域。四个斜率分别为 ±0.5 和 ±1，每个方向沿线取 11 点，再比较上下相隔 5 像素的亮度。右上两处远峰另取 7184 个明暗与色调样本。岩台统计 1994 组边界两侧的 RGB 距离。强色差指距离大于 55。</p>
${contacts}
<p>近景统计固定区域内偏暖且较亮的像素，其中包含原有赭石。数字下降能说明高亮色带减弱，无法证明每条接缝或每道斜纹都消失。图像指标也会计入天然纹理。边缘强度来自同机位无损图。</p>
<h2>全项目复测</h2><p>四条航线保留了加载初期的样本。首次山地正向出现一帧超过 160 毫秒，未通过单轮停顿检查。另做了一次普通复测与一次 GPU 计时诊断，均列入表中。山地反向三次初测加一次普通复测纳入顶部汇总。模型待更新列统计高精度请求仍在使用较低档位的采样次数。</p>
${routes}
${angles}
${moving}
<p>${s.peaks} 座独立山峰共七档观察记录，正面记录与上版一致。另核对 ${s.summits.poses} 个几何机位、${s.clearance.samples} 个避让样本与 ${s.dolly.samples} 个缩放样本。137 帧运动与停稳画面对比中无一触发清晰度预警。等待细节请求的采样仍可能短暂依赖已加载的模型。</p>
<p>用同一视角和动画时钟开关遮挡，检查 20 对飞行画面、15 对环绕画面、5 对 M-0801 背面画面、33 对瀑布画面。飞行画面平均通道差最高 ${fix(Math.max(...test.flight.map((f) => f.mean)), 5)} 级，单通道最大差 ${Math.max(...test.flight.map((f) => f.max))} 级。数据来自渲染缓冲区，读回时不计性能。另在 12 帧近景对每个有空间索引的高斯中心独立复算可见性，含运动余量，视野内漏项为零。</p>
<p>桌面和模拟竖屏检查包含首页、轻拖、全景、缩放复位与环绕一周。完整播放、倒放、触控切换和 ${s.flow} 处瀑布的水束、雾、飞溅、涟漪与复位均执行了回归测试。未生成视频。</p>
<footer>Three.js　/　Spark　/　自定义着色器　·　仅供本地验收</footer></main>
<script>
const series=${JSON.stringify(curves)}, lookup=name=>document.getElementById(name), pick=lookup('run'), seek=lookup('at');
series.forEach(([n])=>pick.add(new Option(n)));
let step=50;const X=(i,length)=>55+833*i/(length-1),Y=t=>200-60*t/step;
function focusSample(){
const a=series[pick.selectedIndex][1],i=seek.value-1;
lookup('guide').setAttribute('transform','translate('+X(i,a.length)+',0)');
lookup('dot').setAttribute('cx',X(i,a.length));lookup('dot').setAttribute('cy',Y(a[i]));
lookup('duration').textContent='第 '+(i+1)+' / '+a.length+' 帧　'+a[i].toFixed(1)+' ms　·　P95 '+a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1].toFixed(1)+' ms　·　共 '+a.filter(v=>v>=100).length+' 帧达到 100 ms';
}
pick.onchange=()=>{const a=series[pick.selectedIndex][1];step=Math.max(50,10*Math.ceil(Math.max(...a)/30));
['lowTick','midTick','topTick'].forEach((id,i)=>lookup(id).textContent=step*(i+1));
lookup('hundred').setAttribute('d','M55 '+Y(100)+'H888');lookup('target').setAttribute('d','M55 '+Y(70)+'H888');
seek.max=a.length;seek.value=a.indexOf(Math.max(...a))+1;lookup('trace').setAttribute('points',a.map((t,i)=>X(i,a.length)+','+Y(t)).join(' '));focusSample()};seek.oninput=focusSample;pick.selectedIndex=${Object.values(flights).reduce((n, t) => n + t.runs.length, 0) - 1};pick.onchange();
</script><script>
const imgs=${JSON.stringify(images)},rows=${JSON.stringify(pages)},el=k=>document.getElementById(k);
rows.forEach(([name])=>el('view').add(new Option(name)));
const update=x=>{el('slider').value=x;el('frame').style.setProperty('--x',x+'%')};
el('view').onchange=()=>{const [n,a,b,l,r,t]=rows[el('view').selectedIndex];el('frame').style.maxWidth=a.includes('phone/')?'375px':a.includes('far-sample')?'720px':a.includes('final/')?'770px':'100%';el('a').src=imgs[a];el('b').src=imgs[b];el('l').textContent=el('a').alt=l;el('r').textContent=el('b').alt=r;el('note').textContent=t;update(el('view').selectedIndex===1?39:50)};
el('l').onclick=()=>update(100);el('r').onclick=()=>update(0);el('m').onclick=()=>update(50);el('slider').oninput=e=>update(e.target.value);el('view').selectedIndex=0;el('view').onchange();
</script>`;
fs.writeFileSync(root + "第三十九版网页验收.html", html);
console.log("Saved proof", pages.length, curves.length, html.length);
