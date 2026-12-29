import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v15/";
const read = (k) => JSON.parse(fs.readFileSync(root + k + ".json"));
const save = (name, v) => fs.writeFileSync(root + name, v);
const verified = (k) => {
  const q = read(k);
  assert(q.passed, k);
  return q;
};
const texture = verified("texture").summary,
  nibs = verified("nibs").summary;
const models = verified("models").summary,
  runs = verified("runs").summary;
const sweep = read("after-sweep").summary,
  scan = read("scan").summary;
const sky = verified("heights").views,
  macro = verified("macro").cases;
const falls = verified("water/data").views,
  gestures = verified("gestures").tests;
const clearance = verified("clearance"),
  pairs = read("pairs"),
  same = read("same");
const app = verified("../results"),
  shots = verified("after/slopes").items;
assert.equal(texture.same, 128);
assert.equal(models.peaks, 128);
assert.equal(sweep.downshifts + sweep.missed + sweep.targetDrops, 0);
assert.equal(scan.largeRatios + scan.below, 0);
assert.equal(runs.direct, 104);
assert.equal(runs.risk, 133);
assert.equal(clearance.ok, 26624);
assert.equal(Object.keys(falls).length, 11);
assert.equal(macro.length, 3);
assert.equal(gestures.length, 8);
assert(pairs.complete && !pairs.errors.length && pairs.pairs.length === 7);
for (const q of pairs.pairs) {
  assert(q.targetMotion < 1e-5);
  if (q.id.startsWith("M")) assert(Math.abs(q.a.depth / q.c.depth - 1) < 0.03);
  else assert(q.eyeMotion < 1e-6);
}
assert(!same.errors.length && same.eyeDifference < 1e-5);
for (const suffix of ["", "-off"])
  for (const key of ["join", "clouds", "rock", "peaks"])
    assert.deepEqual(
      same["from-item" + suffix][key].toSorted(),
      same["from-scene" + suffix][key].toSorted(),
    );
for (const q of Object.values(sky)) if (q.overview) assert.equal(q.all, 36);
assert(sky.high.eye[1] > 650 && sky.high.all === 36);
const flights = ["repeat", "after"].flatMap((k) =>
  verified(k + "-rapid").tests.map(({ stats: q, rows }) => {
    assert(q.travel > 1100 && q.settled && q.gaps === 0);
    let maxWait = 0,
      wait = 0;
    rows.forEach((r, i) => {
      const absent = r.request.some(
        (s) => s.startsWith("peak") && !r.display.includes(s),
      );
      if (absent) wait += r.t - (rows[i - 1]?.t ?? 0);
      else wait = 0;
      maxWait = Math.max(maxWait, wait);
    });
    return {
      frames: q.frames,
      displayGaps: q.displayGaps,
      maxWait: Math.round(maxWait),
      stalls: q.stalls,
    };
  }),
);
const total = flights.reduce((s, r) => s + r.frames, 0);
const late = flights.reduce((s, r) => s + r.displayGaps, 0);
const report = {
  texture,
  nibs,
  models,
  runs,
  sweep,
  scan,
  flights,
  passed: true,
};
save("inspection.json", JSON.stringify(report, null, 1));
const pic = (path) =>
  "data:image/" +
  (path.endsWith(".webp") ? "webp" : "jpeg") +
  ";base64," +
  fs.readFileSync(path).toString("base64");
const dataset = Object.keys(shots)
  .sort()
  .map((id) => {
    const image = (folder, angle) =>
      pic(root + folder + "/" + id + "-" + angle + ".jpg");
    return {
      id,
      source: pic("public/register/peaks/" + id + "-source.webp"),
      front: image("after", "front"),
      back: image("after", "back"),
      old: image("../v14/after", "brush"),
      brush: image("after", "brush"),
      macro: image("after", "macro"),
      ref: fs.existsSync(root + "before/" + id + "-macro.jpg")
        ? image("before", "macro")
        : null,
    };
  });
const f = (n) => n.toLocaleString("zh-CN");
const details = [
  [
    "原画正面",
    f(models.front) +
      " 个正面高斯通过哈希校验。128 张正面截图与第十四版逐字节一致。",
  ],
  [
    "背坡皴纹",
    f(nibs.marks) +
      " 道长笔按比例拆分，新生成的高斯局部 X 与 Y 轴半径比最大为 " +
      nibs.newMax +
      "。此数据不代表屏幕投影长宽比。",
  ],
  [
    "同机位对照",
    "128 组近景的平均纹理方向一致性从 " +
      texture.brush.before +
      " 变为 " +
      texture.brush.after +
      "，其中 " +
      texture.brush.lower +
      " 组下降。8 组极近景从 " +
      texture.macro.before +
      " 变为 " +
      texture.macro.after +
      "。该指标衡量局部纹理偏向同一方向的程度，天然山脊和树枝也会影响它。",
  ],
  [
    "缩放与地形",
    f(sweep.samples) +
      " 个缩放采样未检测到模型降级或丢失。" +
      f(clearance.ok) +
      " 个机位通过地形检查，复测 " +
      runs.risk +
      " 次切换与 " +
      runs.direct +
      " 个直接入口。",
  ],
  [
    "快速飞行",
    "每次为资源请求增加 200 毫秒延迟，沿相反方向各飞两次。" +
      total +
      " 个采样中，资源缺失 0 帧，显示队列未赶上请求的有 " +
      late +
      " 帧，最长连续 " +
      Math.max(...flights.map((v) => v.maxWait)) +
      " 毫秒。",
  ],
  [
    "交互与动效",
    "测试正放、倒放、环绕、飞行、双指缩放及 11 处瀑布，三个窗口宽度均能进入极近视角。全卷俯览与高处机位都加载了 36 段地景。",
  ],
];
save(
  "验收报告.html",
  `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>千里江山图 · 背坡近观</title><style>
*{box-sizing:border-box}body{margin:auto;padding:4vw;max-width:1210px;color:#163f3a;background:#f7f3e8;font:16px/1.7 "Songti SC",SimSun,serif}
h1{font-size:clamp(29px,4.4vw,56px);letter-spacing:.1em;font-weight:500;line-height:1.25;margin:10px 0 18px}
small{font:14px/1.6 system-ui;color:#8c4837;letter-spacing:.14em}
header,nav,.group{display:flex;align-items:center;flex-wrap:wrap;gap:8px}header,nav{justify-content:space-between}
nav{margin:22px 0 14px;border-top:1px solid #b6bdab;padding-top:18px}
button,select{font:inherit;color:inherit;border:1px solid #9fab9d;padding:5px 13px;background:transparent;border-radius:3px;cursor:pointer}button[aria-pressed=true]{background:#174743;color:white}button:hover{border-color:#163f3a}
main{display:grid;grid-template-columns:1fr 1fr;gap:14px}figure{margin:0}img{display:block;width:100%;aspect-ratio:1.5;object-fit:contain;background:#eee5cd}
figcaption{padding:7px 0;color:#365348}p{margin:6px 0;color:#556058}article{display:grid;grid-template-columns:120px 1fr;gap:15px;border-top:1px solid #ccc9b9;padding:12px 0}h2{font-weight:500;margin-top:30px}strong{color:#853f30}a{color:inherit}
@media(max-width:690px){main{grid-template-columns:1fr;gap:3px}article{grid-template-columns:1fr;gap:0}button,select{font-size:15px;padding:6px 10px}nav{gap:13px}}
</style>
<header><small>千里江山图　／　第十五版</small><small id="number"></small></header>
<h1>背坡近观</h1>
<p>原卷记录了山体正面。侧背坡的体积、笔触与色层根据原画推演，无法逐像素核对。</p>
<nav><div class="group"><button id="prev">上一座</button><select id="pick" aria-label="选择山峰"></select><button id="next">下一座</button></div>
<div class="group"><button data-mode="brush">皴纹</button><button data-mode="macro">极近</button><button data-mode="shape">山势</button><button data-mode="front">原画</button></div></nav>
<main><figure><img id="left" alt="参照"><figcaption id="l"></figcaption></figure>
<figure><img id="right" alt="新版本"><figcaption id="r"></figcaption></figure></main>
<p id="note"></p>
<h2>验收记录</h2>
${details.map(([k, v]) => "<article><strong>" + k + "</strong><div>" + v + "</div></article>").join("")}
<p>截图来自同一浏览器的 480 × 320 画布，桌面和手机交互另行测试。图片为静态验收记录，实时渲染请打开网页。</p>
<script>
const data=${JSON.stringify(dataset)}, el=id=>document.getElementById(id);
const choice=el("pick"), buttons=document.querySelectorAll("[data-mode]");
for(const x of data) choice.add(new Option(x.id,x.id));
let mode="brush";choice.value="M-0206";
function show(){
 const s=data[choice.selectedIndex],pair=({
  brush:[s.old,s.brush,"第十四版 · 背坡皴纹","第十五版 · 同机位","从皴纹机位连续放大四次。"],
  macro:s.ref?[s.ref,s.macro,"第十四版 · 极近","第十五版 · 同机位","从皴纹机位连续放大九次。"]:[s.brush,s.macro,"第十五版 · 近景","第十五版 · 极近","这处山峰仅存新版极近景，左右展示同一版本的两档倍率。"],
  shape:[s.front,s.back,"登记正面","背坡推演","正反两面来自同一组三维高斯。"],
  front:[s.source,s.front,"原卷局部","单座山体 · 正面","原卷局部包含邻近山体、树木与绢底。"]
 })[mode];
 el("left").src=pair[0];el("right").src=pair[1];el("l").textContent=pair[2];el("r").textContent=pair[3];el("note").textContent=pair[4];
 el("number").textContent=(choice.selectedIndex+1)+" / "+data.length;
 for(const b of buttons)b.setAttribute("aria-pressed",b.dataset.mode===mode);
}
choice.onchange=show;
function move(n){choice.selectedIndex=(choice.selectedIndex+n+data.length)%data.length;show()}
el("prev").onclick=()=>move(-1);el("next").onclick=()=>move(1);
for(const b of buttons)b.onclick=()=>{mode=b.dataset.mode;show()};
show();
</script></html>`,
);
console.log("Validated", dataset.length, flights);
