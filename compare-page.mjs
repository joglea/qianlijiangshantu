import fs from "node:fs";
import assert from "node:assert/strict";
const getJSON = (f) =>
  JSON.parse(fs.readFileSync("checks/" + f + ".json", "utf8"));
const a = getJSON("before/poses"),
  b = getJSON("after/poses");
const names = {
  eaves: "桥亭重檐",
  grain: "瓦当与窗棂",
  cabin: "岸边篷船",
  grove: "岸柳",
  village: "水村",
  fisher: "渔舟",
  peak: "山背",
  rock: "背坡局部",
  side: "侧看主峰",
  rear: "亭后",
};
const data = Object.entries(names).map(([k, n]) => {
  for (const key of ["eye", "target", "span", "yaw"])
    assert.deepEqual(a[k][key], b[k][key], k + " " + key);
  const get = (p) =>
    "data:image/jpeg;base64," +
    fs.readFileSync("checks/" + p + "/" + k + ".jpg").toString("base64");
  return { k, n, a: get("before"), b: get("after") };
});
const old = getJSON("archive/compare").rows,
  now = getJSON("compare").rows;
const mean = (r) => r.reduce((a, e) => a + e.mae, 0) / r.length;
const table = now
  .map(
    (v, i) =>
      "<tr><td>" +
      ["水村", "长桥", "叠瀑", "主峰", "平湖", "卷尾"][i] +
      "</td><td>" +
      old[i].mae.toFixed(2) +
      "</td><td>" +
      v.mae.toFixed(2) +
      "</td><td>" +
      old[i].psnr.toFixed(2) +
      "</td><td>" +
      v.psnr.toFixed(2) +
      "</td></tr>",
  )
  .join("");
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 近观对照</title><style>
body{margin:0;background:#efe6cf;color:#1e322d;font:16px/1.65 'Songti SC',SimSun,serif}
main{width:min(1152px,92%);margin:3vh auto 6vh}header{display:flex;align-items:center;justify-content:space-between;gap:10px}
h1{font:normal clamp(22px,4.2vw,43px) KaiTi,serif;letter-spacing:.08em;margin:0}a{color:#7f3021;text-decoration:none;border-bottom:1px solid}nav{display:flex;flex-wrap:wrap;margin:1em 0;gap:.25em}
button{border:0;font:inherit;font-size:15px;background:none;color:inherit;cursor:pointer;padding:5px 12px}button:hover{background:#ded4bc}button[aria-pressed=true]{background:#183e39;color:#fff4d5}figure{position:relative;aspect-ratio:8/5;margin:0;overflow:hidden;background:#10231f;--split:42%}
img{width:100%;position:absolute;inset:0}#prior{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure div{position:absolute;inset:0 auto 0 var(--split);background:#ffeab3;width:2px;pointer-events:none}figure div::after{content:'↔';font:24px/38px Arial;width:38px;border-radius:50%;text-align:center;background:#f8edcf;color:#19372f;position:absolute;top:50%;transform:translate(-50%,-50%)}
input{opacity:0;width:100%;height:100%;margin:0;position:absolute;inset:0;cursor:ew-resize;touch-action:none}figure:focus-within{outline:2px solid #a25631}figure span{position:absolute;top:16px;padding:4px 12px;background:#0f221fbd;color:#fff6df;pointer-events:none}#l{left:12px}#r{right:12px}p,summary{font-size:15px}summary{cursor:pointer;font-weight:bold}table{width:100%;font-size:14px;border-collapse:collapse}td,th{padding:.5em .25em;text-align:center;border-bottom:1px solid #cfbea2}
@media(max-width:620px){button{font-size:14px;padding:4px 7px}main{width:96%}figure span{top:5px;font-size:13px}a{font-size:14px}p{font-size:14px}table{font-size:12px}}
</style></head><body><main><header><h1>千里江山图 · 近观</h1><a id="open" target="_blank" rel="noopener">进入三维场景 ↗</a></header>
<nav aria-label="对照位置"></nav><figure><img id="current" alt="新版网页实渲"><img id="prior" alt="初版网页实渲"><div></div><input type="range" value="42" min="0" max="100" aria-label="移动分界线"><span id="l">初版</span><span id="r">新版</span></figure><p>拖动分界线查看同一机位的两次实渲。两版视角与焦距相同，截图尺寸均为 1152 × 720。上方链接在本机网页服务运行时可用。</p>
<details><summary>展开正面取色误差记录</summary>
<p>把原卷的六处局部各自从 2560 × 1600 缩至 928 × 580，与关闭调色和界面的正交渲染逐像素比较。RGB 每通道平均绝对误差越小越好，满量程 255。峰值信噪比 PSNR 单位为 dB，越大越好。</p>
<table><tr><th>局部</th><th>初版误差</th><th>新版误差</th><th>初版 PSNR</th><th>新版 PSNR</th></tr>${table}</table><p>六个视窗的平均误差由 ${mean(old).toFixed(2)} 降至 ${mean(now).toFixed(2)}。该结果只反映六处正面投影，无法量化原画没有画出的部分。山背、被遮挡的枝叶以及房屋和船只背面均为推演。</p></details>
<script>const data=${JSON.stringify(data)};const q=s=>document.querySelector(s);function pick(item){q('#current').src=item.b;q('#prior').src=item.a;q('#open').href='http://127.0.0.1:4190/?focus='+item.k;document.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===item.n)))}for(const el of data){const b=document.createElement('button');b.textContent=el.n;b.onclick=()=>pick(el);q('nav').append(b)}pick(data[0]);q('input').oninput=e=>q('figure').style.setProperty('--split',e.target.value+'%')</script>
</main></body></html>`;
fs.writeFileSync("近观对照.html", html);
console.log("Matches", data.length, mean(old), mean(now));
