// A self-contained review album of actual browser renders, separate from the runtime.
import fs from "node:fs";
import sharp from "sharp";
const dir = "checks/v44/",
  production = dir + "standalone/",
  peaks = dir + "peaks/";
const model = JSON.parse(fs.readFileSync("public/scroll/model.json"));
const shots = JSON.parse(fs.readFileSync(production + "review.json"));
const run = JSON.parse(fs.readFileSync(peaks + "sweep.json"));
const orbit = JSON.parse(fs.readFileSync(production + "orbit.json"));
if (run.log.length !== 896 || run.errors.length || shots.errors.length)
  throw Error("Incomplete review");
const image = (f) =>
  "data:image/jpeg;base64," + fs.readFileSync(f).toString("base64");
const shot = async (f) =>
  "data:image/jpeg;base64," +
  (
    await sharp(production + f + ".jpg")
      .resize(843)
      .jpeg({ quality: 90 })
      .toBuffer()
  ).toString("base64");
const features = [];
for (const { name, id } of model.peaks) {
  const views = [
    "scene-0",
    "scene-180",
    "solo-0",
    "solo-90",
    "solo-180",
    "solo-270",
    "solo-180-close",
  ];
  features.push({
    name,
    id,
    images: views.map((k) => image(peaks + id + "-" + k + ".jpg")),
  });
}
const pairs = [];
for (let i = 1; i <= 12; i++)
  pairs.push([await shot("plate" + i), await shot("part" + i)]);
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 全卷验收图册</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#16382c;background:#efe9d9;font:16px/1.67 "Songti SC","SimSun",serif}
header{background:#153b33;color:#f4e9cb;padding:32px max(5vw,calc((100vw - 1240px)/2)) 26px}h1,h2,p,figure{margin:0}h1{font-size:clamp(28px,4vw,48px);font-weight:400;letter-spacing:.08em}
header p{color:#dbca9c;letter-spacing:.12em;font-size:14px}section{max-width:1240px;width:90%;margin:32px auto 54px}
nav{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}h2{font-size:24px;letter-spacing:.06em;font-weight:500}
button,select{font:inherit;cursor:pointer;color:inherit;border:1px solid #adab91;border-radius:3px;padding:5px 14px;background:#f7f2e6}button:hover{background:#153b33;color:white}
.controls{display:flex;gap:6px;flex-wrap:wrap}.grid{display:grid;grid-template-columns:1fr 1fr;gap:17px}.four{grid-template-columns:repeat(4,1fr)}figure{min-width:0}
img{width:100%;display:block;background:#19382f}figcaption{font-size:14px;padding:5px 0;color:#5b5b41}
small{font-family:Georgia;color:#985637;font-size:18px;margin-right:15px}
.note{border-top:1px solid #c3b99a;padding-top:15px;color:#645c49;margin-top:15px}
#info{background:#ded8c6;padding:16px;display:flex;flex-direction:column;justify-content:center}
@media(max-width:760px){.four{grid-template-columns:1fr 1fr}.grid:not(.four){grid-template-columns:1fr}button,select{padding:5px 8px}select{max-width:48vw}}
</style>
<header><p>第四十四版　／　实景验收图册</p><h1>千里江山图</h1><p>12 段原画对照　·　128 座山峰　·　896 张逐峰截图</p></header>
<section><nav><h2><small>01</small>原画与三维正面</h2><div class="controls"><button id="a">前一段</button><select id="pan" aria-label="选择卷段"></select><button id="b">后一段</button></div></nav>
<div id="compare" class="grid"></div><p class="note">两张图使用同一取景范围。请重点对照山脊、岸线和屋宇的位置。题字与印章保留在原画对照中，三维场景的天空和水岸另行绘制。</p></section>
<section><nav><h2><small>02</small>逐峰环看</h2><div class="controls"><button id="c">前一峰</button><select id="peak" aria-label="选择山峰"></select><button id="d">后一峰</button></div></nav>
<div id="views" class="grid four"></div>
<p class="note">前两张保留山群遮挡。独峰取景移除周围地形和附属物，方便看清侧背坡。末张为背坡近景，取景跨度 8.55。缩略图来自 960 × 576 浏览器画面，画质请在交互网页中放大检查。</p></section>
<section><h2><small>03</small>本机检查</h2><p>首页每度记录一次机位，单独跟踪左右各转 6° 时的三处山石，9 × 9 像素均值的最大通道变化为 ${Math.max(...orbit.deltas).toFixed(2)} / 255。检查了 ${shots.shots.length} 张桌面和模拟手机交互截图。小角度采样结果只适用于被跟踪的区域。</p>
<p class="note">全部图片均采自本次网页验收。背坡、隐蔽处及超过原画采样精度的皴纹为三维推演，部分陡坡仍有方向性纹理。本图册用于比对，不包含视频。</p></section>
<script>const data=${JSON.stringify(features)},pairs=${JSON.stringify(pairs)};
const $=id=>document.getElementById(id);
function mount(element,left,right,names,defaultIndex,paint){
 const el=$(element);names.forEach(n=>el.add(new Option(n)));el.selectedIndex=defaultIndex;
 el.onchange=()=>paint(el.selectedIndex);
 function go(shift){el.selectedIndex=(el.selectedIndex+names.length+shift)%names.length;el.onchange()}
 $(left).onclick=()=>go(-1);$(right).onclick=()=>go(1);el.onchange()
}
function draw(id,array,names){
 const holder=$(id);holder.replaceChildren();
 array.forEach((src,i)=>{const f=document.createElement("figure"),img=new Image(),c=document.createElement("figcaption");img.src=src;img.alt=names[i];c.textContent=names[i];f.append(img,c);holder.append(f)})
}
mount("pan","a","b",pairs.map((_,i)=>"第 "+(i+1)+" 段"),7,i=>draw("compare",pairs[i],["原画局部","相同取景的三维场景"]));
mount("peak","c","d",data.map(o=>o.id+"　"+o.name),data.findIndex(o=>o.id==="M-0801"),i=>{
 draw("views",data[i].images,["山群 · 正面","山群 · 背面","独峰 · 正面","独峰 · 右侧","独峰 · 背面","独峰 · 左侧","独峰 · 背坡近看"]);
 const info=document.createElement("div");info.id="info";info.textContent=data[i].id+"　"+data[i].name;$("views").append(info)
});
</script></html>`;
fs.writeFileSync(dir + "album.html", html);
console.log("album bytes", Buffer.byteLength(html));
