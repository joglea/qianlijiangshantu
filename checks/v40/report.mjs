import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = "checks/v40/";
const read = (f) => JSON.parse(fs.readFileSync(root + f + ".json"));
const old = read("oldlevels"),
  now = read("coverage"),
  { results, errors } = read("release/tour");
assert.deepEqual(errors, []);
assert.equal(Object.keys(results).length, 128);
const frames = Object.values(results).flat();
assert(
  frames.length === 768 &&
    frames.every(
      (t) => t.present && t.requested && t.active && !t.coarse.length,
    ),
);
const pending = frames.filter((t) => t.pending.length);
assert(!now.swaps && !now.drops && !now.lost && !now.surfaces);
const series = [
  ["home-1200", "首页 · 桌面"],
  ["home-390", "首页 · 模拟竖屏"],
  ["0801-1200", "M-0801"],
  ["0803-1200", "M-0803"],
  ["0906-1200", "M-0906"],
];
const sweeps = series.map(([id, title]) => {
  const { results: rows, errors } = read("final/turn-" + id);
  assert.deepEqual(errors, []);
  const swaps = rows.reduce((a, b) => a + b.switches.length, 0);
  const weak = rows.filter((r) => r.soft).length;
  const low = Math.min(...rows.filter((t) => t.low).map((t) => t.low[0]));
  assert(
    !swaps &&
      !weak &&
      low > 0.98 &&
      rows.every(
        (r) =>
          r.err < 1e-4 && r.w === rows[0].w && r.h === rows[0].h && r.active,
      ),
  );
  return {
    title,
    swaps,
    weak,
    low,
    w: rows[0].w,
    h: rows[0].h,
    frames: rows.length,
    loading: rows.filter((t) => t.missing).length,
  };
});
const measured = sweeps.reduce((n, t) => n + t.frames, 0);
const totalSwitch = (d) =>
  read("../v39/final/turn-" + d).results.reduce(
    (a, b) => a + b.switches.length,
    0,
  );
const before = totalSwitch("home-1200") + totalSwitch("home-390");
const wall = read("wall");
const sources = [],
  payload = {};
async function add(
  title,
  left,
  right,
  note,
  labels = ["第三十九版", "第四十版"],
  crop,
) {
  for (let f of [left, right]) {
    const key = f + (crop ? "-crop" : "");
    if (!payload[key]) {
      let buffer = fs.readFileSync(root + f + ".jpg");
      if (crop)
        buffer = await sharp(buffer)
          .extract(crop)
          .resize({ width: crop.width * 2, kernel: "nearest" })
          .png()
          .toBuffer();
      payload[key] =
        "data:image/" +
        (crop ? "png" : "jpeg") +
        ";base64," +
        buffer.toString("base64");
    }
  }
  sources.push({
    title,
    pair: [left, right].map((f) => f + (crop ? "-crop" : "")),
    note,
    labels,
  });
}
for (const [angle, name, crop] of [
  ["turn60", "侧坡 · 60°", { left: 30, top: 110, width: 602, height: 414 }],
  ["turn180", "背坡 · 180°", { left: 380, top: 150, width: 602, height: 414 }],
  ["turn90", "山脊 · 90°"],
  ["turn120", "斜后方 · 120°"],
  ["turn270", "另一侧 · 270°"],
  ["first", "首页"],
  ["tiny", "轻转后"],
  ["zoom", "放大后"],
  ["turn360", "转回正面"],
]) {
  const files = ["../v39/home/" + angle, "home/" + angle];
  if (crop)
    await add(
      name + " 局部",
      ...files,
      "同一画面区域放大两倍，可对照岩壁、山脊和树木。",
      undefined,
      crop,
    );
  await add(
    name,
    ...files,
    "同一观察位置、相同画布尺寸。背坡依据原画可见部分推演。",
  );
}
for (const [id, name] of series)
  for (const i of [13, 24, 32]) {
    const file = "final/turn-" + id + "-" + i;
    await add(
      name + " · 第 " + (i + 1) + " 帧",
      file + "-0",
      file + "-1",
      "镜头移动中的画面与回到同一机位并等待加载完成后的画面。",
      ["运动中", "停稳后"],
    );
  }
const table = (heads, rows) =>
  '<div class="table"><table><thead><tr>' +
  heads.map((t) => "<th>" + t + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) => "<tr>" + row.map((t) => "<td>" + t + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const measuredTable = table(
  ["相机", "画布像素", "帧数", "山体换档", "最小局部边缘比", "预警帧"],
  sweeps.map((r) => [
    r.title,
    r.w + " × " + r.h,
    r.frames,
    r.swaps,
    (100 * r.low).toFixed(2) + "%",
    r.weak,
  ]),
);
const wallTable = table(
  ["固定选区", "旧版局部对比", "本版局部对比", "平均亮度变化"],
  Object.entries(wall).map(([k, [a, c]]) => [
    k === "first" ? "首页" : k.slice(4) + "°",
    a[2],
    c[2],
    (c[0] - a[0]).toFixed(2),
  ]),
);
const stills = fs
  .readdirSync(root + "final")
  .filter((t) => t.endsWith("-0.jpg"));
assert.equal(stills.length, 53);
for (const t of stills)
  assert(
    fs
      .readFileSync(root + "final/" + t)
      .equals(
        fs.readFileSync(root + "final/" + t.replace(/-0[.]jpg$/, "-1.jpg")),
      ),
    t,
  );
const { tests } = read("back-rapid"),
  timing = read("timed/metrics");
const reverse = tests.at(-1);
assert(reverse.stats.settled && reverse.stats.gaps === 0);
const busy = read("twin/trace")["0801"];
const periods = busy.water.slice(1).map((t, i) => t - busy.water[i]);
const warmEnd = busy.warmup.at(-1).at - busy.load[1][1];
const recent = periods.filter((_, i) => busy.water[i] >= warmEnd);
const startup = periods.filter((_, i) => busy.water[i] < warmEnd);
function percentile(a, p) {
  return a.toSorted((l, r) => l - r)[Math.ceil(a.length * p) - 1].toFixed(1);
}
const summarize = (name, a) => [
  name,
  a.length,
  percentile(a, 0.5),
  percentile(a, 0.95),
  percentile(a, 1),
];
const times = table(
  ["机位", "帧数", "中位数", "P95", "峰值"],
  [
    ...Object.entries(timing).map(([k, v]) =>
      summarize("M-" + k + " 快转", v.dt),
    ),
    summarize("反向高速飞行", reverse.drawTimes),
    summarize(
      "双窗口 · 山体预热",
      busy.warmup.map((t) => t.dt),
    ),
    summarize(
      "双窗口 · 山体快转",
      busy.rows.map((t) => t.dt),
    ),
    summarize("双窗口 · 瀑布预热", startup),
    summarize("双窗口 · 瀑布持续播放", recent),
  ],
);
const summary = {
  before,
  measured,
  sweeps,
  now,
  old,
  poses: frames.length,
  pending: pending.length,
  views: sources.length,
};
fs.writeFileSync(root + "verified.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary));
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 第四十版清晰度验收</title>
<style>
*{box-sizing:border-box}body{background:#f6f2e5;color:#183d34;margin:0;font:16px/1.75 system-ui,"Microsoft Yahei",sans-serif}main{max-width:1120px;margin:24px auto;padding:0 20px 40px}h1,h2{font:600 31px/1.4 "Songti SC",SimSun,serif;letter-spacing:.05em;margin:10px 0}h2{font-size:22px;margin-top:32px}small{color:#805727;letter-spacing:.1em}p{margin:9px 0}button,select{font:inherit;color:inherit;padding:5px 12px;border:1px solid #a9ad9d;border-radius:6px;background:#fffaf0;max-width:100%;cursor:pointer}button:hover{background:#dbe8d8}header,aside{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:14px 0}
figure{position:relative;margin:auto;line-height:0;overflow:hidden;touch-action:pan-y;background:#d3c3a1;cursor:ew-resize;--x:50%}img{width:100%}#right{position:absolute;inset:0;clip-path:inset(0 0 0 var(--x))}i{position:absolute;top:0;bottom:0;left:var(--x);width:2px;background:#fffbe6;box-shadow:0 0 3px #302a18}input{width:100%;accent-color:#186456;margin:14px 0 2px}table{border-collapse:collapse;width:100%;white-space:nowrap}th,td{text-align:right;padding:7px 10px;border-bottom:1px solid #c9c6b9}th:first-child,td:first-child{text-align:left}.table{overflow:auto}.muted{color:#5f665a}aside{border-block:1px solid #c9c6b9;padding:14px 0}strong{display:block;font:600 26px/1.55 Georgia,serif;color:#145a50}@media(max-width:620px){h1{font-size:24px}main{padding:0 12px}button,select{font-size:14px}strong{font-size:21px}aside{font-size:14px}}
</style>
<main><small>千里江山图　／　第四十版　／　三维高斯网页</small>
<h1>旋转和缩放中的山体清晰度</h1>
<aside><div><strong>${before} → 0</strong>首页两条路径的山体换档次数</div><div><strong>${frames.length}</strong>128 座山峰实景采样</div><div><strong>${measured}</strong>运动与停稳同机位比对</div></aside>
<header><select id="view" aria-label="比较画面"></select><div><button id="a">旧版</button> <button id="both">左右对照</button> <button id="b">新版</button></div></header>
<figure id="frame"><img id="left"><img id="right"><i></i></figure>
<input type="range" id="slider" aria-label="左右分界" value="50"><p id="note"></p>
<h2>运动与停稳</h2><p>用真实浏览器输入连续转动和缩放，再沿原路径返回，等模型到齐后比较同机位的细节。每个 96 × 96 像素区块测量相隔四像素的绿色通道差。单帧内任一有效区块的比值低于 90% 即记为预警。排除大面积无纹理区，关闭动画以免混入水流与风动。</p>
${measuredTable}
<p class="muted">测试使用 Chromium 与 RTX 2060。竖屏为浏览器模拟。局部边缘测量直接读取原画布。额外保存的 ${stills.length} 对同机位 JPEG 图像文件内容相同。相同角度下的相对变化与原画还原程度是不同指标。</p>
<h2>逐峰实测</h2><p>从目录逐座打开 128 座山，每座实测 6 个镜头，包含正面、侧转、靠近和转向背面。在 1248 × 832 画布的 ${frames.length} 个样本中，每个选中山峰都保留了完整三维模型，未切入简化山体。邻峰尚在等待的样本数为 ${pending.length}。</p>
<p>另用两种屏幕比例计算 ${now.poses.toLocaleString("en-US")} 个相机位置。模型计划中的山体精度下降次数由 ${old.drops.toLocaleString("en-US")} 降为 ${now.drops}，相同地形区块的精度切换由 ${old.surfaces.toLocaleString("en-US")} 降为 ${now.surfaces}。这项检查包含相机位置跳转，只统计模型选择，不能直接换算成肉眼可见的模糊帧数。</p>
<h2>流畅度复测</h2><p>单位为毫秒。记录应用提交帧之间的间隔，含起始帧。快转与反向飞行各测一轮，主画布为 1560 × 1014。双窗口同时快转 M-0801、播放 V-0802 并截图。预热为主窗口前十帧，跨界的瀑布间隔计入预热。</p>
${times}
<p>完整模型增加了内存和绘制负担。长帧仍会造成画面停顿。测试未测显示器实际呈现延迟。</p>
<h2>背坡与侧峰</h2><p>固定观察区域，比较中心像素与水平、垂直方向相距三像素的邻点均值之间的亮度差。数值越高表示局部明暗变化越多，也会受纹理和颗粒影响。亮度范围为 0 至 255。</p>
${wallTable}
<p class="muted">原卷仅提供正面信息，背坡与遮挡部分由可见山石推演。物体遮挡、透视缩短与原画留白仍会改变可见细节。首次进入未缓存区域仍依赖资源加载。单独使用键盘高速平移时继续使用原有分区调度。</p></main>
<script>
const rows=${JSON.stringify(sources)},images=${JSON.stringify(payload)},el=id=>document.getElementById(id);
const select=el('view'),frame=el('frame'),slider=el('slider');
function set(x){x=Math.max(0,Math.min(100,x));slider.value=x;frame.style.setProperty('--x',x+'%')}
rows.forEach((r,i)=>select.add(new Option(r.title,i)));
select.onchange=()=>{const {labels,pair,note}=rows[select.selectedIndex];el('note').textContent=note;frame.style.maxWidth=pair[0].includes('390')?'390px':'100%';el('a').textContent=el('left').alt=labels[0];el('b').textContent=el('right').alt=labels[1];el('left').src=images[pair[0]];el('right').src=images[pair[1]];set(50)};
slider.oninput=()=>set(+slider.value);el('a').onclick=()=>set(100);el('b').onclick=()=>set(0);el('both').onclick=()=>set(50);
const point=e=>{const b=frame.getBoundingClientRect();set((e.clientX-b.left)/b.width*100)};
frame.onpointerdown=e=>{e.preventDefault();frame.setPointerCapture(e.pointerId);point(e)};
frame.onpointermove=e=>{if(frame.hasPointerCapture(e.pointerId))point(e)};
select.onchange();
</script></html>`;
fs.writeFileSync(root + "第四十版网页验收.html", html);
