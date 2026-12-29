import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const read = (p) => JSON.parse(fs.readFileSync(p));
const items = read("public/register/items.json").items;
const log = read("checks/v7/paired.json");
assert(log.passed);
const images = [];
const { data, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
const embed = (bytes) => "data:image/jpeg;base64," + bytes.toString("base64");
for (let [id, title, note] of [
  [
    "H-0704-04",
    "坡上人家",
    "看中间的两间屋舍。调整立柱落点后，屋脊和窗格露出坡面，檐下的地形仍略陡。",
  ],
  [
    "T-0106-03",
    "岭上疏枝",
    "看山脊前的几株疏树。根部依原卷视线移到前坡，树枝从主干分出。",
  ],
  [
    "H-0880-01",
    "水村瓦垄",
    "看两栋村舍的屋面。近景补出屋脊和一行行瓦垄。原卷只提供轮廓和色调，瓦的数量是推演。",
  ],
  [
    "T-0141-07",
    "崖边山林",
    "看右侧山崖。沿原画视线重新找坡面，几棵原本藏在背后的树回到了近处。",
  ],
  [
    "T-0302-34",
    "松林根脚",
    "看画面靠下的树根与细枝。这一处树干原本离坡面较近，改动集中在树根分叉和附近地表。",
  ],
  [
    "T-0847-03",
    "半山独树",
    "这一株上轮待辨。本轮看清下段树干，按画中落点和偏斜重建，背面分枝为推演。",
  ],
  [
    "T-0147-04",
    "峭壁疏林",
    "看中央偏右的小树和脚下的青石。坡面沿原画视线收回后，可以看到从根须到树冠的分枝。进入近飞按 L，可在原位置切换两种地表。",
  ],
]) {
  assert(log.shots[id]);
  const o = items.find((o) => o.id === id);
  const [x, y, w, h] = o.box;
  const width = Math.max(
    156,
    Math.min(440, Math.round(Math.max(w * 2.7, h * 2.7))),
  );
  const height = Math.round(width * 0.67);
  const left = Math.max(
    0,
    Math.min(info.width - width, Math.round(x + w / 2 - width / 2)),
  );
  const top = Math.max(
    0,
    Math.min(info.height - height, Math.round(y + h / 2 - height / 2)),
  );
  const scan = await sharp(data, { raw: info })
    .extract({ left, top, width, height })
    .resize(520)
    .jpeg({ quality: 96 })
    .toBuffer();
  images.push({
    id,
    title,
    note,
    scan: embed(scan),
    old: embed(fs.readFileSync("checks/v7/old-" + id + ".jpg")),
    now: embed(fs.readFileSync("checks/v7/new-" + id + ".jpg")),
  });
}
fs.writeFileSync(
  "山林近飞-同机位对照.html",
  `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>山林近飞 · 同机位对照</title>
<style>
*{box-sizing:border-box} body{margin:auto;padding:clamp(14px,4vw,60px);max-width:1560px;background:#f4f0e3;color:#163f35;font:16px/1.65 'Songti SC','SimSun',serif}header{display:flex;align-items:center;gap:22px;flex-wrap:wrap}h1,h2{font-weight:500;letter-spacing:.1em;margin:0}h1{font-size:clamp(26px,3.3vw,46px)}small{color:#835133;letter-spacing:.09em}nav,.controls{display:flex;gap:6px;flex-wrap:wrap;margin:17px 0}button,a{cursor:pointer;font:inherit;border:1px solid #24504746;background:none;padding:6px 14px;color:inherit;text-decoration:none}button:hover,a:hover,button[aria-pressed=true]{background:#204f47;color:#fff9e7}main{display:grid;grid-template-columns:minmax(0,1fr) 272px;gap:26px}figure{margin:0;position:relative;aspect-ratio:1260/762;--s:50%;overflow:hidden;background:#2f574a}img{display:block;width:100%}figure img,figure input{position:absolute;inset:0;width:100%;height:100%;margin:0}#now{clip-path:inset(0 0 0 var(--s))}figure:after{position:absolute;content:'';top:0;bottom:0;left:var(--s);width:2px;background:#fff4cf;pointer-events:none}figure input{opacity:0;cursor:ew-resize;z-index:2;touch-action:pan-y}figure:focus-within{outline:2px solid #965531}figure b{position:absolute;top:48%;left:var(--s);transform:translate(-50%,-50%);background:#fff4cf;border-radius:50%;padding:5px 9px;z-index:1}span{position:absolute;top:12px;padding:2px 10px;color:white;background:#162c24b8;font-size:14px}.old{left:12px}.now{right:12px}.controls{align-items:center;font-size:14px;margin-top:10px}.controls button{padding:3px 9px}aside p{margin:10px 0}aside img{margin:8px 0 11px}footer{font-size:14px;color:#59594e;border-top:1px solid #b7ae96;padding-top:14px;margin-top:18px}#links{display:flex;gap:6px;font-size:14px;flex-wrap:wrap}#links a{padding:4px 8px}
@media(max-width:900px){main{display:block}header{gap:4px}nav button{padding:4px 8px}aside img{width:38%;float:right;margin:2px 0 12px 14px}footer{clear:both}}
</style>
<header><h1>山林近飞</h1><small>千里江山图　／　同机位对照</small></header><nav></nav>
<main><section><figure><img id="old" alt="第六版"><img id="now" alt="第七版"><span class="old">第六版</span><span class="now">第七版</span><b>↔</b><input type="range" aria-label="调节第六版所占比例" value="50"></figure>
<div class="controls"><button data-v="100">只看旧版</button><button data-v="50">左右对照</button><button data-v="0">只看新版</button> 拖动中线，或用左右方向键</div></section>
<aside><small id="code"></small><h2></h2><img id="scan" alt="原卷局部"><p></p><div id="links"><a>定位原卷</a><a>单独环看</a><a>近飞 ↗</a></div></aside></main>
<footer>左右两图均为网页三维高斯实拍截图，使用相同的眼点、注视点和视野。原卷局部供辨认位置，视角与三维近飞不同。此页可离线查看，三个交互入口连接本机 4190 端口。</footer>
<script>const rows=${JSON.stringify(images)};const $=s=>document.querySelector(s),r=$('input')
function slide(v){r.value=v;$('figure').style.setProperty('--s',v+'%');$('.old').hidden=v<14;$('.now').hidden=v>86;$('b').hidden=v<4||v>96}
r.oninput=()=>slide(r.value)
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>slide(+b.dataset.v))
function openRow(o){$('h2').textContent=o.title;$('#code').textContent=o.id+'　／　原卷局部';$('p').textContent=o.note;for(const k of ['old','now','scan'])$('#'+k).src=o[k]
document.querySelectorAll('a').forEach((a,i)=>a.href='http://127.0.0.1:4190/'+['folio.html#','folio.html?solo#','?view=fly&angle=close&item='][i]+o.id)
document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===o.title));slide(50)}
for(const o of rows){let b=document.createElement('button');b.textContent=o.title;b.onclick=()=>openRow(o);$('nav').append(b)}
openRow(rows.find(o=>o.id===location.hash.slice(1))||rows[0])</script></html>`,
);
