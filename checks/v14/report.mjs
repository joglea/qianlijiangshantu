import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v14/",
  data = (f) => JSON.parse(fs.readFileSync(root + f + ".json")),
  pic = (f) => fs.readFileSync(root + f + ".jpg"),
  url = (f) => "data:image/jpeg;base64," + pic(f).toString("base64");
const book = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const before = data("before/slopes"),
  after = data("after/slopes"),
  models = data("models"),
  run = data("runs"),
  water = data("water/data"),
  sky = data("heights"),
  sweep = data("../v13/after-sweep"),
  pairs = data("pairs"),
  same = data("same");
const a = data("before-rapid"),
  b = data("after-rapid"),
  scan = data("scan"),
  app = data("../results");
for (const q of [before, after, models, run, water, sky, a, b, app])
  assert(q.passed);
assert.equal(Object.keys(after.items).length, 128);
assert(pairs.complete && !pairs.errors.length && pairs.pairs.length === 7);
for (const q of pairs.pairs) {
  assert(q.targetMotion < 1e-5);
  if (q.id.startsWith("M")) assert(Math.abs(q.a.depth / q.c.depth - 1) < 0.03);
  else assert(q.eyeMotion < 1e-6);
}
assert(
  same.eyeDifference < 1e-5 &&
    same["from-item"].join.length > 0 &&
    same["from-item"].clouds.length > 0,
);
for (const suffix of ["", "-off"])
  for (const key of ["join", "clouds", "rock", "peaks"]) {
    assert.deepEqual(
      same["from-item" + suffix][key].toSorted(),
      same["from-scene" + suffix][key].toSorted(),
    );
  }
assert(sweep.summary.downshifts === 0 && data("../v13/clearance").ok === 26624);
assert.equal(scan.summary.largeRatios + scan.summary.below, 0);
assert.equal(run.summary.risk, 133);
assert.equal(run.summary.direct, 104);
for (const q of Object.values(sky.views)) if (q.overview) assert(q.all === 36);
assert(sky.views.high.eye[1] > 650 && sky.views.high.all === 36);
const extras = JSON.parse(fs.readFileSync("reverse14.json"));
const counts = [],
  ids = Object.keys(after.items).sort();
let frontSame = 0;
for (const id of ids) {
  const m = extras["peak" + id.slice(2)],
    title = book.find((o) => o.id === id).name;
  if (pic("before/" + id + "-front").equals(pic("after/" + id + "-front")))
    frontSame++;
  const ims = { front: [url("after/" + id + "-front")] };
  for (const mode of ["back", "brush", "side", "foot", "oblique", "above"]) {
    if (after.items[id][mode])
      ims[mode] = ["before", "after"].map((k) =>
        url(k + "/" + id + "-" + mode),
      );
  }
  counts.push({ id, title, trees: m.trees, ims });
}
assert.equal(frontSame, 128);
const speed = b.tests.map(({ stats, rows }, i) => {
  let ms = 0,
    max = 0,
    run = 0;
  for (const [j, r] of rows.entries()) {
    if (r.request.some((k) => k.startsWith("peak") && !r.display.includes(k))) {
      const elapsed = r.t - (rows[j - 1]?.t ?? 0);
      ms += elapsed;
      run += elapsed;
      max = Math.max(max, run);
    } else run = 0;
  }
  return {
    old: a.tests[i].stats.lateMs,
    new: stats.lateMs,
    render: ms,
    samples: stats.frames,
    late: stats.displayGaps,
    max,
    travel: stats.travel,
  };
});
assert(speed.length === 2 && speed.every((t) => t.new < t.old));
const result = {
  frontSame,
  counts: models.summary,
  handoff: run.summary,
  waterfalls: Object.keys(water.views).length,
  speed,
  views: Object.keys(sky.views).length,
  passed: true,
};
fs.writeFileSync(root + "inspection.json", JSON.stringify(result, null, 1));
console.log(result);
const renderRow = (a, b) => '<div class="row">' + a + b + "</div>";
const figure = (key, title) =>
  '<figure><img alt="' +
  title +
  '" src="' +
  url(key) +
  '"><figcaption>' +
  title +
  "</figcaption></figure>";
const opts = counts
  .map(
    (q) =>
      '<option value="' + q.id + '">' + q.id + "　" + q.title + "</option>",
  )
  .join("");
const streams = Object.keys(water.views)
  .sort()
  .map(
    (id) =>
      '<a href="http://127.0.0.1:4190/?item=' +
      id +
      '">' +
      figure(
        "water/" + id + "-a",
        id + "　" + book.find((o) => o.id === id).name,
      ) +
      "</a>",
  )
  .join("");
const doc = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 第十四版网页实测</title>
<style>body{margin:0;background:#f6f2e7;color:#163f37;font:16px/1.8 system-ui,"Microsoft YaHei",sans-serif}main{margin:36px auto 80px;width:min(1160px,93%);border-top:4px solid #184c45}h1,h2{font-family:SimSun,serif;line-height:1.38;font-weight:600;letter-spacing:.028em}h1{font-size:clamp(27px,4vw,47px);margin:.55em 0}h2{font-size:clamp(22px,3vw,31px);margin:.2em 0}small,figcaption{color:#75613f;font-size:14px}section,header{padding:27px 0;border-bottom:1px solid #afbdab}p{max-width:60em;margin:.65em 0}a{color:#17665c;text-underline-offset:4px}a:hover{color:#a24728}button,select{font:inherit;cursor:pointer;padding:.18em .67em;color:inherit;background:transparent;border:1px solid #96ac9b;border-radius:3px}nav,.buttons{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:16px 0}button[aria-pressed=true]{background:#19493f;color:#fff6df}select{max-width:100%}figure{margin:0;min-width:0}img{display:block;width:100%;cursor:zoom-in}figcaption{margin-top:4px}figure+figure{margin-top:12px}.row,.falls{display:grid;gap:14px;grid-template-columns:1fr 1fr;margin:14px 0}.row figure+figure{margin:0}.falls{grid-template-columns:repeat(3,1fr)}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:.58em .2em;border-bottom:1px solid #cec6ae}dialog{border:none;padding:0;max-width:96vw;background:none}dialog::backdrop{background:#081d1ad9}dialog img{object-fit:contain;max-height:92vh;cursor:zoom-out}.falls img{cursor:pointer}#duo img{aspect-ratio:3/2}@media(max-width:680px){.row{grid-template-columns:100%}.falls{grid-template-columns:1fr 1fr}table{font-size:13px}main{margin-top:15px}section,header{padding:19px 0}}</style>
<main><header><small>千里江山图　／　第十四版　／　交互网页验收</small><h1>全卷俯览与山体侧背坡</h1><p>128 个山体的标准正面截图与第十三版逐字节一致。极近处仍有方向性笔痕，快速飞行有一次绘制队列迟到。以下图片均来自真实网页，报告可离线查看。交互网页链接需启动本地预览。</p><nav><a href="http://127.0.0.1:4190/?view=overview">进入全景 ↗</a><a href="http://127.0.0.1:4190/?item=V-0402">亭下飞瀑 ↗</a></nav></header>
<section><small>01　／　单件山体</small><h2>逐山比较侧背坡</h2><p>从编号查找山峰，切换原正面、背坡与局部。放大的皴纹使用相同的预设和四次放大操作。部分机位另有侧面、俯视、坡脚和斜后方。</p>
<nav><select id="pick" aria-label="山体">${opts}</select><button id="prev">上一座</button><button id="next">下一座</button><a id="open">打开三维山体 ↗</a></nav>
<div class="buttons" id="angles"></div><div id="duo" class="row"></div><p id="legend"></p>
<p>新增 978,360 个岩片与皴纹高斯、863,880 个植被高斯。1,878 棵补树的根部取自背坡实际表面，位置由山体高度、坡度与间距推演，未计入原卷登记树木。正面一致只说明本轮未改变基准机位，不代表与原画逐像素相同。</p></section>
<section><small>02　／　全局与定位</small><h2>同一画心，两档视野</h2>
${figure("overview-1280", "顶部整卷与下方所选局部均由三维高斯绘制。滚轮或双指可放大。")}
${renderRow(figure("left-1280", "靠近左端"), figure("right-1280", "靠近右端"))}
<p>在 1280 × 800、390 × 844 和 320 × 568 三种视窗中，逐一核对 36 个画心分区、从两端选景、切入飞行与返回全景。飞行升高时云气与远景淡出减弱，高空取景保留观察目标。</p>
${figure("high", "从背坡上升后的高处实拍。与画心正交对照不同，此处保留了三维透视。")}</section>
<section><small>03　／　快速飞行</small><h2>提前载入并送入排序</h2><p>两条路线各约 1,120 个场景单位，给地形和山体请求人为增加 200 毫秒延迟。统计精细山峰模型已被请求但未加入场景的累计时间。另查本版 GPU 实际绘制列表。</p><table><thead><tr><th>起点 X</th><th>上版未到位</th><th>本版未到位</th><th>本版绘制迟到</th></tr></thead><tbody>${speed.map((t, i) => "<tr><td>" + b.tests[i].stats.start + "</td><td>" + t.old + " ms</td><td>" + t.new + " ms</td><td>" + t.late + " / " + t.samples + " 次</td></tr>").join("")}</tbody></table>
<p>首条路线在 M-0803 附近有一次绘制延迟，约 ${speed[0].render.toFixed(1)} 毫秒。场景数据抵达与 GPU 排序完成是两个环节。结果仅适用于这两条实测路线，弱网、骤然调头或低显存设备仍可能出现短时软化。</p></section>
<section><small>04　／　水势</small><h2>11 处瀑布与飞泉</h2><p>以下是静帧。点图可在本机进入对应三维场景。水丝和落点按原高斯位置运动，按 M 切换动静。逐处比较了两个动态时刻并复核关闭后的画面，11 处均有变化并恢复静态。另有两条只在原卷登记的溪流，未单独建模。</p><div class="falls">${streams}</div></section>
<section><small>05　／　回归检查</small><h2>环绕、遮挡与图层</h2>
<p>46,080 对相邻角度、26,624 个地形净空机位及 29,064 次缩放选模检查均通过。浏览器逐一复查 133 个单件切换和 104 个直接入口。切换时镜头和焦点最大位移均为 0。两条入口到达同一机位，衔接和云气图层一致。正放、倒放、移动端模拟和静态子目录部署均通过。</p>
${renderRow(figure("from-item", "从屋舍飞出"), figure("from-scene", "同机位普通飞行"))}
<small>桌面 Chromium · WebGL 2。没有在实体手机上测试性能。背坡体积、推演树木和极细石纹不能由单幅原卷唯一确定。未生成视频。</small></section></main><dialog><img alt="放大查看"></dialog>
<script>const peaks=${JSON.stringify(counts)};
const el=id=>document.getElementById(id);let view='back';const pick=el('pick');pick.value='M-0803';
function redraw(){let q=peaks[pick.selectedIndex];if(!q.ims[view])view='back';el('angles').replaceChildren();for(let [k,n] of Object.entries({front:'标准正面',back:'背坡',brush:'放大皴纹',side:'侧面',foot:'坡脚',oblique:'斜后',above:'俯视'})){if(!q.ims[k])continue;let b=document.createElement('button');b.textContent=n;b.setAttribute('aria-pressed',k===view);b.onclick=()=>{view=k;redraw()};el('angles').append(b)}
el('duo').replaceChildren();for(let j=0;j<2;j++){const f=document.createElement('figure'),i=document.createElement('img'),t=document.createElement('figcaption');i.src=q.ims[view][j]||q.ims[view][0];t.textContent=(j?'第十四版':'第十三版')+'　'+q.id+'　'+q.title;i.alt=t.textContent;f.append(i,t);el('duo').append(f)}
el('legend').textContent=q.id+'　推演树木 '+q.trees+' 棵　·　标准正面两次截图相同';el('open').href='http://127.0.0.1:4190/forms.html?angle='+view+'#'+q.id}
pick.onchange=redraw;for(const [name,d] of [['next',1],['prev',-1]])el(name).onclick=()=>{pick.selectedIndex=(pick.selectedIndex+d+128)%128;redraw()};redraw();
const box=document.querySelector('dialog');document.querySelector('main').onclick=e=>{if(e.target.tagName==='IMG'&&!e.target.closest('a')){box.firstElementChild.src=e.target.src;box.showModal()}};box.onclick=()=>box.close()</script></html>`;
fs.writeFileSync(root + "验收报告.html", doc);
