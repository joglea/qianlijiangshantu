import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v27/";
const read = (key) => JSON.parse(fs.readFileSync(root + key + ".json"));
const a = read("baseline/metrics"),
  b = read("final/metrics"),
  t0 = read("control-time/metrics"),
  t1 = read("final-time/metrics");
const all = read("full"),
  visible = read("summits"),
  dolly = read("dolly"),
  turn = read("release-turn"),
  motion = read("release-motion/data");
const ids = ["0906", "0803", "0801"];
const pct = (n) => (n * 100).toFixed(1) + "%";
const cases = [
  "小角度旋转",
  "快转",
  "反向快转",
  "缩小",
  "放大",
  "旋转并缩小",
  "旋转并放大",
  "急转",
];
const photo = (set, id, i, j) =>
  "data:image/jpeg;base64," +
  fs.readFileSync(root + set + "/" + id + "-" + i + "-" + j + ".jpg", "base64");
const samples = [];
for (const id of ids) {
  assert.equal(b[id].results.length, 8);
  for (let [i, q] of b[id].results.entries()) {
    const old = a[id].results[i],
      r = q.stable / old.stable;
    assert(
      q.same &&
        q.sort.active &&
        q.worst[0] > 0.95 &&
        q.avgDiff < 3.8 &&
        r > 0.94 &&
        r < 1.1,
    );
    samples.push({
      name: "M-" + id + "　" + cases[i],
      before: pct(old.worst[0]),
      after: pct(q.worst[0]),
      gap: [old.avgDiff, q.avgDiff],
      static: pct(r),
      imgs: ["baseline", "final"].flatMap((set) =>
        [0, 1].map((j) => photo(set, id, i, j)),
      ),
    });
  }
}
const keys = Object.keys(all.records).sort();
assert.equal(keys.length, 128);
assert(
  all.passed && turn.passed && motion.passed && visible.passed && dolly.passed,
);
for (const row of Object.values(all.records))
  for (const z of [4, 9, 13]) assert.equal(row[z].pair, 1);
assert(
  turn.cases
    .flatMap((c) => c.rows)
    .every((r) => r.samePose && r.full && r.ratio > 0.95),
);
assert(
  motion.cases.every(
    (c) =>
      c.full &&
      c.ratio > 0.85 &&
      Math.min(...c.local) > 0.85 &&
      c.absent.every((a) => a.total > 0 && !a.overlap && a.minGap > 0),
  ),
);
const flow = read("flow"),
  transition = read("transition");
assert(flow.passed && Object.keys(flow.views).length === 11);
assert(transition.passed && transition.results.length === 2);
const trials = process.argv.slice(2);
assert(trials.length);
const timed = trials.flatMap((name) => {
  let o = read(name + "-rapid");
  assert(!o.errors.length);
  return o.tests.map(({ stats: s }) => {
    assert(s.settled && !s.gaps && !s.missing.length);
    const route = {
      5150: "山地正向",
      10150: "山地反向",
      5440: "瀑布航线 A",
      9610: "瀑布航线 B",
    }[s.start];
    return [name, route, s.drawP95, s.drawWorst, s.drawStalls, s.displayGaps];
  });
});
const rows = (rr) =>
  rr
    .map((r) => "<tr>" + r.map((x) => "<td>" + x + "</td>").join("") + "</tr>")
    .join("");
const comparisons = ids.map((id) => {
  const p = t0[id].interval,
    q = t1[id].interval;
  return ["M-" + id, ...[0, 1, 2, 3].map((j) => p[j] + " → " + q[j])];
});
const softer = keys.filter(
  (id) => all.records[id][13].edge < all.records[id][4].edge,
).length;
const viewer = keys.map((k) => {
  let r = all.records[k];
  return [
    k,
    ...[4, 9, 13].map((z) => r[z].edge),
    ...[4, 9, 13].map((z) => r[z].cells),
  ];
});
const html = `<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 第二十七版验收</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f6ee;color:#183f3b;font:16px/1.75 system-ui,"Microsoft YaHei",sans-serif}header{background:#123f3d;color:#fff7e1;padding:30px 0}main,header>div{width:min(1000px,93%);margin:auto}h1,h2{font-family:serif;line-height:1.4}h1{font-size:clamp(24px,3vw,42px);margin:10px 0}h2{margin:20px 0 8px;font-size:23px}header small{letter-spacing:.14em;color:#dfc594}small{font-size:14px}p{margin:9px 0}section{border-bottom:1px solid #c1d1c6;padding:10px 0 25px}b{color:#9c4a23}a{color:#176455}.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}select,button{border:1px solid #77958a;border-radius:4px;font:inherit;background:#fffdf5;color:#21483e;padding:5px 9px;max-width:100%;cursor:pointer}#view{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}figure{margin:0}img{width:100%;display:block}figcaption{text-align:center;font-size:14px;margin-top:4px}table{width:100%;border-collapse:collapse;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}td,th{border-bottom:1px solid #cdd6c9;text-align:right;padding:6px 10px}th{position:sticky;top:0;background:#e2ebe2}tr>*:first-child{text-align:left}.wrap{overflow:auto;max-height:430px}#values{border-left:3px solid #326453;background:#e4eee3;padding:10px 14px}summary{cursor:pointer;color:#20675e;margin:16px 0}.hold{color:#84552a}@media(max-width:765px){#view{grid-template-columns:1fr 1fr}td,th{padding:5px}}@media(min-width:766px){#view.large{grid-template-columns:1fr 1fr}}
</style><header><div><small>千里江山图　 ·　 第二十七版　 /　 网页实测</small>
<h1>旋转、放大与高速飞行</h1>三峰 24 组原尺寸画布对照　 ·　 128 峰 384 组近观对照　 ·　 保留真实三维高斯</div></header>
<main>
<section><h2>同一机位，操作后和停稳后</h2>
<div class="bar"><button id="prev">上一组</button><select id="choice" aria-label="切换测试"></select><button id="next">下一组</button><button id="enlarge">切换大图</button></div>
<div id="view"></div><p id="values"></p>
<p>重点看 M-0906 快转时中间偏下的岩棱。四张裁图在两版中取自相同位置。该例包含原先最弱的 96 × 96 区域。其他机位展示固定位置，最弱区可能在裁图外。测量使用 JPEG 编码之前的画布数据。</p>
<p><small>以 1200 × 780 视口、1560 × 1014 画布复测，关闭风水动画。每段连续输入结束后立即取帧，与同一机位加载停稳后比较。绿色通道轻度平滑后取横纵相隔 3 像素的绝对梯度，忽略缺乏纹理的区域。差值为 0–255 的平均绝对差，显示至小数点后两位。边缘比接近 100% 代表同一机位稳定，不能量化原画还原度。</small></p>
</section>
<section><h2>连续绕山的耗时</h2>
<div class="wrap"><table><tr><th>试点山峰</th><th>中位数</th><th>P95</th><th>最慢</th><th>平均</th></tr>${rows(comparisons)}</table></div>
<p>单位为毫秒，左边为第二十六版，右边为第二十七版正式构建。独立测试不读回画面，每条路径预热 10 步，连续往复 40 步，取浏览器动画回调间隔。<b>极近绕山仍可能卡顿。</b> M-0803 的中位帧间隔由 ${t0["0803"].interval[0]} 升至 ${t1["0803"].interval[0]} 毫秒。M-0906 快速绕转时最慢一帧为 ${t1["0906"].interval[2]} 毫秒。这里的压力测试与下面的键盘高速航线分开统计。</p>
<h2>正式网页高速航线</h2>
<div class="wrap"><table><tr><th>批次</th><th>航线</th><th>绘制 P95 / ms</th><th>最慢 / ms</th><th>超过 160 ms</th><th>显示缺项计数</th></tr>${rows(timed)}</table></div>
<p><small>本机 RTX 2060，Chromium。开启动画，模型请求额外延迟 350 毫秒。记录提交绘制间隔，包含起飞首帧。长帧指超过 160 毫秒的绘制间隔。拆分着色器前的一次山地复测出现过 254 毫秒长帧，显卡队列当时仍有任务。表中列出拆分后的复测，不能据此排除偶发长帧。移动端验证使用浏览器模拟尺寸，未做手机真机性能测试。</small></p>
</section>
<section><h2>128 座山的验收范围</h2>
<p>逐座打开正面、侧面、背坡、皴纹，再在第 4、9、13 档检查操作帧与停稳帧。三档共 384 对，测得的边缘指标均一致。这里采用独立山体浏览页 569 × 379 画布，缩至 180 × 120 做全图检查。另用 6 个场景验证 48 个连续输入帧，并检查了 ${dolly.samples.toLocaleString("en-US")} 个相机位置。11 处瀑布的水束、飞溅、水雾、涟漪与循环回放均通过独立检查。390 和 1000 像素宽的视口通过环绕与飞行切换测试。</p>
<p>数字相同表示同机位没有测到迟来的清晰度变化。跨倍率时取景内容也在变，有 ${softer} 座山的第 13 档整体边缘对比仍低于第 4 档，单凭跨倍率对比无法判断细节损失。侧背岩层与细微皴纹由三维模型推演。</p>
<details><summary>逐峰查看各档停稳帧边缘指标与子高斯数量</summary><div class="wrap"><table><tr><th>编号</th><th>第 4 档</th><th>第 9 档</th><th>第 13 档</th><th>数量 4</th><th>数量 9</th><th>数量 13</th></tr>${rows(viewer)}</table></div></details>
<p>模型在加载时建立空间索引。近景转动时，根据当前相机重新投影和排序。重复出现的岩石可以直接使用缓存的子高斯。高速移动时由 Spark 异步排序。没有使用平面视频、精灵或普通点云。</p>
</section></main>
<script>
const sample=${JSON.stringify(samples)};
const menu=document.getElementById('choice'),view=document.getElementById('view');
sample.forEach((s,i)=>menu.add(new Option(s.name,i)));
function draw(){
const s=sample[menu.selectedIndex];
view.replaceChildren();s.imgs.forEach((url,i)=>{let f=document.createElement('figure'),im=new Image(),cap=document.createElement('figcaption');im.src=url;im.alt=cap.textContent=['上一版 · 操作帧','上一版 · 停稳','本版 · 操作帧','本版 · 停稳'][i];f.append(im,cap);view.append(f)});
document.getElementById('values').textContent='最弱区边缘比　'+s.before+' → '+s.after+'　　平均差值　'+s.gap.map(x=>x.toFixed(2)).join(' → ')+'　　本版停稳帧全图边缘强度为上版的 '+s.static}
menu.onchange=draw;document.getElementById('prev').onclick=()=>{menu.selectedIndex=(menu.selectedIndex+sample.length-1)%sample.length;draw()};
document.getElementById('next').onclick=()=>{menu.selectedIndex=(menu.selectedIndex+1)%sample.length;draw()};document.getElementById('enlarge').onclick=()=>view.classList.toggle('large');
menu.selectedIndex=1;draw();
</script></html>`;
fs.writeFileSync(root + "验收报告.html", html);
console.log(
  "Verified",
  samples.length,
  keys.length,
  turn.cases.length,
  timed.length,
);
