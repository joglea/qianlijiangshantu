// This is an offline review of real viewer captures. The page contains no scene assets.
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v28/";
const json = (p) => JSON.parse(fs.readFileSync(root + p + ".json"));
const jpeg = (p) =>
  "data:image/jpeg;base64," +
  fs.readFileSync(root + p + ".jpg").toString("base64");
const base = json("before/solo"),
  latest = json("full");
assert(latest.passed && base.passed);
const records = Object.keys(base.records)
  .sort()
  .map((k) => {
    const old = base.records[k],
      row = latest.records[k];
    assert(old[13].w === row[13].w && row[13].h === old[13].h);
    return {
      k,
      was: old[13].edge,
      now: row[13].edge,
      mid: row[4].edge,
      weak: old[13].edge < old[4].edge,
      ratio: row[13].edge / old[13].edge,
    };
  });
const group = records.filter((r) => r.weak),
  lower = records.filter((r) => r.mid > r.now),
  pct = (x) => (100 * x).toFixed(1) + "%";
const median = (a) => {
  a = [...a].sort((x, y) => x - y);
  return (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2;
};
const target = group.filter((r) => r.now > r.was);
const oldTime = json("../v27/final-time/metrics"),
  timing = json("verified-time/metrics"),
  orbits = json("verified/metrics");
const previous = json("before/home-1200").rows,
  front = json("verified/home-1200").rows,
  small = json("verified/home-390").rows;
const arc = json("arcs");
const flight = ["final", "falls"].flatMap((id) =>
  json(id + "-rapid").tests.map((t) => t.stats),
);
const overview = {
  group: group.length,
  improved: target.length,
  lower: lower.length,
  median: pct(median(group.map((r) => r.ratio)) - 1),
};
for (const rows of [front, small]) {
  assert.equal(rows.length, 6);
  for (const r of rows) {
    assert.equal(r.w, rows[0].w);
    assert.equal(r.h, rows[0].h);
    assert.deepEqual(r.live.eye, r.rest.eye);
  }
}
const paired = Object.values(orbits).flatMap((r) => r.results);
assert(paired.length === 24 && paired.every((r) => r.same && r.sort.gpu));
const photos = [1, 2, 3, 4, 5].map((i) => ({
  name: "首页 " + Math.round((front[i].live.yaw * 180) / Math.PI) + "°",
  left: jpeg("before/home-1200-" + i + "-0"),
  right: jpeg("verified/home-1200-" + i + "-0"),
  note:
    "同机位拖动中的截图。局部边缘保留率最低值由 " +
    pct(previous[i].low[0]) +
    " 变为 " +
    pct(front[i].low[0]) +
    "。",
}));
for (const id of ["0906", "0803", "0801", "1207"]) {
  const r = records.find((r) => r.k === "M-" + id);
  photos.push({
    name: r.k + " 第 13 档",
    left: jpeg("../v26/prev28-solo/" + id + "-13"),
    right: jpeg("../v26/final28-solo/" + id + "-13"),
    note:
      "山体页中心局部。逐峰统计使用完整画布缩样，" +
      r.k +
      " 的第 13 档边缘指标提高 " +
      pct(r.ratio - 1) +
      "。",
  });
}
const report = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>千里江山图 · 第二十八版验收</title><style>
*{box-sizing:border-box}body{margin:0;background:#f7f2e6;color:#183a37;font:16px/1.8 system-ui,sans-serif}
main{max-width:1120px;margin:auto;padding:40px 22px 80px}
h1,h2{font-family:SimSun,serif;line-height:1.4;letter-spacing:.09em}h1{font-size:clamp(27px,4vw,48px);margin:6px 0 10px}
h2{margin-top:42px;border-top:1px solid #aaa78b;padding-top:16px}header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:20px 0 10px}
small,caption{color:#855032;font-weight:600}select,input,button{font:inherit;accent-color:#136754}select,button{background:#fff9ea;padding:4px 9px;border:1px solid #bcae8b;color:inherit;border-radius:4px}
input{width:100%;cursor:ew-resize}figure{position:relative;margin:0 auto;isolation:isolate;max-width:100%;background:#d9c28d}
figure img{display:block;width:100%;user-select:none}#later{position:absolute;inset:0;clip-path:inset(0 0 0 var(--split))}
figure i{position:absolute;top:0;bottom:0;left:var(--split);width:2px;background:#fff7df;box-shadow:0 0 3px #0006}
figure b{position:absolute;bottom:12px;background:#133330d9;color:white;font-size:14px;padding:3px 11px;border-radius:4px}#right{right:14px}#left{left:14px}
#note{margin:0;font-size:15px}.wrap{overflow:auto;max-height:520px}table{width:100%;border-collapse:collapse;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}
th,td{padding:6px 11px;border-bottom:1px solid #d8d2bc}th{position:sticky;top:0;background:#1c4a45;color:white;font-weight:500}
tr>:first-child{text-align:left}tr:nth-child(even){background:#eee8d9}a{color:#135f56}em{font-style:normal;color:#954018}p{max-width:68em}
</style><main>
<small>王希孟　·　千里江山图　／　第二十八版</small>
<h1>旋转与近观验收</h1>
<p>选择首页角度或山体，拖动滑杆对照两个版本。两侧都取自网页实拍。原卷正面保留登记关系，侧背、补植和极近处的皴纹由正面用色与地形推演。</p>
<header><select id="pick" aria-label="选择机位"></select><div><button id="old">查看旧版</button> <button id="half">对照</button> <button id="new">查看新版</button></div></header>
<figure id="pair" style="--split:50%"><img id="earlier" alt="第二十七版"><img id="later" alt="第二十八版"><i></i><b id="left">第二十七版</b><b id="right">第二十八版</b></figure>
<input type="range" id="slider" min="0" max="100" value="50" aria-label="左右对照"><p id="note"></p>
<h2>首页拖动</h2>
<div class="wrap"><table><thead><tr><th>水平角</th><th>旧版最低</th><th>新版最低</th><th>新版整体</th><th>新画面平均像素差</th></tr></thead><tbody>
${front
  .slice(1)
  .map(
    (r, i) =>
      `<tr><td>${Math.round((r.live.yaw * 180) / Math.PI)}°</td><td>${pct(previous[i + 1].low[0])}</td><td>${pct(r.low[0])}</td><td>${pct(r.ratio)}</td><td>${r.mean.toFixed(2)} / 255</td></tr>`,
  )
  .join("")}</tbody></table></div>
<p>桌面画布为 ${front[0].w} × ${front[0].h}，窄屏模拟为 ${small[0].w} × ${small[0].h}。在固定机位、关闭景物动画的条件下，用拖动末帧与停稳帧的绿色通道边缘强度之比检查瞬时发糊。按 96 × 96 像素分区，排除停稳后边缘强度低于阈值的大片空白。窄屏五次旋转的最低值为 ${pct(Math.min(...small.slice(1).map((r) => r.low[0])))}。该指标衡量前后变化，远山本身的软硬仍需看截图。</p>
<h2>全分辨率快转</h2>
<div class="wrap"><table><thead><tr><th>山峰</th><th>旧版中位</th><th>新版中位</th><th>新版 P95</th><th>旧版最慢</th><th>新版最慢</th></tr></thead><tbody>
${["0906", "0803", "0801"]
  .map((k) => {
    const a = oldTime[k].interval,
      b = timing[k].interval;
    return `<tr><td>M-${k}</td>${[a[0], b[0], b[1], a[2], b[2]].map((n) => "<td>" + n.toFixed(1) + "</td>").join("")}</tr>`;
  })
  .join("")}</tbody></table></div>
<p>单位为毫秒，越低越流畅。RTX 2060 上用 Chromium 测试，三条航线均为 1560 × 1014，先预热 10 帧，再统计 40 次快速往返拖动的画面提交间隔。等待显卡的时间计入间隔。另测 24 组同机位旋转、缩放和组合操作，最弱局部保留率为 ${pct(Math.min(...paired.filter((r) => r.worst).map((r) => r.worst[0])))}。</p>
<p>正反向山地与瀑布四条压力航线的最长提交间隔分别为 ${flight.map((s) => s.drawWorst).join("、")} 毫秒。合计缺失 ${flight.reduce((v, s) => v + s.displayGaps, 0)} 次应显示的地形。其他设备、不同角度和冷缓存下的耗时会变化。</p>
<h2>128 座山逐峰检查</h2>
<p>原先第 13 档低于第 4 档的 ${group.length} 座山中，${target.length} 座在同机位比上版提高，提升中位数为 ${overview.median}。目前仍有 ${lower.length} 座的第 13 档低于第 4 档。以 569 × 379 画布缩样至 180 × 120 后计算相邻像素绿色通道水平与垂直差值的平均和。不同倍数取景范围会变化，这个数值无法衡量与原作的相似度。</p>
<header><select id="filter" aria-label="筛选山峰"><option>全部山峰</option><option>上版偏弱的山峰</option><option>新版仍低于第 4 档</option></select><small>山峰链接使用本机预览服务</small></header>
<div class="wrap"><table><thead><tr><th>编号</th><th>旧版第 13 档</th><th>新版第 13 档</th><th>变化</th><th>新版第 4 档</th></tr></thead><tbody>${records.map((r) => `<tr data-weak="${+r.weak}" data-low="${+(r.now < r.mid)}"><td><a href="http://127.0.0.1:4188/forms.html?angle=brush&step=13#${r.k}">${r.k}</a></td><td>${r.was.toFixed(2)}</td><td>${r.now.toFixed(2)}</td><td>+${pct(r.ratio - 1)}</td><td>${r.mid.toFixed(2)}</td></tr>`).join("")}</tbody></table></div>
<p>中景模型对照了 ${arc.front.toLocaleString("en-US")} 条正面高斯记录，原登记顺序和内容一致。背面补植沿用 ${arc.trees.toLocaleString("en-US")} 棵已有树木。比对只覆盖模型数据，背面构图无法由单幅原作直接验证。</p>
</main>
<script>
const shots=${JSON.stringify(photos)};
const el=id=>document.getElementById(id);
const draw=t=>{el('slider').value=t;el('pair').style.setProperty('--split',t+'%');el('left').hidden=t<14;el('right').hidden=t>86};
for(const row of shots)el('pick').append(new Option(row.name));
el('pick').onchange=()=>{const row=shots[el('pick').selectedIndex];el('earlier').src=row.left;el('later').src=row.right;el('note').textContent=row.note;el('pair').style.width=el('pick').selectedIndex>4?'620px':'100%';draw(50)};
el('pick').onchange();el('slider').oninput=e=>draw(e.target.value);
el('old').onclick=()=>draw(100);el('new').onclick=()=>draw(0);el('half').onclick=()=>draw(50);
el('filter').onchange=e=>{const n=e.target.selectedIndex;for(const r of document.querySelectorAll('[data-weak]'))r.hidden=(n===1&&!+r.dataset.weak)||(n===2&&!+r.dataset.low)};
</script></html>`;
fs.writeFileSync(root + "验收报告.html", report);
console.log(overview);
