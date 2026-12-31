import fs from "node:fs";
import assert from "node:assert/strict";
const dir = "checks/v29/";
const get = (key) => JSON.parse(fs.readFileSync(dir + key + ".json"));
const img = (key) =>
  "data:image/jpeg;base64," +
  fs.readFileSync(dir + key + ".jpg").toString("base64");
const pct = (v) => (100 * v).toFixed(1) + "%";
const changed = (v) => (v >= 1 ? "+" : "") + pct(v - 1);
const median = (a) => {
  const b = a.slice().sort((a, b) => a - b);
  return (
    0.5 * (b[Math.floor(b.length / 2)] + b[Math.floor((b.length - 1) / 2)])
  );
};
function verified(file) {
  const data = get(file);
  assert(data.passed && !data.errors?.length, file);
  return data;
}
const old = verified("reference/full").records,
  current = verified("final/full").records;
const peaks = Object.keys(old)
  .map((id) => {
    const o = old[id],
      r = current[id];
    assert.deepEqual(
      [r.front.w, r.front.h, r.front.edge, r.front.mean],
      [o.front.w, o.front.h, o.front.edge, o.front.mean],
      id,
    );
    return {
      id,
      prior: o[13].edge,
      near: r[13].edge,
      mid: r[4].edge,
      gain: r[13].edge / o[13].edge,
      side: r.side.edge / o.side.edge,
      back: r.back.edge / o.back.edge,
      first: r[13].pair,
      target: o[13].edge < o[4].edge,
    };
  })
  .sort(
    (a, b) => Number(b.target) - Number(a.target) || a.id.localeCompare(b.id),
  );
const group = peaks.filter((r) => r.target);
assert.equal(group.length, 51);
assert.equal(peaks.length, 128);
const improved = group.filter((r) => r.gain > 1).length,
  below = peaks.filter((r) => r.near < r.mid).length;
const tracks = (label, id = "home", w = 1200) => {
  const { results, errors } = get(label + "/turn-" + id + "-" + w);
  assert.deepEqual(errors, []);
  assert(
    results.every(
      (r) =>
        r.err < 1e-4 &&
        r.w === results[0].w &&
        r.h === results[0].h &&
        r.active === true &&
        r.low?.length,
    ),
  );
  return results;
};
const ref = tracks("before"),
  wide = tracks("softer"),
  small = tracks("softer", "home", 390),
  close = tracks("softer", "0906");
const low = (rows) => Math.min(...rows.map((r) => r.low[0]));
const failures = (rows) => rows.filter((r) => r.soft > 0).length;
const combined = (rows) => rows.filter((r) => r.dx && r.zoom);
const turns = (rows) => rows.filter((r) => r.dx && !r.zoom);
const zoom = (rows) => rows.filter((r) => !r.dx && r.zoom);
const pairs = [];
for (const [i, tag] of [
  [30, "背坡缩小"],
  [18, "侧面放大"],
  [10, "侧向快转"],
  [24, "近处转身"],
  [38, "背面远眺"],
]) {
  assert(
    Math.abs(wide[i].yaw - ref[i].yaw) < 1e-6 &&
      Math.abs(wide[i].span - ref[i].span) < 1e-6,
  );
  pairs.push({
    name: tag + "　" + Math.round(wide[i].yaw) + "°",
    l: img("before/turn-home-1200-" + i + "-0"),
    r: img("softer/turn-home-1200-" + i + "-0"),
    text:
      "同机位操作帧。局部边缘保留率最低值从 " +
      pct(ref[i].low[0]) +
      " 变为 " +
      pct(wide[i].low[0]) +
      "。",
  });
}
for (const [id, angle] of [
  ["0801", "side"],
  ["0803", "back"],
  ["0507", "side"],
  ["0107", "back"],
  ["1207", "13"],
  ["0107", "13"],
  ["0405", "13"],
  ["0507", "13"],
  ["0706", "13"],
  ["0906", "13"],
]) {
  const row = peaks.find((p) => p.id === "M-" + id);
  const title =
    angle === "13" ? "第 13 档" : angle === "side" ? "侧面" : "背面";
  const a = angle === "13" ? row.gain : row[angle];
  pairs.push({
    name: row.id + "　" + title,
    l: img("before/" + id + "-" + angle),
    r: img("final/" + id + "-" + angle),
    text:
      "同一山体取景。" + title + " 的边缘强度较上一版变化 " + changed(a) + "。",
    small: true,
  });
}
const t0 = get("baseline-time/metrics"),
  t1 = get("soft-time/metrics"),
  t2 = get("soft-repeat/metrics");
const routes = ["approach", "impact"].flatMap((t) =>
  verified(t + "-rapid").tests.map((r) => r.stats),
);
const repeated = verified("approach2-rapid").tests.map((r) => r.stats);
const comparisons = Object.values(get("softer/metrics")).flatMap(
  (r) => r.results,
);
assert.equal(comparisons.length, 24);
assert(comparisons.every((r) => r.same && r.sort.gpu));
const crops = ["prev29", "final29"].map(
  (tag) => verified("../v26/" + tag + "-solo/data").rows,
);
const tests = Object.keys(crops[0]).map((k) => ({
  k,
  a: crops[0][k][13],
  b: crops[1][k][13],
}));
const geometry = verified("../v27/summits"),
  dolly = verified("dolly"),
  clearance = verified("clearance");
const views = Object.keys(verified("flow").views).length;
const interaction = verified("after-motion/data").cases;
const turn = verified("final-turn").cases;
const hops = verified("../v27/transition").results;
const animated = get("../v28/active29/home-1200");
assert.deepEqual(animated.errors, []);
const summary = {
  active: Math.min(...animated.rows.slice(1).map((r) => r.low[0])),
  meanShift: Math.max(
    ...group.map((r) => Math.abs(current[r.id][13].mean - old[r.id][13].mean)),
  ),

  oldWeak: failures(ref),
  weak: failures(wide),
  lowest: low(wide),
  portrait: low(small),
  close: low(close),
  improved,
  below,
  median: median(group.map((r) => r.gain)),
  side: median(peaks.map((r) => r.side)),
  back: median(peaks.map((r) => r.back)),
  crop: median(tests.map((r) => r.b.edge / r.a.edge)),
  structure: median(tests.map((r) => r.b.contrast / r.a.contrast)),
  lowestPair: Math.min(...comparisons.map((x) => x.worst[0])),
};
const timings = Object.keys(t1).map((k) => {
  const a = t1[k],
    b = t2[k];
  for (const s of [a, b])
    assert(s.w === 1560 && s.h === 1014 && s.dt.length === 40);
  const dt = [...a.dt, ...b.dt].sort((a, b) => a - b);
  return [k, t0[k].interval[0], median(dt), dt[75], dt.at(-1)];
});
const line = (rows, colour) =>
  '<polyline fill="none" stroke="' +
  colour +
  '" stroke-width="2.7" points="' +
  rows
    .map((r, i) =>
      [40 + 17.8 * i, 154 - 420 * (Math.min(1.02, r.low[0]) - 0.7)]
        .map((x) => x.toFixed(1))
        .join(","),
    )
    .join(" ") +
  '"/>';
const report = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 第二十九版验收</title><style>
*{box-sizing:border-box}body{margin:0;background:#f7f3e9;color:#193c36;font:16px/1.8 system-ui,sans-serif}
main{max-width:1130px;margin:auto;padding:42px 24px 80px}
h1,h2{font-family:SimSun,serif;line-height:1.4;letter-spacing:.08em}h1{font-size:clamp(27px,4vw,48px);margin:4px 0 8px}p{margin:.7em 0}
h2{margin-top:40px;border-top:1px solid #b9af97;padding-top:18px}
small{color:#99552b;font-weight:650}header{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:16px 0 10px}
button,select,input{font:inherit;accent-color:#165d54}button,select{padding:5px 12px;background:#fffcf2;border:1px solid #bdb59f;border-radius:5px;color:inherit;cursor:pointer}
button:hover,button:focus-visible{background:#e6e2d3}figure{position:relative;max-width:100%;margin:0 auto;--split:50%;overflow:hidden}
figure img{display:block;width:100%;user-select:none}#newImage{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split))}
figure i{position:absolute;top:0;bottom:0;left:var(--split);width:2px;background:#fff8e5;box-shadow:0 0 4px #0006}figure b{position:absolute;bottom:14px;background:#143830e3;color:white;font-size:14px;padding:2px 10px;border-radius:4px}#left{left:12px}#right{right:12px}
input,svg{width:100%}input{cursor:ew-resize}#note{font-size:15px;margin:0}.wrap{overflow:auto;max-height:490px}table{width:100%;white-space:nowrap;border-collapse:collapse;text-align:right;font-variant-numeric:tabular-nums}th,td{padding:6px 11px;border-bottom:1px solid #dad2bd}th{position:sticky;top:0;background:#1c4b42;color:white;font-weight:500}tr>:first-child{text-align:left}tr:nth-child(even){background:#eee8d9}a{color:#135f56}svg{display:block;min-width:600px}strong{color:#165d54}span{color:#a15833}
</style></head><body><main>
<small>王希孟　·　千里江山图　／　第二十九版</small><h1>转身、推近与远眺</h1>
<p>选择机位后拖动滑杆，比较同一视角的两次渲染。两侧均为网页实拍。画卷正面按原登记位置展示，侧背的岩面、树木与极近处笔触为三维推演。</p>
<header><select id="pick" aria-label="选择机位"></select><div><button id="old">看旧版</button> <button id="half">对照</button> <button id="new">看新版</button></div></header>
<figure id="pair"><img id="oldImage" alt="第二十八版"><img id="newImage" alt="第二十九版"><i></i><b id="left">第二十八版</b><b id="right">第二十九版</b></figure>
<input id="slider" aria-label="左右对照" type="range" min="0" max="100" value="50"><p id="note"></p>
<h2>操作中的局部清晰度</h2>
<p>首页同一路线连续输入 51 次，在每次提交新画面时取样，再沿原路倒回，逐个停稳对照。任一区域的边缘强度低于停稳画面九成的帧数从 <span>${summary.oldWeak}</span> 降至 <strong>${summary.weak}</strong>。下图越接近 100%，操作时与静止时的细节越接近。</p>
<header><span>● 第二十八版</span><strong>● 第二十九版</strong></header>
<div class="wrap"><svg viewBox="0 0 954 187" role="img" aria-label="首页每个机位局部边缘保留率最低值">
${[70, 80, 90, 100].map((x) => '<text x="0" y="' + (158 - 4.2 * (x - 70)) + '" font-size="13">' + x + '%</text><path stroke="#d6cfbd" d="M40 ' + (154 - 4.2 * (x - 70)) + 'h890"/>').join("")}
${line(ref, "#a15833")}${line(wide, "#14695b")}
<text x="40" y="179" font-size="14">旋转</text><text x="245" y="179" font-size="14">放大</text><text x="440" y="179" font-size="14">转至背坡</text><text x="592" y="179" font-size="14">缩小</text><text x="789" y="179" font-size="14">旋转与缩放</text></svg></div>
<div class="wrap"><table><thead><tr><th>操作路线</th><th>画布</th><th>帧数</th><th>纯旋转最低</th><th>纯缩放最低</th><th>组合最低</th><th>低于九成</th></tr></thead><tbody>
${[
  ["上版首页", ref],
  ["新版首页", wide],
  ["窄屏模拟", small],
  ["M-0906 近景", close],
]
  .map(
    ([label, r]) =>
      `<tr><td>${label}</td><td>${r[0].w} × ${r[0].h}</td><td>${r.length}</td><td>${pct(low(turns(r)))}</td><td>${pct(low(zoom(r)))}</td><td>${pct(low(combined(r)))}</td><td>${failures(r)}</td></tr>`,
  )
  .join("")}</tbody></table></div>
<p>关闭景物动画后，在同机位按 96 × 96 像素分区。每隔两像素取样，比较绿色通道相距四像素的水平与竖直差值。空白区域按停稳帧边缘强度过滤。表中列出各组最弱区域的操作帧与停稳帧之比。它只能衡量画面是否在操作时突然变软，无法证明各个视角的绝对清晰度。另在保留默认景物动画的首页测试五个角度，局部最低值为 ${pct(summary.active)}。</p>
<h2>山峰侧背与极近景</h2>
<p>侧面和背面的边缘强度中位增幅分别为 <strong>${changed(summary.side)}</strong> 和 <strong>${changed(summary.back)}</strong>。上版第 13 档低于第 4 档的 51 座山里，${improved} 座的第 13 档超过同一机位旧值，增幅中位数为 ${changed(summary.median)}。这一版还有 ${below} 座山第 13 档低于自己的第 4 档。</p>
<p>逐峰数据采用 569 × 379 画布，缩样至 180 × 120 后计算相邻像素绿色通道水平与垂直差值的平均和。上一版数据用来给这 51 座山分配不同的皴笔强度。每座山的强度系数固定，方向和速度都不改变这个系数。不同倍数下入画的物体有变化，增加反差也会使读数上升。第 13 档深色岩壁的高光有所增加，重点山峰中绿色通道均值与旧版最大相差 ${summary.meanShift.toFixed(1)} / 255。指标只能辅助判断，原画风格请以实际画面为准。</p>
<header><select id="filter" aria-label="筛选山峰"><option>全部 128 座</option><option>重点优化的 51 座</option><option>其余 77 座</option></select><small>点击山号可进入本机第 13 档</small></header>
<div class="wrap"><table><thead><tr><th>山号</th><th>上版第 13 档</th><th>本版第 13 档</th><th>变化</th><th>本版第 4 档</th><th>侧面变化</th><th>背面变化</th></tr></thead><tbody>${peaks.map((r) => `<tr data-focus="${+r.target}"><td><a href="http://127.0.0.1:4188/forms.html?angle=brush&step=13#${r.id}">${r.id}</a></td><td>${r.prior.toFixed(2)}</td><td>${r.near.toFixed(2)}</td><td>${changed(r.gain)}</td><td>${r.mid.toFixed(2)}</td><td>${changed(r.side)}</td><td>${changed(r.back)}</td></tr>`).join("")}</tbody></table></div>
<h2>换尺寸复核</h2>
<p>在另一种画布尺寸上复测 8 座山。取第 13 档的中心区域，先轻微平滑，再分别跨 3 像素和 8 像素比较灰度差，降低单个亮点对结果的影响。前者的中位增幅为 ${changed(summary.crop)}，后者为 ${changed(summary.structure)}。</p>
<div class="wrap"><table><thead><tr><th>山号</th><th>短距离灰度差</th><th>较大范围灰度差</th></tr></thead><tbody>${tests.map((r) => `<tr><td>M-${r.k}</td><td>${changed(r.b.edge / r.a.edge)}</td><td>${changed(r.b.contrast / r.a.contrast)}</td></tr>`).join("")}</tbody></table></div>
<h2>快转与飞行耗时</h2>
<p>RTX 2060 与 Chromium，画布为 1560 × 1014。每条快转路线独立重复两轮，每轮预热 10 帧，统计 40 次画面提交，含等待显卡的时间。单位为毫秒，越低越流畅。上一版用留存的构建在本机按同一路线复测一轮。两轮数据合并后计算本版的中位数和第 95 百分位数。</p>
<div class="wrap"><table><thead><tr><th>快转</th><th>上版中位</th><th>本版中位</th><th>本版 P95</th><th>本版最慢</th></tr></thead><tbody>${timings.map(([id, ...a]) => `<tr><td>M-${id}</td>${a.map((n) => "<td>" + n.toFixed(1) + "</td>").join("")}</tr>`).join("")}</tbody></table></div>
<p>山地与瀑布各做正反两条高负载航线。四条航线最长的提交间隔依次为 ${routes.map((r) => r.drawWorst).join("、")} 毫秒，累计发生 ${routes.reduce((s, r) => s + r.drawStalls, 0)} 次超过 160 毫秒的间隔。山地额外复测一轮，六次测试中完整山峰在显示列表里延迟出现的帧数合计为 ${[...routes, ...repeated].reduce((s, r) => s + r.displayGaps, 0)}。飞行与快转负载不同，不可直接换算。冷启动、网速、分辨率和不同设备会影响结果。</p>
<h2>其他复验</h2>
<p>核查 ${geometry.peaks} 座山共 ${geometry.poses} 个机位的可见高斯与缓存一致性，${dolly.samples.toLocaleString("en-US")} 个推近样本及 ${clearance.samples.toLocaleString("en-US")} 个地形间距样本。128 座正面视图的边缘指标与绿色通道均值与上版一致。另做 2,560 次模型选择检查，确认指定山峰在两个切换区间保留完整模型。检查 ${views} 处瀑布、${hops.length} 种屏宽下的环绕及飞行切换、${turn.length} 条拖动路线和 ${interaction.length} 组移动与缩放操作。三座指定山峰共 ${comparisons.length} 组同机位操作对照，局部边缘保留率最低值为 ${pct(summary.lowestPair)}。</p>
<p>侧背的颜色来自正面登记和三维推演。真实高斯仍需随视角重投影，极斜角、薄雾与遮挡会改变可见笔触。窄屏是在桌面浏览器模拟的。对照图仅用于验收，网页运行时无需这些截图。</p>
</main><script>
const shots=${JSON.stringify(pairs)};
const el=id=>document.getElementById(id);
const draw=t=>{el('slider').value=t;el('pair').style.setProperty('--split',t+'%');el('left').hidden=t<14;el('right').hidden=t>86};
for(const row of shots)el('pick').append(new Option(row.name));
el('pick').onchange=()=>{const row=shots[el('pick').selectedIndex];el('oldImage').src=row.l;el('newImage').src=row.r;el('note').textContent=row.text;el('pair').style.width=row.small?'660px':'100%';draw(50)};
el('pick').onchange();el('slider').oninput=e=>draw(e.target.value);
el('old').onclick=()=>draw(100);el('new').onclick=()=>draw(0);el('half').onclick=()=>draw(50);
el('filter').onchange=e=>{const n=e.target.selectedIndex;for(const row of document.querySelectorAll('tr[data-focus]'))row.hidden=n>0&&(+row.dataset.focus!==2-n)};
</script></body></html>`;
fs.writeFileSync(dir + "验收报告.html", report);
fs.writeFileSync(
  dir + "summary.json",
  JSON.stringify({ summary, timings }, null, 2),
);
console.log(summary, timings);
