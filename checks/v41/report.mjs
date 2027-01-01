import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const root = "checks/v41/";
const read = (path) => JSON.parse(fs.readFileSync(root + path + ".json"));
const old = read("before/poses"),
  desk = read("desk/poses"),
  phone = read("phone/poses");
const chroma = read("home/pigment");
const fmt = (n) => n.toFixed(2);
const photo = async (id) =>
  "data:image/jpeg;base64," +
  (
    await sharp(root + id + ".jpg")
      .resize(1120)
      .jpeg({ quality: 90 })
      .toBuffer()
  ).toString("base64");
const shots = [];
for (const row of [...desk, ...phone]) {
  assert.equal(row.first.changed + row.stable.changed, 0);
  assert.deepEqual(row.a.eye, row.b.eye);
  assert.deepEqual(row.a.assets, row.d.assets);
}
for (const [id, title] of [
  [18, "云起千峰"],
  ["home", "首页"],
  ["wheel", "滚轮进入"],
  [3.5, "水村初见"],
  [8.3, "长桥卧波"],
  [14, "溪山叠瀑"],
  [24, "平湖远帆"],
  [28, "曲桥归岫"],
]) {
  const pair = [];
  for (const [set, dir] of [
    [old, "before"],
    [desk, "desk"],
  ]) {
    const row = set.find((x) => x.entry === id);
    pair.push({
      imgs: await Promise.all(
        ["a", "d"].map((x) => photo(dir + "/" + id + "-" + x)),
      ),
      fov: fmt(row.a.fov) + "° → " + fmt(row.d.fov) + "°",
      mae: fmt(row.stable.mae),
    });
  }
  shots.push({ title, pair });
}
const views = [];
for (const angle of [
  0, 3, 6, 15, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360,
]) {
  const id = angle ? "a" + angle : "first";
  const { pair } = chroma.find((x) => x.name === id);
  views.push({
    angle,
    c: pair.map((x) => fmt(x.rock.c)),
    imgs: await Promise.all(
      ["old", "home"].map((set) => photo(set + "/" + id)),
    ),
  });
}
const front = chroma.find((x) => x.name === "first").pair;
const back = chroma.find((x) => x.name === "a180").pair;
const contrast = front.map((item, i) => Math.abs(item.rock.c - back[i].rock.c));
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>千里江山图 · 转镜设色复核</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f2e8;color:#1e3735;font:16px/1.7 "Microsoft YaHei",sans-serif}
main{width:min(94%,1380px);margin:auto;padding:36px 0 60px}h1,h2{font-family:STSong,SimSun,serif;line-height:1.35;margin:8px 0 12px}
h1{font-size:clamp(30px,4.6vw,52px);font-weight:500}h2{font-size:26px;font-weight:600}
small{color:#86502c;letter-spacing:3px}p{margin:.5em 0;max-width:75ch;color:#435651}
section{border-top:1px solid #bac3b5;padding:20px 0 8px;margin-top:24px}
header,nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{justify-content:space-between}button,select{appearance:auto;cursor:pointer;color:inherit;background:#fff9ec;padding:8px 16px;border:1px solid #a6ad9f;border-radius:5px;font:inherit;font-size:15px}
button[aria-pressed=true]{background:#194f47;color:#fff9ea;border-color:#194f47}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:13px 0}
figure{margin:0;position:relative}figcaption{position:absolute;top:10px;left:10px;background:#102f2cdd;color:#fcf7df;padding:3px 10px;font-size:14px;border-radius:3px}
img{display:block;width:100%;aspect-ratio:1200/780;border-radius:5px;background:#c8b28b}
output{display:block;color:#7b4528;margin:8px 0;font-variant-numeric:tabular-nums}
input{accent-color:#194f47;width:100%;cursor:pointer}footer{margin-top:24px;font-size:14px;border-top:1px solid #bac3b5;padding-top:14px}
@media(max-width:720px){main{padding-top:20px}.grid{grid-template-columns:1fr;gap:9px}nav{gap:6px}button,select{padding:7px 10px}p,output{font-size:14px}}
</style></head><body><main>
<small>千里江山图　／　第四十一版</small><h1>转动镜头，细看山色</h1>
<p>对照取自网页实际渲染的三维高斯场景。首屏和六章保留各自的取景与调色，接手环绕时沿用当前设置。</p>
<section>
<header><h2>首次拖动前后</h2><nav><select id="scene" aria-label="选择章景"></select><button id="prev">旧版</button><button id="next">新版</button></nav></header>
<p>将镜头拖动 4 像素并立即退回原位。切换版本，观察同一画面中的山脊、山脚和远处绢色。</p>
<div class="grid"><figure><img id="start" alt="拖动前"><figcaption>拖动前</figcaption></figure><figure><img id="rest" alt="回到原位"><figcaption>回到原位</figcaption></figure></div>
<output id="data"></output>
<p>桌面及模拟手机各测 8 个入口，关闭水流等动画。新版接管首帧和稳定帧均与拖动前逐像素一致。数值取自未压缩画布，页面展示的是压缩预览。</p>
</section>
<section><header><h2>环绕时的石青与赭色</h2><nav><button id="front">正面</button><button id="side">侧面</button><button id="back">背面</button></nav></header>
<p>拖动滑块查看首页一周内的 16 个角度。两幅图的相机位置相同，水流与树木动画保持开启。</p>
<div class="grid"><figure><img id="old" alt="旧版环绕"><figcaption>旧版</figcaption></figure><figure><img id="now" alt="新版环绕"><figcaption>新版</figcaption></figure></div>
<input id="arc" aria-label="环绕角度" type="range" min="0" max="15" value="9" step="1">
<output id="info"></output>
<p>这组机位中，首屏和背面的山石平均色度差从 ${fmt(contrast[0])} 缩小到 ${fmt(contrast[1])}。</p>
<p>色度取山石区域每个像素 RGB 最大值与最小值之差的平均值，范围为 0 至 255。它用于观察大面积褪色，无法衡量所有局部差异。</p>
</section><footer>原画没有记录侧面和背面。推演坡面沿用附近山峰的正面色样，山体转动时会露出不同的遮挡关系与色带。此页用于离线对照。</footer>
</main><script>
const shots=${JSON.stringify(shots)},views=${JSON.stringify(views)};
const el=id=>document.getElementById(id);
let selected=1;
shots.forEach(s=>el('scene').add(new Option(s.title)));
function draw(){
 const item=shots[el('scene').selectedIndex].pair[selected];
 el("start").src=item.imgs[0];el("rest").src=item.imgs[1];
 el("data").textContent="视场角　"+item.fov+"　｜　平均每色道绝对差　"+item.mae+" / 255";
 el('prev').setAttribute("aria-pressed",selected===0);el('next').setAttribute("aria-pressed",selected===1);
}
function ring(){
 const view=views[+el('arc').value];
 el('old').src=view.imgs[0];el('now').src=view.imgs[1];
 el('info').textContent="环绕 "+view.angle+"°　｜　山石平均色度　旧版 "+view.c[0]+"　新版 "+view.c[1];
 for(const [i,id] of [[0,'front'],[90,'side'],[180,'back']])el(id).setAttribute('aria-pressed',i===view.angle);
}
el('prev').onclick=()=>{selected=0;draw()};el('next').onclick=()=>{selected=1;draw()};el('scene').onchange=draw;
for(const [i,id] of [[0,'front'],[90,'side'],[180,'back']])el(id).onclick=()=>{el('arc').value=views.findIndex(v=>v.angle===i);ring()};
el('arc').oninput=ring;draw();ring();
</script></body></html>`;
fs.writeFileSync(root + "第四十一版网页验收.html", html);
