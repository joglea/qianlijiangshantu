import "./folio.css";
const $ = (id) => document.getElementById(id),
  clamp = (v, min, max) => Math.min(max, Math.max(v, min));
document
  .querySelectorAll("svg")
  .forEach((s) => s.setAttribute("viewBox", "0 0 24 24"));
const canvas = $("scan"),
  ctx = canvas.getContext("2d"),
  stage = $("stage");
const cache = new Map(),
  overview = new Image();
let cx = 0,
  cy = 0,
  scale = 1,
  width = 0,
  height = 0,
  dirty = false,
  markers = [],
  shown = [],
  chapter = 0,
  selected,
  preview,
  solo = false,
  version = 0,
  flashId,
  marking = true;
let data, start, end, items;
const six = (o) => "THKBPQ".includes(o.type);
const single = (o) => six(o) && o.scope === "单件";
const center = (o) => [o.box[0] + o.box[2] / 2, o.box[1] + o.box[3] / 2];
const cube = $("isolated").querySelector("svg");
function hint(message = "", time = 0) {
  clearTimeout(flashId);
  $("tip").hidden = !message;
  $("tip").textContent = message;
  if (time) flashId = setTimeout(() => hint(), time);
}
function tile(i) {
  if (cache.has(i)) return cache.get(i);
  const img = new Image();
  img.onload = request;
  img.onerror = () => {
    cache.delete(i);
    hint("原卷分片未载入，请刷新页面");
  };
  img.src = "./register/tiles/" + i + ".webp";
  cache.set(i, img);
  return img;
}
function request() {
  if (dirty) return;
  dirty = true;
  requestAnimationFrame(() => {
    dirty = false;
    render();
  });
}
function limit() {
  scale = clamp(
    scale,
    Math.max(height / data.height, width / (end - start)),
    5,
  );
  cx = clamp(cx, start + width / scale / 2, end - width / scale / 2);
  cy = clamp(cy, height / scale / 2, data.height - height / scale / 2);
}
function render() {
  if (!selected || !width || !height) return;
  limit();
  const left = cx - width / scale / 2,
    top = cy - height / scale / 2,
    right = cx + width / scale / 2;
  $("window").style.left = ((left - start) * 100) / (end - start) + "%";
  $("window").style.width = ((right - left) * 100) / (end - start) + "%";
  $("map").setAttribute(
    "aria-valuenow",
    Math.round((100 * (cx - start)) / (end - start)),
  );
  if (solo) return;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.fillStyle = "#665c3c";
  ctx.fillRect(0, 0, width, height);
  if (overview.naturalWidth)
    ctx.drawImage(
      overview,
      (start - left) * scale,
      -top * scale,
      (end - start) * scale,
      1600 * scale,
    );
  const lo = Math.floor(left / 1024),
    hi = Math.floor(right / 1024);
  for (const i of cache.keys()) if (i < lo - 2 || i > hi + 2) cache.delete(i);
  for (let i = lo; i <= hi; i++) {
    const img = tile(i);
    if (!img.naturalWidth) continue;
    const sx = Math.round((1024 * i - left) * scale),
      ex = Math.round((1024 * i + img.naturalWidth - left) * scale);
    ctx.drawImage(img, sx, -top * scale, ex - sx, 1600 * scale);
  }
  markers = [];
  if (!marking || !shown.length) return;
  const project = (o) => {
    const [x, y] = center(o);
    return [(x - left) * scale, (y - top) * scale];
  };
  const [mx, my] = project(selected);
  const w = selected.box[2] * scale,
    h = selected.box[3] * scale;
  const bx = mx - w * 0.5 - 5,
    by = my - h * 0.5 - 5,
    ex = mx + w * 0.5 + 5,
    ey = my + h * 0.5 + 5;
  const candidates = shown
    .filter((o) => o !== selected)
    .map((o) => [o, ...project(o)])
    .filter(([, x, y]) => x >= 5 && y >= 5 && x < width - 4 && y < height - 4);
  candidates.sort(
    (a, b) =>
      Number(b[0].parent === selected.id) -
        Number(a[0].parent === selected.id) ||
      Number(!!b[0].model) - Number(!!a[0].model),
  );
  const space = width < 600 ? 29 : 24;
  for (const [o, x, y] of candidates) {
    if (
      markers.some((p) => Math.hypot(x - p.x, y - p.y) < space) ||
      (Math.abs(x - mx) < 10 && Math.abs(y - my) < 10)
    )
      continue;
    markers.push({ x, y, o });
    ctx.beginPath();
    ctx.arc(x, y, o.model ? 4.5 : 3.6, 0, Math.PI * 2);
    ctx.fillStyle =
      o.confidence === "待辨"
        ? "#a35635dc"
        : o.model
          ? "#183f37e6"
          : "#5a442daa";
    ctx.fill();
    ctx.strokeStyle = o.model ? "#fff0bf" : "#f7eacdba";
    ctx.lineWidth = 1.45;
    ctx.stroke();
  }
  if (selected.stem) {
    const [rx, ry, dx] = selected.stem;
    const tx = (rx - left) * scale,
      ty = (ry - top) * scale;
    ctx.save();
    ctx.strokeStyle = "#ffe7a5";
    ctx.lineWidth = 1.35;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + dx * scale, ty - h);
    ctx.stroke();
    ctx.fillStyle = "#b4482f";
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(tx, ty, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.shadowColor = "#151508a6";
  ctx.shadowBlur = 5;
  ctx.strokeStyle = "#fff1c2";
  ctx.lineWidth = 2;
  const arm = Math.min(21, (w + 10) * 0.3, (h + 10) * 0.32);
  for (const x of [bx, ex])
    for (const y of [by, ey]) {
      ctx.beginPath();
      ctx.moveTo(x + (x === bx ? arm : -arm), y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + (y === by ? arm : -arm));
      ctx.stroke();
    }
  if (ex >= 0 && bx <= width && ey >= 0 && by <= height) {
    const text = selected.name + "  " + selected.id;
    ctx.font = '500 13px "Microsoft YaHei",sans-serif';
    const tw = ctx.measureText(text).width + 26;
    const tx = clamp(mx - tw / 2, 5, width - tw - 5);
    const ty = by >= 100 ? by - 40 : Math.min(ey + 9, height - 88);
    ctx.fillStyle = "#8f3b25";
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, 29, 3);
    ctx.fill();
    ctx.fillStyle = "#fff2d6";
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillText(text, tx + tw / 2, ty + 19);
  }
  ctx.restore();
}
function resetView() {
  if (!selected) return;
  if (solo) {
    preview?.reset();
    if (selected.type === "M" || six(selected)) {
      preview?.setView("front");
      updateView("front");
    }
    return;
  }
  [cx, cy] = center(selected);
  const [, , w, h] = selected.box;
  scale = Math.min(
    width / (Math.max(w, 115) * 1.68),
    height / (Math.max(h, 85) * 2.3),
    3.6,
  );
  request();
}
function measure() {
  const dpr = Math.min(2, devicePixelRatio);
  width = stage.clientWidth;
  height = stage.clientHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  // The solo renderer has its own resize handler. Preserve the requested
  // gallery angle while it loads or while the device rotates.
  if (!solo) resetView();
}
function zoom(k, x = width * 0.5, y = height * 0.5) {
  if (solo) {
    preview?.zoom(1 / k);
    return;
  }
  const prev = scale;
  scale = clamp(scale * k, Math.max(height / 1600, width / (end - start)), 5);
  cx += (x - width / 2) * (1 / prev - 1 / scale);
  cy += (y - height / 2) * (1 / prev - 1 / scale);
  request();
}
let angle = new URL(location.href).searchParams.get("angle") || "front";
function updateView(side) {
  if (side) angle = side;
  for (const b of $("facets").children)
    b.setAttribute("aria-pressed", side === b.dataset.view);
}
function spin(value) {
  if (value) updateView(null);
  preview?.spin(value);
  $("spin").setAttribute("aria-pressed", value);
  $("spin").textContent = value ? "停止旋转" : "自动旋转";
}
async function view(asModel) {
  const token = ++version;
  solo = asModel && !!selected.model;
  spin(false);
  preview?.stop();
  $("original").setAttribute("aria-pressed", !solo);
  $("isolated").setAttribute("aria-pressed", solo);
  canvas.hidden = solo;
  $("solo").hidden = !solo;
  $("marks").hidden = solo;
  $("spin").hidden = !solo;
  const mountain = selected.type === "M";
  $("facets").hidden = !solo || !(mountain || six(selected));
  $("facets").lastElementChild.textContent = mountain ? "背坡" : "背面";
  $("mountainMenu").hidden = !mountain;
  $("gridLink").href = "./mountains.html#" + selected.id;
  $("onlyPeaks").textContent =
    $("category").value === "M" ? "全部类别" : "只看山峰";
  $("rearScene").href = "./?item=" + selected.id + "&angle=back";
  $("mountainFlight").href = "./?item=" + selected.id + "&view=fly&angle=close";
  hint();
  const link = new URL(location.href);
  if ($("category").value === "objects") link.searchParams.set("objects", "1");
  else link.searchParams.delete("objects");
  if ($("category").value === "M") link.searchParams.set("mountains", "1");
  else link.searchParams.delete("mountains");
  if (solo) link.searchParams.set("solo", "1");
  else link.searchParams.delete("solo");
  history.replaceState(null, "", link);
  if (!solo) {
    resetView();
    return;
  }
  [cx, cy] = center(selected);
  scale = Math.max(
    height / 1600,
    Math.min(width / (selected.box[2] * 1.68), 3.6),
  );
  request();
  hint("载入三维高斯");
  try {
    const { cabinet } = await import("./cabinet.js");
    if (token !== version) return;
    preview ??= cabinet($("solo"));
    await preview.show(selected);
    if (token === version) {
      if (mountain || six(selected)) {
        preview.setView(angle);
        updateView(angle);
        hint();
      } else hint("拖动旋转 · 滚轮或双指缩放", 1900);
    }
  } catch (e) {
    if (token !== version) return;
    console.error(e);
    view(false);
    hint("请检查 WebGL 2 支持和高斯数据", 3500);
  }
}
function select(o, scroll = true, mode = solo) {
  if (!o) return;
  selected = o;
  history.replaceState(null, "", "#" + o.id);
  $("results").querySelector("[aria-current]")?.removeAttribute("aria-current");
  const row = $("row-" + o.id);
  if (row) {
    row.setAttribute("aria-current", "true");
    const box = $("results");
    if (scroll) {
      const y =
        row.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (y < 0 || y + row.offsetHeight > box.clientHeight)
        box.scrollTop +=
          y -
          Math.floor(box.clientHeight / row.offsetHeight / 2) *
            row.offsetHeight;
    }
  }
  $("code").textContent = o.id;
  $("kind").textContent = data.types[o.type] + " · " + o.scope;
  $("name").textContent = o.name;
  $("locate").href = "./?item=" + o.id;
  $("locate").firstChild.nodeValue = o.model ? "入景查看" : "原位对照";
  $("pos").textContent = shown.indexOf(o) + 1 + " / " + shown.length;
  $("place").textContent =
    data.chapters[o.chapter - 1] + "　·　第 " + o.panel + " / 12 段";
  $("status").textContent =
    o.confidence === "待辨" ? "待辨" : o.model ? "可环看" : "仅定位";
  $("status").classList.toggle("pending", !o.model || o.confidence === "待辨");
  const [x, y, w, h] = o.box;
  $("numbers").innerHTML =
    '<span><i style="background:' +
    o.color +
    '"></i>原卷 ' +
    x +
    ", " +
    y +
    "</span><span>" +
    w +
    " × " +
    h +
    " px</span>";
  const family = items.filter((r) => r.parent === o.id);
  $("detailsMenu").hidden = !six(o);
  $("basis").textContent = o.basis || "原卷框";
  $("flyInto").href = "./?item=" + o.id + "&view=fly&angle=close";
  const others = o.parent
    ? items.filter((p) => p.parent === o.parent && p.type === o.type)
    : [];
  const kin = $("siblings");
  kin.hidden = !family.length && others.length < 2;
  kin.textContent = family.length
    ? o.type === "T"
      ? "逐棵查看"
      : "逐件查看"
    : o.type === "T"
      ? "下一棵"
      : "同组下一件";
  kin.onclick = () => {
    const rows = family.length ? family : others;
    const next = family.length
      ? rows[0]
      : rows[(rows.indexOf(o) + 1) % rows.length];
    shown = rows;
    list();
    select(next, true, true);
  };
  $("info").textContent = o.model
    ? o.model.count.toLocaleString("zh-CN") +
      " 个高斯" +
      (family.length
        ? " · 含 " + family.length + " 个已标子件"
        : " · 遮挡处为推演")
    : o.confidence === "待辨"
      ? "轮廓较小，类别有待确认"
      : "已标原卷位置，尚无独立高斯部件";
  if (o.parent || family.length) {
    $("info").textContent =
      o.model.count.toLocaleString("zh-CN") + " 个高斯 · ";
    const next = document.createElement("button");
    next.textContent = o.parent
      ? "查看所属物件"
      : "查看 " + family.length + " 个子件";
    next.onclick = () => {
      if (o.parent) resetFilters(o.parent);
      else {
        resetFilters(o.id);
        shown = [o, ...family];
        list();
        select(o);
      }
    };
    $("info").append(next);
  }
  $("isolated").disabled = !o.model;
  $("isolated").title = o.model ? "单独环绕该组高斯" : "此项只有原卷定位";
  view(mode);
}
// Reuse the thumbnail, caption and SVG button across filter changes.
// Rebuilding the complete register for every keystroke stalls the map.
const rowCache = new WeakMap();
const searchTerms = new WeakMap();
function searchable(o) {
  if (!searchTerms.has(o))
    searchTerms.set(
      o,
      (
        o.name +
        o.id.replaceAll("-", "") +
        data.types[o.type] +
        data.chapters[o.chapter - 1] +
        o.scope
      ).toLowerCase(),
    );
  return searchTerms.get(o);
}
function list() {
  const result = $("results");
  result.querySelector("[aria-current]")?.removeAttribute("aria-current");
  result.replaceChildren();
  $("total").textContent =
    shown.length === items.length
      ? String(items.length)
      : shown.length + " / " + items.length;
  const frag = document.createDocumentFragment();
  for (const o of shown) {
    const cached = rowCache.get(o);
    if (cached) {
      frag.append(cached);
      continue;
    }
    const b = document.createElement("button");
    b.className = "row";
    b.id = "row-" + o.id;
    b.innerHTML =
      '<i style="background-position:' +
      (-o.index % 16) * 56 +
      "px " +
      -Math.floor((o.index % 512) / 16) * 42 +
      'px"></i><span><strong>' +
      o.name +
      "</strong><small>" +
      o.id +
      "　" +
      data.types[o.type] +
      " · " +
      o.scope +
      "</small></span>";
    b.firstChild.style.backgroundImage =
      'url("./register/thumbs' + Math.floor(o.index / 512) + '.webp")';
    if (o.confidence === "待辨") {
      b.querySelector("small").append(" · 待辨");
      b.classList.add("estimate");
    }
    if (o.model) {
      b.append(cube.cloneNode(true));
      b.title = "可单独环看";
    }
    b.onclick = () => {
      select(o, false);
      if (matchMedia("(max-width:760px) and (orientation:portrait)").matches)
        window.scrollTo(0, 0);
    };
    rowCache.set(o, b);
    frag.append(b);
  }
  result.append(frag);
  if (!shown.length) {
    result.innerHTML =
      "<p>没有符合条件的物件。<br/>可重置筛选或尝试其他关键词。</p>";
    $("pos").textContent = "0 / 0";
    request();
  }
  $("prev").disabled = $("next").disabled = shown.length < 2;
}
function filter(wanted) {
  const q = $("search").value.toLowerCase().trim().replaceAll("-", "");
  const type = $("category").value,
    mode = $("mode").value;
  shown = items.filter(
    (o) =>
      (!chapter || o.chapter === chapter) &&
      (!type || o.type === type || (type === "objects" && six(o))) &&
      (!mode ||
        (mode === "one"
          ? single(o)
          : mode === "known"
            ? single(o) && o.confidence !== "待辨"
            : mode === "family"
              ? six(o) && o.scope === "群组"
              : mode === "estimated"
                ? o.basis === "遮挡待辨"
                : mode === "yes"
                  ? o.model
                  : mode === "no"
                    ? !o.model
                    : o.confidence === "待辨")) &&
      searchable(o).includes(q),
  );
  [...$("chapters").children].forEach((b, i) =>
    b.setAttribute("aria-pressed", i === chapter),
  );
  list();
  const exact = wanted || q.toUpperCase();
  select(
    shown.find((o) => o.id === exact || o.id.replaceAll("-", "") === exact) ||
      shown[0],
  );
}
function resetFilters(id) {
  chapter = 0;
  for (const k of ["category", "search", "mode"]) $(k).value = "";
  filter(id);
}
function step(d) {
  if (shown.length)
    select(shown[(shown.indexOf(selected) + d + shown.length) % shown.length]);
}
function jump(e) {
  if (solo) view(false);
  const r = $("map").getBoundingClientRect();
  cx = start + clamp((e.clientX - r.x) / r.width, 0, 1) * (end - start);
  scale = height / 1600;
  cy = 800;
  request();
}
function bind() {
  $("onlyPeaks").onclick = () => {
    const showAll = $("category").value === "M";
    chapter = 0;
    $("search").value = $("mode").value = "";
    $("category").value = showAll ? "" : "M";
    filter(selected.id);
  };
  for (const b of $("facets").children) {
    b.onclick = () => {
      spin(false);
      updateView(b.dataset.view);
      preview?.setView(angle);
      const u = new URL(location.href);
      u.searchParams.set("angle", angle);
      history.replaceState(null, "", u);
    };
  }
  $("original").onclick = () => view(false);
  $("isolated").onclick = () => view(true);
  $("marks").onclick = () => {
    marking = !marking;
    $("marks").setAttribute("aria-pressed", marking);
    request();
  };
  $("spin").onclick = () =>
    spin($("spin").getAttribute("aria-pressed") !== "true");
  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  $("reset").onclick = resetView;
  $("plus").onclick = () => zoom(1.36);
  $("minus").onclick = () => zoom(1 / 1.36);
  $("clear").onclick = () => resetFilters(selected.id);
  $("search").oninput = () => filter();
  for (const id of ["category", "mode"]) $(id).onchange = () => filter();
  $("map").onpointerdown = (e) => {
    $("map").setPointerCapture(e.pointerId);
    jump(e);
  };
  $("map").onpointermove = (e) => {
    if ($("map").hasPointerCapture(e.pointerId)) jump(e);
  };
  addEventListener("keydown", (e) => {
    if (e.target.matches("input,select") || e.altKey || e.ctrlKey || e.metaKey)
      return;
    if (e.key === "Escape") view(false);
    if (e.key.startsWith("Arrow")) {
      const dir = ["ArrowRight", "ArrowUp"].includes(e.key) ? -1 : 1;
      if (e.target === $("map")) {
        if (solo) view(false);
        cx -= (dir * width * 0.65) / scale;
        request();
      } else step(dir);
      e.preventDefault();
    }
  });
  const active = new Map();
  const pair = () => {
    const [a, b] = active.values();
    return [
      (a.x + b.x) * 0.5,
      (a.y + b.y) * 0.5,
      Math.hypot(b.x - a.x, b.y - a.y),
    ];
  };
  let tap;
  for (const el of [canvas, $("solo")]) {
    const point = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.x, y: e.clientY - r.y };
    };
    el.onwheel = (e) => {
      e.preventDefault();
      const p = point(e);
      zoom(Math.exp(-clamp(e.deltaY, -180, 180) * 0.002), p.x, p.y);
    };
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      const p = point(e);
      active.set(e.pointerId, p);
      tap = active.size === 1 ? p : null;
      spin(false);
    };
    el.onpointermove = (e) => {
      const p = point(e),
        a = active.get(e.pointerId);
      if (!a) {
        if (!solo)
          canvas.style.cursor = markers.some(
            (m) => Math.hypot(m.x - p.x, m.y - p.y) < 13,
          )
            ? "pointer"
            : "grab";
        return;
      }
      if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 4) tap = null;
      const before = active.size === 2 && pair();
      active.set(e.pointerId, p);
      if (before) {
        const [x, y, d] = pair();
        zoom(clamp(d / Math.max(before[2], 1), 0.8, 1.25), x, y);
        if (!solo) {
          cx -= (x - before[0]) / scale;
          cy -= (y - before[1]) / scale;
        }
      } else if (solo) {
        updateView(null);
        preview?.drag(p.x - a.x, p.y - a.y);
      } else {
        cx -= (p.x - a.x) / scale;
        cy -= (p.y - a.y) / scale;
        request();
      }
    };
    el.onpointerup = (e) => {
      if (tap && !solo) {
        const hits = markers
          .map((m) => [Math.hypot(m.x - tap.x, m.y - tap.y), m.o])
          .sort((a, b) => a[0] - b[0]);
        if (hits[0]?.[0] < 16) select(hits[0][1]);
      }
      tap = null;
      active.delete(e.pointerId);
    };
    el.onlostpointercapture = el.onpointercancel = (e) => {
      active.delete(e.pointerId);
      tap = null;
    };
    el.ondblclick = (e) => {
      const p = point(e);
      zoom(1.6, p.x, p.y);
    };
  }
}
async function init() {
  const res = await fetch("./register/items.json");
  if (!res.ok) throw Error("缺少图录数据");
  data = await res.json();
  items = data.items;
  [start, end] = data.limits;
  items.forEach((o, i) => (o.index = i));
  overview.onload = request;
  overview.src = "./register/overview.webp";
  ["全卷", ...data.chapters].forEach((name, i) => {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => {
      chapter = i;
      filter();
    };
    $("chapters").append(b);
  });
  $("category").add(new Option("全部类别", ""));
  $("category").add(new Option("树木与人居", "objects"));
  for (const [key, name] of Object.entries(data.types))
    $("category").add(
      new Option(
        name + " · " + items.filter((o) => o.type === key).length,
        key,
      ),
    );
  for (const [label, value] of [
    ["全部状态", ""],
    ["六类单件", "one"],
    ["单件 · 排除待辨", "known"],
    ["可拆分群组", "family"],
    ["待辨树木", "estimated"],
    ["可环看", "yes"],
    ["仅定位", "no"],
    ["待辨", "maybe"],
  ])
    $("mode").add(new Option(label, value));
  measure();
  bind();
  new ResizeObserver(measure).observe(stage);
  const id = location.hash.slice(1).toUpperCase();
  const toSolo = new URL(location.href).searchParams.has("solo");
  if (new URL(location.href).searchParams.has("mountains"))
    $("category").value = "M";
  if (new URL(location.href).searchParams.has("objects"))
    $("category").value = "objects";
  filter(items.some((o) => o.id === id) ? id : "Q-0401");
  if (toSolo && selected.model) view(true);
  addEventListener("hashchange", () => resetFilters(location.hash.slice(1)));
}
init().catch((e) => {
  console.error(e);
  hint("图录载入失败，请通过静态服务器访问");
});
