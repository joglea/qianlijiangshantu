// A self-contained contact sheet made from the real Chromium captures.
// All of these images live outside the 3D scene.
import sharp from "sharp";
import fs from "node:fs";
const read = (file) => JSON.parse(fs.readFileSync(file));
const data = read("public/register/items.json");
const totals = read("checks/six.json");
const entries = [
  [
    "T-0105-16",
    "右岸密林",
    "树木",
    "这片林复核后保留 22 株。标框对应坡上第 16 号树，树冠与左右相邻的枝叶相互遮挡。",
  ],
  [
    "T-0302-34",
    "山前松林",
    "树木",
    "近飞时可分辨前后几排松树。树高和落点依据画面，纵深受地形估算影响。",
  ],
  [
    "H-0301-03",
    "山中院落",
    "房屋",
    "以屋脊和檐口分开建筑。屋瓦、窗格及背墙均为模型细节，周围房屋可能遮住下层。",
  ],
  [
    "K-0606-04",
    "临水碎石",
    "山石",
    "同一石群的石块分别取色。轮廓参考原画，裂纹走向和石体背面按体积推演。",
  ],
  [
    "B-0601",
    "扳罾渔舟",
    "舟船",
    "网页合看包含渔人、网架及船体。独立模型包将人物从船中分离，便于重新布置。",
  ],
  [
    "P-0601",
    "舟首渔人",
    "人物",
    "原卷人物仅有极少像素。斗笠、衣褶、手部及五官是近景补绘，无法由原卷验证。",
  ],
  [
    "Q-0401",
    "江上长桥",
    "桥梁",
    "检查桥柱、栏杆和中央楼阁。全景中点入近飞可以从桥下和侧面观察。",
  ],
];
const { data: raw, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
const jpg = async (obj) =>
  "data:image/jpeg;base64," +
  (await obj.jpeg({ quality: 94 }).toBuffer()).toString("base64");
const shot = async (id, full = false) => {
  const s = sharp("checks/small/" + id + ".jpg");
  return jpg(
    full ? s : s.extract({ left: 1, top: 149, width: 968, height: 484 }),
  );
};
let html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>千里江山图 · 六类物件近景对照</title>
<style>
*{box-sizing:border-box}body{background:#f5f1e6;color:#193832;margin:0;font-family:SimSun,"Songti SC",serif}main{max-width:1350px;margin:auto;padding:36px 4vw 64px}h1,h2{font-weight:500;margin:0 0 10px;letter-spacing:2px}h1{font-size:clamp(22px,3.1vw,44px)}h2{font-size:clamp(21px,2vw,31px)}p,small,a,nav,figcaption,button{font:14px/1.8 system-ui,sans-serif}
p{max-width:870px;color:#505b50;margin:8px 0 16px}small,em{font-style:normal;color:#883e2e}nav{display:flex;flex-wrap:wrap;margin-top:22px;border-block:1px solid #d5cdb8;position:sticky;top:0;z-index:3;background:#f5f1e6fa;gap:0 26px;padding:11px 0}
a{color:inherit;text-underline-offset:5px}nav a{text-decoration:none}a:hover,button:hover{color:#923c28}article{padding-top:38px;scroll-margin-top:62px}article+article{margin-top:42px;border-top:1px solid #d5cdb8}.views{display:grid;grid-template-columns:repeat(3,1fr);gap:13px}figure{margin:0;min-width:0}.photo{position:relative}.photo i{position:absolute;border:1.5px solid #ffebae;box-shadow:0 0 0 1px #3d2410a8}img{display:block;width:100%;cursor:zoom-in}figcaption{font-size:13px;padding:7px 0}section{display:flex;justify-content:space-between;gap:5%;margin-top:12px}section>figure{width:63%}section>div{flex:1;padding-top:5px}section a{display:inline-block;margin:0 16px 5px 0}dialog{width:min(1350px,100%);padding:6px;border:0;background:#efe7d0;color:#1d392f}dialog::backdrop{background:#112f2be6}dialog img{max-height:85vh;object-fit:contain;cursor:zoom-out}dialog div{display:flex;justify-content:space-between;padding:4px 10px}button{border:0;background:none;cursor:pointer}footer{margin-top:40px;border-top:1px solid #d5cdb8;padding-top:20px}@media(max-width:760px){.views{grid-template-columns:1fr 1fr;gap:7px}.views figure:first-child{grid-column:1/-1}section{display:block}section>figure{width:100%}nav{gap:1px 14px}nav a{font-size:13px}article{scroll-margin-top:88px}main{padding-top:24px}}
</style><main>
<small>北宋 · 王希孟　／　画心十二段　／　第八版</small>
<h1>千里江山图 · 六类物件近景对照</h1>
<p>本版建模 ${totals.single.toLocaleString("zh-CN")} 件，其中 ${totals.status.待辨.toLocaleString("zh-CN")} 件待辨。下方选取七个样本。浅色框标出原卷位置，右侧为同一模型的正面与背面，下方为实景飞行截图。点击图片可放大。三维链接需要本机预览服务。</p>
<nav>${entries.map(([id, name]) => '<a href="#' + id + '">' + name + "</a>").join("")}</nav>`;
for (const [id, name, type, note] of entries) {
  const o = data.items.find((o) => o.id === id),
    [x, y, w, h] = o.box;
  const width = Math.ceil(Math.max(180, w * 1.5, h * 2.67) / 2) * 2,
    height = width / 2;
  const left = Math.max(
      0,
      Math.min(data.width - width, Math.floor(x + (w - width) / 2)),
    ),
    top = Math.max(
      0,
      Math.min(data.height - height, Math.floor(y + (h - height) / 2)),
    );
  const original = await jpg(
    sharp(raw, { raw: info }).extract({ left, top, width, height }),
  );
  const rect = [
    (x - left) / width,
    (y - top) / height,
    w / width,
    h / height,
  ].map((n) => (n * 100).toFixed(3) + "%");
  const photo = (src, title) =>
    '<figure><img src="' +
    src +
    '" alt="' +
    name +
    " · " +
    title +
    '"><figcaption>' +
    title +
    "</figcaption></figure>";
  html += `<article id="${id}"><small>${type}　／　${id}　／　${o.model.count.toLocaleString("zh-CN")} 个高斯</small><h2>${name}</h2>
 <div class="views"><figure><div class="photo"><img src="${original}" alt="${name} · 原卷"><i style="left:${rect[0]};top:${rect[1]};width:${rect[2]};height:${rect[3]};pointer-events:none"></i></div>
 <figcaption>原卷局部　·　标框 ${w} × ${h} 像素</figcaption></figure>
 ${photo(await shot(id), "单件正面")}${photo(await shot("back-" + id), "背面推演")}</div>
 <section>${photo(await shot("fly-" + id, true), "网页实景 · 近飞入口")}<div><em>看图提示</em><p>${note}</p>
 <a href="http://127.0.0.1:4190/folio.html?solo#${id}">三维环看 ↗</a>
 <a href="http://127.0.0.1:4190/?item=${id}&amp;view=fly&amp;angle=close">近飞 ↗</a>
 <a href="http://127.0.0.1:4190/folio.html#${id}">原卷标注 ↗</a></div></section></article>`;
}
html += `<footer><p>图源为王希孟《千里江山图》39,974 × 1,600 像素全卷。独立模型来自网页的三维高斯数据。原卷未画出的体积和遮挡部分仍属推演。未辨清的树木默认隐藏，可在「近观」中显示。</p><a href="#">回到页首 ↑</a></footer>
</main><dialog><div><span></span><button>关闭 ×</button></div><img alt="大图"></dialog>
<script>const d=document.querySelector("dialog");for(const el of document.querySelectorAll("figure img")){el.tabIndex=0;el.onclick=()=>{d.querySelector("img").src=el.src;d.querySelector("span").textContent=el.alt;d.showModal()};el.onkeydown=e=>{if(e.key==="Enter")el.click()}}d.onclick=()=>d.close()</script></html>`;
fs.writeFileSync("六类物件-近景对照.html", html);
