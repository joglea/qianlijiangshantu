const $ = (id) => document.getElementById(id);
const ctx = $("paper").getContext("2d", { alpha: false }),
  images = new Map();
let rows = [],
  current,
  visible = [],
  zoom = 1,
  mode = "both";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function draw() {
  if (!current) return;
  const c = $("paper"),
    W = c.clientWidth,
    H = c.clientHeight;
  if (!W || !H) return;
  const dpi = Math.min(2.5, devicePixelRatio);
  c.width = W * dpi;
  c.height = H * dpi;
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
  const boxes = [current.old, current.box].filter(Boolean);
  const left = Math.min(...boxes.map((b) => b[0])),
    right = Math.max(...boxes.map((b) => b[0] + b[2]));
  const top = Math.min(...boxes.map((b) => b[1])),
    bottom = Math.max(...boxes.map((b) => b[1] + b[3]));
  const scale =
    Math.min(
      W / Math.max(160, 2.1 * (right - left)),
      H / Math.max(105, 1.84 * (bottom - top)),
      5,
    ) * zoom;
  const x0 = clamp(
    (left + right) / 2 - W / (2 * scale),
    0,
    Math.max(0, 39974 - W / scale),
  );
  const y0 = clamp(
    (top + bottom) / 2 - H / (2 * scale),
    0,
    Math.max(0, 1600 - H / scale),
  );
  const X = (x) => (x - x0) * scale,
    Y = (y) => (y - y0) * scale;
  ctx.fillStyle = "#5e5d44";
  ctx.fillRect(0, 0, W, H);
  const a = Math.max(0, Math.floor(x0 / 1024)),
    b = Math.min(39, Math.floor((x0 + W / scale) / 1024));
  for (let i of images.keys()) if (i < a - 2 || i > b + 2) images.delete(i);
  let ready = true;
  for (let i = a; i <= b; i++) {
    if (!images.has(i)) {
      const im = new Image();
      im.onload = draw;
      im.onerror = () => {
        $("caption").textContent = "原卷分片未载入，请刷新页面";
      };
      images.set(i, im);
      im.src = "./register/tiles/" + i + ".webp";
    }
    const im = images.get(i);
    if (!im.naturalWidth) {
      ready = false;
      continue;
    }
    const sx = Math.round(X(i * 1024));
    ctx.drawImage(
      im,
      sx,
      Y(0),
      Math.round(X(i * 1024 + im.naturalWidth)) - sx,
      1600 * scale,
    );
  }
  function mark(box, stem, old) {
    if (!box) return;
    const [x, y, w, h] = box;
    ctx.save();
    ctx.shadowColor = "#182320";
    ctx.shadowBlur = 3;
    ctx.lineWidth = 2;
    ctx.strokeStyle = old ? "#ff936d" : "#8effdf";
    if (old) ctx.setLineDash([7, 4]);
    ctx.strokeRect(X(x), Y(y), w * scale, h * scale);
    if (stem) {
      const [rx, ry, l] = stem;
      ctx.beginPath();
      ctx.moveTo(X(rx), Y(ry));
      ctx.lineTo(X(rx + l), Y(ry - h));
      ctx.setLineDash([3, 6]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(X(rx), Y(ry), old ? 6 : 4, 0, Math.PI * 2);
      ctx.moveTo(X(rx + l) - 7, Y(ry - h));
      ctx.lineTo(X(rx + l) + 7, Y(ry - h));
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.restore();
  }
  if (mode === "old" || mode === "both") mark(current.old, current.was, true);
  if (mode === "now" || mode === "both") mark(current.box, current.stem, false);
  c.dataset.ready = ready ? current.id : "";
}
function select(o) {
  current = o;
  zoom = 1;
  $("info").hidden = !o;
  if (!o) return;
  const link = new URL(location.href);
  if ($("status").value === "again") link.searchParams.set("pass", "7");
  else link.searchParams.delete("pass");
  link.hash = o.id;
  history.replaceState(null, "", link);
  $("caption").textContent =
    "第 " +
    Number(o.id.slice(2, 4)) +
    " 段　／　" +
    (o.previous ? "上轮待辨 → " : "") +
    o.status;
  $("id").textContent =
    o.id + (o.match && o.match !== o.id ? " → " + o.match : "");
  $("reason").textContent = o.reason;
  $("coords").textContent = [
    ["原框", o.old],
    ["现框", o.box],
  ]
    .filter((a) => a[1])
    .map(
      ([name, [x, y, w, h]]) =>
        name + " (" + x + ", " + y + ")　" + w + " × " + h + " px",
    )
    .join("　　 ");
  $("entry").replaceChildren();
  if (o.match) {
    for (let [href, description] of [
      ["./folio.html?solo#", "单独环看"],
      ["./folio.html#", "定位原卷"],
      ["./?view=fly&angle=close&item=", "近飞 ↗"],
    ]) {
      const link = document.createElement("a");
      link.href = href + o.match;
      link.textContent = description;
      $("entry").append(link);
    }
  }
  $("index").querySelector(".active")?.classList.remove("active");
  const el = $("item-" + o.id);
  if (el) {
    el.classList.add("active");
    const p = $("index"),
      dy = el.getBoundingClientRect().top - p.getBoundingClientRect().top;
    if (dy < 0 || dy + el.offsetHeight > p.clientHeight)
      p.scrollTop += dy - (p.clientHeight - el.offsetHeight) / 2;
  }
  $("stat").textContent = visible.indexOf(o) + 1 + " / " + visible.length;
  draw();
}
function filter(wanted) {
  const q = $("find").value.replaceAll("-", "").trim().toUpperCase(),
    status = $("status").value,
    panel = $("panel").value;
  visible = rows.filter(
    (o) =>
      (!status ||
        (status === "again"
          ? o.previous === "待辨"
          : status === "original"
            ? o.status !== "补录"
            : o.status === status)) &&
      (!panel || panel === o.id.slice(2, 4)) &&
      (o.id.replaceAll("-", "") + o.reason).includes(q),
  );
  const els = document.createDocumentFragment();
  for (let o of visible) {
    const el = document.createElement("button");
    el.id = "item-" + o.id;
    el.innerHTML =
      "<strong>" +
      o.id +
      "</strong><em>" +
      o.status +
      "</em><small>" +
      o.reason +
      "</small>";
    el.onclick = () => {
      select(o);
      if (innerWidth < 760) window.scrollTo(0, 0);
    };
    els.append(el);
  }
  $("index").replaceChildren(els);
  if (!visible.length) {
    $("index").innerHTML = '<p id="empty">未找到记录，请调整筛选。</p>';
    $("stat").textContent = "0 / 0";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  for (let btn of $("totals").children)
    btn.classList.toggle("current", btn.dataset.kind === status);
  select(visible.find((o) => o.id === wanted) || visible[0]);
}
function step(d) {
  if (current)
    select(
      visible[(visible.indexOf(current) + visible.length + d) % visible.length],
    );
}
function resize(k) {
  zoom = clamp(k, 0.26, 4);
  draw();
}
async function init() {
  const data = await (await fetch("./register/review.json")).json();
  rows = data.rows;
  const counts = {
    original: data.reviewed,
    ...data.total,
    补录: Object.values(data.added).reduce((n, v) => n + v, 0),
  };
  $("panel").add(new Option("全卷十二段", ""));
  for (let i = 1; i <= 12; i++)
    $("panel").add(new Option("第 " + i + " 段", String(i).padStart(2, "0")));
  $("status").add(new Option("全部记录", ""));
  $("status").add(
    new Option("本轮复看 · " + rows.filter((o) => o.previous).length, "again"),
  );
  for (let kind of [
    "original",
    "校正",
    "删除",
    "合并",
    "改类",
    "待辨",
    "补录",
  ]) {
    const title = kind === "original" ? "原待辨" : kind;
    $("status").add(new Option(title + " · " + counts[kind], kind));
    let b = document.createElement("button");
    b.dataset.kind = kind;
    b.innerHTML = "<b>" + counts[kind] + "</b>" + title;
    b.onclick = () => {
      $("find").value = "";
      $("panel").value = "";
      $("status").value = kind;
      filter();
    };
    $("totals").append(b);
  }
  $("status").onchange =
    $("panel").onchange =
    $("find").oninput =
      () => filter();
  for (const b of $("mode").children)
    b.onclick = () => {
      mode = b.dataset.mode;
      for (const c of $("mode").children) c.classList.toggle("active", c === b);
      draw();
    };
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("in").onclick = () => resize(zoom * 1.34);
  $("out").onclick = () => resize(zoom / 1.34);
  $("fit").onclick = () => resize(1);
  $("paper").onclick = () => resize(zoom > 1 ? 1 : 1.67);
  $("paper").onwheel = (e) => {
    e.preventDefault();
    resize(zoom * Math.exp(-0.0015 * e.deltaY));
  };
  document.onkeydown = (e) => {
    if (["INPUT", "SELECT"].includes(e.target.tagName)) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  };
  new ResizeObserver(draw).observe($("stage"));
  $("again").onclick = () => {
    $("status").value = "again";
    $("panel").value = $("find").value = "";
    filter("T-0147-04");
  };
  const load = () => {
    const wanted = location.hash.slice(1) || "Q-0802";
    $("status").value =
      new URL(location.href).searchParams.get("pass") === "7"
        ? "again"
        : rows.find((o) => o.id === wanted)?.status === "补录"
          ? "补录"
          : "original";
    $("panel").value = $("find").value = "";
    filter(wanted);
  };
  window.onhashchange = load;
  load();
}
init().catch((e) => {
  $("id").textContent = "复核表未加载";
  console.error(e);
});
