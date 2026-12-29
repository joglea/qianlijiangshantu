import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const path = "checks/v13/",
  read = (k) => JSON.parse(fs.readFileSync(path + k + ".json"));
const inspect = read("inspection"),
  runs = read("runs"),
  pair = read("pairs").pairs,
  same = read("same"),
  stats = read("audit").summary;
assert(inspect.passed);
const spare = Object.values(runs.transitions).filter(
  (t) => t.initialMAD !== undefined,
).length;
const doc = fs.readFileSync("checks/accept12/验收报告.html", "utf8");
const css = doc.match(/<style>[^]*?<\/style>/)[0];
const n = (x) => x.toFixed(2),
  labels = {};
let images = 0;
function figure(key, text) {
  const jpg = fs.readFileSync(path + key + ".jpg").toString("base64");
  images++;
  return (
    '<figure><button type="button" aria-label="放大查看 ' +
    text +
    '"><img alt="' +
    text +
    '" src="data:image/jpeg;base64,' +
    jpg +
    '"></button><figcaption>' +
    text +
    "</figcaption></figure>"
  );
}
const row = (a, b) => '<div class="row">' + a + b + "</div>";
const link = (q, txt) =>
  '<a href="http://127.0.0.1:4190/?' +
  q.replaceAll("&", "&amp;") +
  '" target="_blank" rel="noopener">' +
  txt +
  " ↗</a>";
const rock = pair.filter((q) => q.id.startsWith("M"));
const subjects = pair.filter((q) => !q.id.startsWith("M"));
const preview = ["M-0206-b", "H-0704-04-b", "T-0644-05-b", "B-0606-b"];
const tiles = [];
for (const [i, k] of preview.entries()) {
  const id = k.slice(0, -2),
    old = id === "H-0704-04" ? "H-0704-04-fly" : k;
  for (const [j, src] of ["../accept12/" + old, k].entries()) {
    const buf = await sharp(path + src + ".jpg")
      .resize(680, 425)
      .png()
      .toBuffer();
    tiles.push({ input: buf, left: 16 + j * 692, top: 74 + i * 438 });
  }
}
const title = Buffer.from(
  '<svg width="1404" height="69"><g font-size="26" font-family="Microsoft YaHei,SimSun" fill="#183933"><text x="17" y="46">第十二版　近景旋转与切入飞行</text><text x="709" y="46">第十三版　相同物件与操作</text></g></svg>',
);
await sharp({
  create: { width: 1404, height: 1828, channels: 3, background: "#f4efe1" },
})
  .composite([...tiles, { input: title, top: 0, left: 0 }])
  .jpeg({ quality: 95 })
  .toFile(path + "对照.jpg");
const oldPairs = read("../accept12/pairs").pairs;
const info = same["from-item"];
const p = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>千里江山图 · 第十三版网页验收</title>${css}
<style>h1{font-size:clamp(29px,4vw,48px)}b{color:#92502a}button{display:block}nav{display:flex;flex-wrap:wrap;gap:16px}figure img{width:100%;display:block}small{display:block}dialog img{width:auto;max-width:95vw;margin:auto}dialog{max-width:96vw}dialog button{cursor:zoom-out}a:focus-visible,button:focus-visible{outline:2px solid #ab622b}</style>
<main><header><small>千里江山图　／　V13　／　交互网页验收</small><h1>山体环绕与近距离飞行</h1>
<p><strong>上轮三项问题通过复验。</strong> 山体转角不再大幅跳动，受影响的 133 件物件在切入飞行时保住了机位和焦点，从屋舍飞离后也恢复了山脚设色和云气。</p>
<p>截图取自本地三维高斯网页，可点击放大，按 Esc 关闭。所有图片都已内嵌。下方网页入口需要运行 4190 端口的本地预览。</p>
<nav>${link("item=M-0206&angle=back", "山体")}${link("item=H-0704-04&study=close", "屋瓦")}${link("item=T-0302-34&study=crown", "树冠")}${link("item=B-0606&study=close", "舟船")}${link("item=H-0807-03&view=fly&angle=close", "山脚")}</nav></header>
<section><small>01　／　山石与转角</small><h2>同一取景高度，只转动 1°</h2>
<p>沿用上轮取景高度 24、俯仰设定 22°。对每座山以 1° 为步长计算一圈，共 46,080 对相邻角度。相邻距离比超过 2 的山峰由 51 处降至 0，最坏的比值为 ${inspect.summary.highestRatio.toFixed(4)}。另做了 26,624 次地形净空检查、29,064 次缩放选模检查，均通过。</p>
<p>以下三组为浏览器实际拖动。数字表示镜头到目标的距离，单位与三维场景一致。两列相差 1°，没有滚动缩放。</p>
${rock
  .map((t) => {
    const old = oldPairs.find((q) => q.id === t.id);
    return (
      "<p><strong>" +
      t.id +
      "</strong>　上版 " +
      n(old.a.depth) +
      " → " +
      n(old.c.depth) +
      "　　本版 " +
      n(t.a.depth) +
      " → " +
      n(t.c.depth) +
      "</p>" +
      row(
        figure(t.id + "-a", "第十三版　" + Math.round(t.a.yaw) + "°"),
        figure(t.id + "-b", "第十三版　" + Math.round(t.c.yaw) + "°"),
      )
    );
  })
  .join("")}
<details><summary>展开第十二版复现图</summary>${figure("../accept12/mountain", "第十二版三组转角实测")}</details>
<p>新镜头算法按邻近地形的连续高度抬升。高斯长轴两端加上独立的短笔触，近看时分段呈现石色和墨线。仍可见局部顺坡方向的拖痕。</p></section>
<section><small>02　／　单件进入飞行</small><h2>按一次 F，保留原有构图</h2>
<p>逐件生成和检查 ${stats.T} 棵树、${stats.H} 座房屋与 ${stats.B} 艘船。上一轮算出的 133 件风险物件均通过浏览器切换测试。最大镜头位移 ${n(runs.summary.worst)}，最大焦点偏移 ${n(runs.summary.drift)}。另测 104 个直接飞行入口，原有入口与风险物件可有重叠。</p>
${subjects.map(({ id }) => row(figure(id + "-a", id + "　单件环绕"), figure(id + "-b", id + "　按 F 后"))).join("")}
<details><summary>展开上轮飞行切换复现图</summary>${figure("../accept12/fly", "第十二版四组切换实测")}</details>
<p>快速切换时，异步排序可能晚于模型加载。复测中有 ${spare} 个机位首次截图的平均亮度差超过 1 级，单独延时复查。最终 133 组切换前后，缩小到 192 × 120 的灰度截图，平均绝对差最大为 ${inspect.summary.largestLumaChange.toFixed(2)} 级，满量程 255。该指标用于查找突变，不代表艺术相似度。</p></section>
<section><small>03　／　同一山脚的两条进入路径</small><h2>离开屋舍后恢复全景图层</h2>
<p>从 H-0807-03 飞离起始位置 ${n(same.distance)} 个场景单位，再用普通飞行复现相同位置、目标、朝向和视野。两次都加载了 ${info.join.length} 组山脚衔接和 ${info.clouds.length} 组云气，高斯总数均为 ${info.count.toLocaleString("en-US")}。按 V 以后两次都只关闭云气，衔接层保留。</p>
${row(figure("from-item", "从房屋飞出　开启云气"), figure("from-scene", "普通飞行　开启云气"))}
<details><summary>展开关闭云气的同机位对照</summary>${row(figure("from-item-off", "从房屋飞出　关闭云气"), figure("from-scene-off", "普通飞行　关闭云气"))}</details>
</section>
<section><small>04　／　极近景与原画依据</small><h2>近看瓦缘、枝叶、船舷与岩面</h2>
<p>下列为 19 个实测机位中的局部。明暗和轮廓取自基础高斯。补充笔画随原模型的三维方向排列，树木和船只沿用原来的动画。</p>
${row(figure("after/roof-x", "H-0704-04　瓦片边缘与檐口"), figure("after/twig-x", "T-0302-34　树干分枝"))}
${row(figure("after/crown-x", "T-0302-34　树冠与叶片"), figure("after/skiff-x", "B-0503　舷板与木纹"))}
${row(figure("after/awning-x", "B-0607　篷面与窗格"), figure("after/rock", "山石与坡脚"))}
${row(figure("after/side", "主峰侧望"), figure("after/backrange", "隔谷远望"))}
${figure("../v12/source", "原画定位　红框为物件登记范围")}
<p>原卷扫描图为 39,974 × 1,600 像素。屋舍 H-0704-04 的登记框只有 41 × 20 像素。原画能约束的是位置、轮廓、色调与笔意。被遮挡的背坡、瓦当内纹和叶脉等结构属于空间推演，无法证明与原画一比一相同。</p></section>
<section><small>05　／　逐件记录</small><h2>按物件编号核查</h2>
<p>以下缩略图依次列出 133 次切换后的飞行截图与 104 个直接入口的实测截图。工程包中保留对应原图。自动检查覆盖机位、净空、图层和高斯数据，未逐笔鉴定每件物件。</p>
${[1, 2, 3, 4].map((i) => "<details><summary>第 " + i + " 组　" + ((i - 1) * 60 + 1) + " 至 " + Math.min(237, i * 60) + "</summary>" + figure("proof-" + i, "飞行实测　第 " + i + " 组") + "</details>").join("")}</section>
<footer>桌面 Chromium 与 WebGL 2。完成 8 组滚轮和模拟双指缩放、4 组 360° 环绕、人物和树船动态、30 秒时间轴正放与倒放等网页检查。未进行实体手机性能验证。独立 PLY 保留基础模型，新增高斯在网页运行时生成。本轮未输出视频。</footer>
</main><dialog><button type="button" aria-label="关闭大图"><img alt=""></button><figcaption></figcaption></dialog>
<script>
const box=document.querySelector('dialog');
document.querySelectorAll('main button').forEach(b=>b.onclick=()=>{const i=b.firstElementChild;box.querySelector('img').src=i.src;box.lastElementChild.textContent=i.alt+'　·　点击关闭';box.showModal()});
box.onclick=()=>box.close();
</script></html>`;
fs.writeFileSync(path + "验收报告.html", p);
console.log("report", images, p.length);
