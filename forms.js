import "./forms.css";
import { cabinet } from "./cabinet";
const $ = (id) => document.getElementById(id),
  canvas = $("solo"),
  dialog = document.querySelector("dialog");
const angles = [...document.querySelectorAll("[data-view]")],
  pairs = [...document.querySelectorAll("[data-pair]")];
let viewer,
  rows = [],
  chapters,
  index = 0,
  token = 0,
  face =
    angles.find(
      (b) =>
        b.dataset.view === new URLSearchParams(location.search).get("angle"),
    )?.dataset.view || "oblique",
  pair = "side",
  turning = false;
const tones = [...document.querySelectorAll("[data-tone]")];
let tone = "new";
for (const b of tones)
  b.onclick = () => {
    tone = b.dataset.tone;
    for (const button of tones)
      button.setAttribute("aria-pressed", button === b);
    viewer?.setPigment(tone);
    // Keep the current zoom and orbit; a preset would reset both.
    spin(false);
  };
function spin(v) {
  turning = v;
  viewer?.spin(v);
  $("spin").setAttribute("aria-pressed", v);
  $("spin").textContent = v ? "暂停" : "环转";
  if (v) mark("");
}
function mark(name) {
  $("toneHint").textContent =
    name === "front"
      ? "登记正面保持不变，转至侧背坡可对照"
      : "切换设色，保留当前视角";
  for (const b of angles)
    b.setAttribute("aria-pressed", b.dataset.view === name);
}
function preset(direction, step = 0) {
  spin(false);
  face = direction;
  mark(direction);
  viewer?.setView(direction);
  // Open a matched cabinet comparison with the same sequence as the + key.
  const zoom =
    direction === "brush" && Number.isInteger(step) && step > 0 && step <= 13
      ? step
      : 0;
  for (let i = 0; i < zoom; i++) viewer?.zoom(0.8);
  const item = rows[index];
  const craft = item?.model?.craft;
  if (craft) {
    const note = {
      crest: "墨线沿峰顶和支脊转折",
      brush: "顺坡皴擦，石青与石绿叠染",
      macro: "背坡极近景 · 皴纹与矿物色层为推演",
      foot: "坡脚灌丛与点苔 · 推演",
      back: "背坡设色 · 推演补树 " + canvas.dataset.trees + " 棵",
      side: "侧坡岩台与疏林 · 推演",
    };
    $("studyText").textContent = note[direction] || "";
    const url = new URL(location.href);
    if (zoom) url.searchParams.set("step", String(zoom));
    else url.searchParams.delete("step");
    if (direction === "oblique") url.searchParams.delete("angle");
    else url.searchParams.set("angle", direction);
    history.replaceState(null, "", url);
  }
  if (direction === "side" || direction === "back") {
    pair = direction;
    if (rows[index]) compare();
  }
}
function compare() {
  const id = rows[index].id;
  for (const b of pairs)
    b.setAttribute("aria-pressed", b.dataset.pair === pair);
  const file = "/" + id + "-" + pair + ".webp";
  $("old").src =
    "./register/" + (pair === "side" ? "v9-turn" : "v9-back") + file;
  $("now").src =
    "./register/" + (pair === "side" ? "v10-turn" : "peaks") + file;
}
function move(offset) {
  if (rows.length)
    location.hash = rows[(index + offset + rows.length) % rows.length].id;
}
async function display() {
  const current = ++token;
  const hash = location.hash.slice(1);
  index = rows.findIndex((o) => o.id === hash);
  if (index < 0) {
    index = rows.findIndex((o) => o.id === "M-0801");
    history.replaceState(null, "", "#M-0801");
  }
  const item = rows[index],
    id = item.id;
  spin(false);
  $("pick").value = id;
  $("chapter").textContent =
    chapters[item.chapter - 1] +
    "　/　第 " +
    item.panel +
    " 段　·　" +
    (index + 1) +
    " / " +
    rows.length;
  $("title").textContent = item.name;
  document.title = item.name + " · 山势对照 · 千里江山图";
  $("list").href = "./mountains.html#" + id;
  $("crop").src = "./register/peaks/" + id + "-source.webp";
  $("source").href = $("art").href = "./folio.html?mountains#" + id;
  $("fly").href = "./?item=" + id + "&view=fly&angle=close";
  $("orbit").href = "./?item=" + id + "&angle=back";
  compare();
  $("state").hidden = false;
  $("state").textContent = "载入山体…";
  $("count").textContent = "";
  canvas.style.visibility = "hidden";
  delete canvas.dataset.loaded;
  try {
    viewer ??= cabinet(canvas);
    viewer.setPigment(tone);
    await viewer.show(item);
    if (token !== current) return;
    preset(face, Number(new URL(location.href).searchParams.get("step")));
    $("count").textContent =
      Number(canvas.dataset.count).toLocaleString("zh-CN") + " 个基础高斯";
    canvas.style.visibility = "visible";
    $("state").hidden = true;
  } catch (err) {
    if (current === token) {
      $("state").textContent = "山体载入失败，请检查 WebGL 2 和网络后刷新。";
      console.error(err);
    }
  }
}
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
$("pick").onchange = (e) => (location.hash = e.target.value);
for (const b of angles) b.onclick = () => preset(b.dataset.view);
for (const b of pairs)
  b.onclick = () => {
    pair = b.dataset.pair;
    preset(pair);
  };
for (const b of document.querySelectorAll(".open"))
  b.onclick = () => {
    $("caption").textContent =
      rows[index].name + " · " + (pair === "side" ? "右侧" : "背坡");
    $("fullOld").src = $("old").src;
    $("fullNow").src = $("now").src;
    dialog.showModal();
  };
$("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
$("spin").onclick = () => spin(!turning);
$("in").onclick = () => viewer?.zoom(0.8);
$("out").onclick = () => viewer?.zoom(1.25);
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    viewer?.zoom(
      Math.exp(Math.sign(e.deltaY) * 0.12),
      e.clientX - r.x - r.width / 2,
      e.clientY - r.y - r.height / 2,
    );
  },
  { passive: false },
);
const pointers = new Map();
function separation() {
  const [a, b] = pointers.values();
  return Math.hypot(a.x - b.x, a.y - b.y);
}
canvas.oncontextmenu = (e) => e.preventDefault();
canvas.onpointerdown = (e) => {
  if (pointers.size >= 2) return;
  canvas.setPointerCapture(e.pointerId);
  spin(false);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
};
canvas.onpointermove = (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dist = pointers.size === 2 ? separation() : 0;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size === 2) {
    const [a, b] = pointers.values(),
      r = canvas.getBoundingClientRect();
    viewer?.pan(dx / 2, dy / 2);
    if (dist > 2)
      viewer?.zoom(
        dist / Math.max(2, separation()),
        (a.x + b.x - r.width) / 2 - r.x,
        (a.y + b.y - r.height) / 2 - r.y,
      );
  } else if (e.shiftKey || e.buttons === 2) viewer?.pan(dx, dy);
  else if (dx || dy) {
    viewer?.drag(dx, dy);
    mark("");
  }
};
canvas.onlostpointercapture =
  canvas.onpointerup =
  canvas.onpointercancel =
    (e) => pointers.delete(e.pointerId);
window.addEventListener("keydown", (e) => {
  if (
    e.target.tagName === "SELECT" ||
    dialog.open ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    move(e.key === "ArrowLeft" ? -1 : 1);
  }
  if (e.target === canvas && e.key === " ") {
    e.preventDefault();
    spin(!turning);
  }
});
async function init() {
  const r = await fetch("./register/items.json");
  const data = await r.json();
  chapters = data.chapters;
  rows = data.items.filter((o) => o.type === "M");
  for (const o of rows) $("pick").add(new Option(o.id + "　" + o.name, o.id));
  window.addEventListener("hashchange", display);
  await display();
}
init().catch((e) => {
  $("state").textContent = "未能读取山峰图录，请通过网页服务器打开。";
  console.error(e);
});
