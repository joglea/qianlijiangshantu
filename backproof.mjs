// Compare the reverse-side render of all 128 peaks in the same Spark viewport.
import fs from "node:fs";
import assert from "node:assert/strict";
const rows = JSON.parse(
  fs.readFileSync("public/register/items.json"),
).items.filter((o) => o.type === "M");
const report = JSON.parse(fs.readFileSync("checks/v8/mountains.json"));
assert.equal(rows.length, 128);
let page = `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>山背设色 · 千里江山图</title>
<style>body{background:#f6f0de;color:#1e453a;font:16px/1.68 "Songti SC",SimSun,serif;margin:0}main{width:92%;max-width:1240px;margin:auto;padding:25px 0}h1,h2{font-weight:normal;margin:0;letter-spacing:2px}header,.cap{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
a{color:#1e4e41;text-underline-offset:.26em}nav{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 0;position:sticky;top:0;z-index:1;background:#f6f0de;border-block:1px solid #8f6b494d}button,select{font:inherit;background:transparent;color:inherit;border:1px solid #1c423c66;padding:5px 10px;border-radius:3px}button{cursor:pointer}button:hover{background:#1c423c;color:#f5ecd9}
section{padding:1.35em 0;border-bottom:1px solid #95794a47;scroll-margin-top:116px}small,p{color:#714e2c;font-size:15px}figure{margin:0}img{width:100%;display:block;aspect-ratio:400/297}article{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}figcaption{text-align:center;font-size:15px;padding-top:5px}h2{font-size:22px}.links{display:flex;gap:15px;flex-wrap:wrap}#jump{max-width:52%}
@media(max-width:690px){header{gap:5px}h1{font-size:22px}nav{gap:5px}button,select{font-size:14px;padding:6px 8px}article{grid-template-columns:1fr 1fr;gap:6px}figure:first-child{grid-column:1/3;width:72%;margin:auto}figcaption{font-size:13px}h2{font-size:18px}p,small,.links{font-size:14px}}</style>
<main><header><h1>山背设色　<small>历版存档</small></h1><div class="links"><a href="./forms.html#M-0801">山势对照</a><a href="./mountains.html">山峰图录</a><a href="./">入画 ↗</a></div></header>
<p>第八版用每座山自己的色带沿三维坡面重新设色。这里保留第七版、第八版的背坡，并以当前正面作参照。原画没有描绘背坡，背面为推演。点击图片可打开最新山体。</p>
<nav><select id="jump" aria-label="跳转山峰">${rows.map((o) => '<option value="' + o.id + '">' + o.id + " · " + o.name + "</option>").join("")}</select><button id="prev">上座</button><button id="next">下座</button><button onclick="location.hash='M-0801'">主峰</button></nav>`;
fs.mkdirSync("public/register/last-peaks", { recursive: true });
for (let o of rows) {
  const id = o.id,
    file = id + "-back.webp";
  if (fs.existsSync("checks/base7/site/register/peaks/" + file))
    fs.copyFileSync(
      "checks/base7/site/register/peaks/" + file,
      "public/register/last-peaks/" + file,
    );
  assert(report[id.slice(2)] > 0);
  const go = "./folio.html?mountains&solo&angle=";
  page +=
    '<section id="' +
    id +
    '"><div class="cap"><h2>' +
    o.name +
    "　<small>" +
    id +
    '</small></h2><div class="links"><a href="./folio.html?mountains#' +
    id +
    '">原卷</a><a href="' +
    go +
    "side#" +
    id +
    '">侧面</a><a href="' +
    go +
    "back#" +
    id +
    '">环看背坡 ↗</a></div></div><article>';
  for (let [path, face, label] of [
    ["peaks", "front", "正面 · 参照"],
    ["last-peaks", "back", "背坡 · 第七版"],
    ["v8-back", "back", "背坡 · 第八版"],
  ]) {
    page +=
      '<figure><a href="' +
      go +
      face +
      "#" +
      id +
      '"><img loading="lazy" src="./register/' +
      path +
      "/" +
      id +
      "-" +
      face +
      '.webp" alt="' +
      o.name +
      " " +
      label +
      '"></a><figcaption>' +
      label +
      "</figcaption></figure>";
  }
  page += "</article></section>";
}
page += `</main><script>const j=document.querySelector('#jump');function gotoItem(n){j.selectedIndex=(n+128)%128;location.hash=j.value;document.getElementById(j.value).scrollIntoView()}
j.onchange=()=>gotoItem(j.selectedIndex);document.querySelector('#prev').onclick=()=>gotoItem(j.selectedIndex-1);document.querySelector('#next').onclick=()=>gotoItem(j.selectedIndex+1);function sync(){if(location.hash)j.value=location.hash.slice(1)}
onhashchange=sync;sync()</script></html>`;
fs.writeFileSync("public/backs.html", page);
