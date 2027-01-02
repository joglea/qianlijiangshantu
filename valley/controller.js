import * as T from "three";
import { icon } from "./icons.js";
import { opening, createView, orbitDistance, flyLens } from "./view.js";

import { waterways } from "./water.js";
import {
  S,
  clamp,
  smooth,
  mix,
  waterLevel,
  channelWidth,
  stream,
  row,
} from "./survey.js";

const $ = (id) => document.getElementById(id),
  canvas = $("valley");
const rad = Math.PI / 180,
  pitch = Math.asin(S),
  params = new URLSearchParams(location.search);
const point = (x, y, z) => new T.Vector3(x, y, z);
const pose = (x, y, z, yaw, tilt, span) => ({
  target: point(x, y, z),
  yaw: yaw * rad,
  tilt: tilt * rad,
  span,
});
const axis = (s) =>
  point(
    Math.sin(s.yaw) * Math.cos(s.tilt),
    Math.sin(s.tilt),
    Math.cos(s.yaw) * Math.cos(s.tilt),
  );
const ease = (t) => smooth(0, 1, t);
const fmt = (v) => "00:" + String(Math.min(30, Math.floor(v))).padStart(2, "0");
const keys = new Set(),
  touch = new Map();

export async function start({ buildTerrain, populate, route, scroll }) {
  const view = createView(canvas, !!scroll);
  const land = await buildTerrain(view.scene, view.r);
  $("message").textContent = "正在安放楼阁与林木";
  await new Promise(requestAnimationFrame);
  const hamlet = populate(view.scene, land),
    water = waterways(view.scene, !scroll);
  const spot = (id, dy, ...other) => {
    let [x, y, z] = hamlet.spots[id];
    return pose(x, y + dy, z, ...other);
  };
  const { destinations, stops, stamps } = route(land, hamlet, {
    pose,
    opening,
    spot,
  });
  const full = !!scroll;
  const lo = scroll?.left ?? -1080,
    hi = scroll?.right ?? 1900;
  function visit(key) {
    const mark = destinations.find((d) => d[1] === key);
    if (!mark) return false;
    select(mark[2], mark[0]);
    return true;
  }
  let s = opening(),
    time = 0,
    run = 0,
    clock = 0,
    motion = true,
    hidden = false,
    proof = false,
    stored,
    place = "云起千峰",
    frames = 0,
    transition = null;
  let flight = false,
    pan = false,
    drag = false,
    first,
    pinch,
    tickTime = 0;
  let lastTap = null,
    hintUntil = performance.now() + 5600;
  const ray = new T.Raycaster();
  const terrain =
    land.terrain ??
    view.scene.children.filter((m) => m.material === land.material);
  let peakId = null,
    prior = null;
  function solo(enable) {
    if (!full || !peakId) return;
    interrupt();
    if (enable) {
      prior = { s, flight, place };
      const geometry = land.peaks.get(peakId).geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const { min: lo, max: hi } = geometry.boundingBox;
      const cx = (lo.x + hi.x) * 0.5,
        cz = (lo.z + hi.z) * 0.5;
      const cy = hi.y * 0.37;
      // Bound the projected extent through a full rotation, including this
      // peak's own apron. Use the same distance law as the interactive lens.
      const slopes = terrain.filter(
        (o) => o.name === peakId || o.userData.owner === peakId,
      );
      let vertical = 0,
        radius = 0,
        depth = 0;
      for (const o of slopes) {
        const p = o.geometry.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          if (p[i + 1] < -2) continue;
          const arm = Math.hypot(p[i] - cx, p[i + 2] - cz);
          radius = Math.max(radius, arm);
          vertical = Math.max(
            vertical,
            Math.abs(p[i + 1] - cy) * 0.90631 + 0.42262 * arm,
          );
          depth = Math.max(depth, 0.90631 * arm + 0.42262 * (p[i + 1] - cy));
        }
      }
      const goal =
        2.08 * Math.max(vertical, (radius * innerHeight) / innerWidth);
      let loSpan = goal,
        hiSpan = goal + depth + 100;
      for (let i = 0; i < 14; i++) {
        const span = (loSpan + hiSpan) / 2;
        const d = orbitDistance({ span });
        if (span * (1 - depth / d) < goal) loSpan = span;
        else hiSpan = span;
      }
      const span = Math.max(65, hiSpan);
      s = pose(cx, hi.y * 0.37, cz, s.yaw / rad, 25, span);
      flight = false;
      keys.clear();
      land.isolate(peakId);
    } else if (prior) {
      ({ s, flight, place } = prior);
      prior = null;
      land.isolate(null);
    }
    clearance(s);
    refresh();
  }
  if (full) $("solo").onclick = () => solo(!land.only);
  function surfacePoint(x, y) {
    const cam = view.project(s);
    ray.setFromCamera(
      new T.Vector2((x * 2) / innerWidth - 1, 1 - (y * 2) / innerHeight),
      cam,
    );
    const hit = ray
      .intersectObjects(
        land.only ? terrain.filter((m) => m.visible) : terrain,
        false,
      )
      .find((q) => q.point.y > 0.1);
    if (hit) return hit.point;
    return ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      new T.Vector3(),
    );
  }
  function ceiling(x, z) {
    const streamH =
      !land.only &&
      z > 132 &&
      z < 455 &&
      Math.abs(x - stream(z)) < channelWidth(z)
        ? waterLevel(z)
        : 0;
    return Math.max(land.ground(x, z), streamH, 0) + 1.8;
  }
  function constrain(c) {
    c.x = clamp(c.x, lo - 120, hi + 120);
    c.z = clamp(c.z, -1310, 1090);
    c.y = clamp(c.y, ceiling(c.x, c.z), 1490);
  }
  // Keep the lens above solid land without changing the requested frame
  // height. Decks and ink retain their physical scale during dolly moves.
  function clearance(p) {
    if (p.eye || (!p.fixedLens && !p.dolly && p.span >= 690)) {
      p.clearance = 0;
      return;
    }
    const look = axis(p),
      target = p.target;
    const d = orbitDistance(p);
    let end = d;
    const available = (u) =>
      target.y +
      u * look.y -
      ceiling(target.x + u * look.x, target.z + u * look.z);
    // In a solid mountain the pivot is often deep inside the body. A camera
    // barely above the surface compresses a nominal 8-unit view into a
    // microscopic strip. Keep the last part of the view ray clear.
    if (full && d < 1550 && !p.fixedLens && !p.dolly) {
      const ratio = 0.53;
      let start = 0;
      // Find the exit from the target's own slope before considering a
      // foreground wall. Refine the crossing to avoid two-unit steps.
      if (available(0) < 0) {
        while (start < 1100 && available(start) < 0) start += 2;
        let lo = Math.max(0, start - 2),
          hi = start;
        for (let i = 0; i < 10; i++) {
          const middle = 0.5 * (lo + hi);
          if (available(middle) < 0) lo = middle;
          else hi = middle;
        }
        end = Math.max(d, hi / ratio);
      }
      // A second ridge may be in front of the selected one.
      for (let j = 0; j < 4 && end < 1550; j++) {
        let last = 0;
        for (let n = 0; n <= 12; n++) {
          const u = end * (1 - n * 0.038);
          if (available(u) < 0) {
            last = u;
            break;
          }
        }
        if (!last) break;
        while (last < 1550 && available(last) < 0) last += 1;
        end = Math.max(end, last / ratio);
      }
    }
    while (end < 1550 && available(end) < 0) end += 2;
    p.clearance = end;
  }
  function tell(text) {
    $("hint").textContent = text;
    hintUntil = performance.now() + 4100;
  }
  function refresh() {
    $("fly").setAttribute("aria-pressed", flight);
    $("orbit").setAttribute("aria-pressed", !flight);
    $("flow").setAttribute("aria-pressed", motion);
    $("rev").setAttribute("aria-pressed", run === -1);
    $("play").setAttribute("aria-label", run ? "暂停" : "播放");
    icon($("play"), run ? "pause" : "play");
    if (full) {
      $("solo").hidden = !peakId;
      $("solo").setAttribute("aria-pressed", !!land.only);
      $("solo").textContent = land.only ? "回山群" : "独峰";
    }
    $("where").textContent = place;
    $("pad").hidden = !flight;
    $("goto").setAttribute("aria-expanded", !$("places").hidden);
  }
  function hide(yes) {
    hidden = yes;
    $("show").hidden = !yes;
    $("ui").hidden = yes;
  }
  function closeList() {
    $("places").hidden = true;
    $("goto").setAttribute("aria-expanded", false);
  }
  function interrupt() {
    if (run) {
      run = 0;
      refresh();
    }
    if (transition) {
      s.eye = s.target.clone().addScaledVector(axis(s), transition.dist);
      constrain(s.eye);
      delete s.dolly;
      transition = null;
    }
    closeList();
    hintUntil = 0;
  }
  function select(p, title, preserve = false) {
    interrupt();
    if (full && !preserve) {
      peakId = p.mountain || null;
      prior = null;
      land.isolate(null);
    }
    flight = false;
    keys.clear();
    s = { ...p, target: p.target.clone() };
    place = title;
    clearance(s);
    refresh();
  }
  function reset() {
    time = 0;
    select(opening(), "云起千峰");
  }
  function frameAt(t) {
    let i = 0;
    while (i < stamps.length - 2 && t > stamps[i + 1]) i++;
    const a = stops[i],
      b = stops[i + 1],
      u = ease((t - stamps[i]) / (stamps[i + 1] - stamps[i]));
    return {
      target: a.target.clone().lerp(b.target, u),
      span: Math.exp(mix(Math.log(a.span), Math.log(b.span), u)),
      tilt: mix(a.tilt, b.tilt, u),
      yaw: mix(a.yaw, b.yaw, u),
    };
  }
  function seek(t, d = 0) {
    if (full) {
      peakId = null;
      prior = null;
      land.isolate(null);
    }
    flight = false;
    transition = null;
    keys.clear();
    closeList();
    time = clamp(t, 0, 30);
    s = frameAt(time);
    run = d;
    place = full ? "全卷漫游" : "山谷漫游";
    hintUntil = 0;
    refresh();
  }
  function play(d) {
    if (run === d || (d === 1 && run)) {
      interrupt();
      return;
    }
    seek(d > 0 && time >= 30 ? 0 : d < 0 && time <= 0 ? 30 : time, d);
  }
  function enterFlight(blend = true) {
    if (flight) return;
    interrupt();
    flight = true;
    const dist = Math.max(2.2, s.span * flyLens);
    const eye = s.target.clone().addScaledVector(axis(s), dist);
    constrain(eye);
    if (blend) transition = { began: performance.now(), dist };
    else s.eye = eye;
    place = "自由飞行";
    refresh();
    tell(
      matchMedia("(pointer:fine)").matches
        ? "W A S D 移动　Q E 升降　Shift 加速　Z 慢行"
        : "拖动转向　按方向键飞行",
    );
  }
  function orbit() {
    interrupt();
    if (s.eye) {
      const hit = surfacePoint(innerWidth / 2, innerHeight / 2);
      const d = hit ? clamp(s.eye.distanceTo(hit), 4, 650) : 175;
      s.target = s.eye.clone().addScaledVector(axis(s), -d);
      s.span = d / flyLens;
      s.fixedLens = true;
      s.tilt = clamp(s.tilt, 0.035, 1.558);
      delete s.eye;
    }
    flight = false;
    keys.clear();
    place = full ? "群山环绕" : "山谷环绕";
    refresh();
  }
  function flyBy(dx, dy, dz) {
    if (!s.eye) return;
    const right = point(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    const delta = right.multiplyScalar(dx).addScaledVector(axis(s), -dz);
    delta.y += dy;
    const n = Math.ceil(delta.length() / 2.5);
    for (let i = 0; i < n; i++) {
      s.eye.addScaledVector(delta, 1 / n);
      constrain(s.eye);
    }
  }
  function manual() {
    interrupt();
    if (flight && !s.eye) {
      s.eye = s.target.clone().addScaledVector(axis(s), s.span * flyLens);
      constrain(s.eye);
    }
  }
  function zoom(f) {
    manual();
    if (s.eye) {
      const h = s.eye.y - ceiling(s.eye.x, s.eye.z);
      flyBy(0, 0, -Math.log(f) * clamp(9 + h * 0.88, 6, 185));
    } else
      s.span = clamp(
        s.span * f,
        3.4,
        full
          ? Math.max(2400, (((hi - lo) * innerHeight) / innerWidth) * 1.12)
          : 1760,
      );
  }
  function move(dx, dy, panning) {
    manual();
    if (panning && !flight) {
      const scale = s.span / innerHeight;
      s.target.x -= scale * dx * Math.cos(s.yaw);
      s.target.z += scale * dx * Math.sin(s.yaw);
      s.target.y += scale * dy;
      s.target.y = clamp(s.target.y, 1, 700);
      s.target.x = clamp(s.target.x, lo, hi);
      s.target.z = clamp(s.target.z, -880, 820);
    } else {
      const unit =
        (flight ? 2.84 : 4.24) /
        Math.min(innerWidth * 1.24, innerHeight * 1.53);
      s.yaw += dx * unit * (flight ? 1 : -1);
      s.tilt = clamp(
        s.tilt + ((dy * 2.43) / innerHeight) * (flight ? -1 : 1),
        flight ? -1.551 : 0.018,
        1.553,
      );
    }
  }
  function focus(x, y) {
    manual();
    const pos = surfacePoint(x, y);
    if (
      !pos ||
      pos.x < lo - 130 ||
      pos.x > hi + 70 ||
      pos.z < -1090 ||
      pos.z > 880
    )
      return;
    const span = clamp(s.span * 0.28, 6, 150);
    select(
      { target: pos, yaw: s.yaw, tilt: clamp(s.tilt, 0.12, 1.53), span },
      "山石近观",
      true,
    );
  }

  function two() {
    const [a, b] = [...touch.values()];
    return [a.distanceTo(b), a.clone().lerp(b, 0.5)];
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    manual();
    touch.set(e.pointerId, new T.Vector2(e.clientX, e.clientY));
    first = [e.clientX, e.clientY];
    drag = touch.size > 1;
    pan = e.shiftKey || e.button === 2;
    if (touch.size === 2) pinch = two();
  };
  canvas.onpointermove = (e) => {
    if (!touch.has(e.pointerId)) return;
    const now = new T.Vector2(e.clientX, e.clientY);
    const prev = touch.get(e.pointerId);
    touch.set(e.pointerId, now);
    if (touch.size === 2) {
      const next = two();
      zoom(clamp(pinch[0] / Math.max(1, next[0]), 0.75, 1.3));
      if (!flight) move(next[1].x - pinch[1].x, next[1].y - pinch[1].y, true);
      pinch = next;
      drag = true;
    } else if (touch.size === 1) {
      if (!drag && Math.hypot(e.clientX - first[0], e.clientY - first[1]) < 3)
        return;
      move(
        now.x - (drag ? prev.x : first[0]),
        now.y - (drag ? prev.y : first[1]),
        pan,
      );
      drag = true;
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (!touch.delete(e.pointerId) || touch.size) return;
        if (e.type === "pointerup" && !drag && e.pointerType === "touch") {
          if (
            lastTap &&
            performance.now() - lastTap.t < 360 &&
            Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30
          ) {
            focus(e.clientX, e.clientY);
            lastTap = null;
          } else lastTap = { x: e.clientX, y: e.clientY, t: performance.now() };
        }
      };
  canvas.ondblclick = (e) => {
    if (e.sourceCapabilities?.firesTouchEvents) return;
    focus(e.clientX, e.clientY);
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(
        Math.exp(
          clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -200, 200) * 0.00166,
        ),
      );
    },
    { passive: false },
  );
  function compare() {
    if (!proof) {
      interrupt();
      stored = { s, flight, place, only: land.only };
      if (full) land.isolate(null);
      proof = true;
      flight = false;
      keys.clear();
      s = full ? scroll.reference(stored.s) : opening();
      if (!full) $("original").src = "./valley/ridge.jpg";
      $("proof").hidden = false;
      $("ui").hidden = true;
      $("split").value = "500";
      resize();
      $("split").oninput();
    } else {
      proof = false;
      ({ s, flight, place } = stored);
      if (full) land.isolate(stored.only);
      $("proof").hidden = true;
      $("ui").hidden = false;
      refresh();
    }
  }
  function resize() {
    if (full) {
      if (proof) scroll.split(s, land);
      return;
    }
    if (proof) s = opening();
    $("proof").style.setProperty(
      "--cx",
      ((s.target.x + 90) * innerHeight) / s.span + "px",
    );
  }
  addEventListener("resize", resize);
  $("split").oninput = () =>
    $("proof").style.setProperty(
      "--split",
      Number($("split").value) / 10 + "%",
    );
  $("compare").onclick = $("exit").onclick = compare;
  $("reset").onclick = reset;
  $("orbit").onclick = orbit;
  $("fly").onclick = () => enterFlight();
  $("plus").onclick = () => zoom(0.759);
  $("minus").onclick = () => zoom(1 / 0.759);
  $("north").onclick = () => {
    if (flight) orbit();
    interrupt();
    s.yaw = 0;
    s.tilt = pitch;
  };
  $("play").onclick = () => play(1);
  $("rev").onclick = () => play(-1);
  $("seek").oninput = () => seek(Number($("seek").value));
  $("seek").onwheel = (e) => {
    e.preventDefault();
    seek(time + Math.sign(e.deltaY) * 0.4);
  };
  $("flow").onclick = () => {
    motion = !motion;
    refresh();
  };
  $("closeList").onclick = closeList;
  $("goto").onclick = () => {
    $("places").hidden = !$("places").hidden;
    $("goto").setAttribute("aria-expanded", !$("places").hidden);
    hintUntil = 0;
  };
  $("help").onclick = () => {
    interrupt();
    keys.clear();
    $("guide").showModal();
  };
  $("cancel").onclick = () => $("guide").close();
  $("hide").onclick = () => hide(true);
  $("show").onclick = () => hide(false);
  $("full").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      hide(true);
    }
  };
  if (!document.fullscreenEnabled) $("full").hidden = true;
  if (full) scroll.attach(destinations, visit, () => s, select, land);
  else
    for (const [i, [name, id, p]] of destinations.entries()) {
      const b = document.createElement("button");
      b.dataset.id = id;
      b.innerHTML =
        "<small>" + String(i + 1).padStart(2, "0") + "</small>" + name;
      b.onclick = () => select(p, name);
      $("destinations").append(b);
    }
  for (const b of $("pad").querySelectorAll("button")) {
    b.onpointerdown = (e) => {
      e.preventDefault();
      manual();
      b.setPointerCapture(e.pointerId);
      keys.add(b.dataset.key);
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        () => keys.delete(b.dataset.key);
  }
  addEventListener("keydown", (e) => {
    if (e.target?.type === "search" && e.key !== "Escape") return;
    if ($("guide").open || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (proof) {
      if (k === "escape") compare();
      return;
    }
    if (k === " " || k.startsWith("arrow")) e.preventDefault();
    if (e.repeat) return;
    if (
      [
        "w",
        "a",
        "s",
        "d",
        "q",
        "e",
        "arrowup",
        "arrowdown",
        "arrowleft",
        "arrowright",
      ].includes(k)
    ) {
      if (!flight) enterFlight(false);
      manual();
    }
    keys.add(k);
    if (k === "h") hide(!hidden);
    if (k === "r") reset();
    if (k === "o") orbit();
    if (k === "f") flight ? orbit() : enterFlight();
    if (k === " ") play(1);
    if (k === "escape") {
      hide(false);
      closeList();
    }
  });
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => {
    keys.clear();
    touch.clear();
  });
  function update(dt, now) {
    if (run) {
      time = clamp(time + dt * run, 0, 30);
      s = frameAt(time);
      if (time === 30 || time === 0) {
        run = 0;
        refresh();
      }
    }
    if (transition) {
      const t = ease((now - transition.began) / 790);
      if (t >= 1) {
        s.eye = s.target.clone().addScaledVector(axis(s), transition.dist);
        constrain(s.eye);
        transition = null;
        delete s.dolly;
      } else s.dolly = t;
    }
    if (s.eye && keys.size) {
      const key = (k) => (keys.has(k) ? 1 : 0);
      const available = s.eye.y - ceiling(s.eye.x, s.eye.z);
      let pace =
        dt *
        (key("shift")
          ? 220
          : key("z")
            ? 4
            : clamp(available * 0.9 + 15, 12, 121));
      flyBy(
        (key("d") - key("a") + key("arrowright") - key("arrowleft")) * pace,
        (key("e") - key("q")) * pace,
        (key("w") - key("s") + key("arrowup") - key("arrowdown")) * pace,
      );
    }
    if (motion) clock += dt;
    hamlet.animate(clock);
    water(clock);
    if (!s.eye) clearance(s);
    if (full) {
      land.clock.value = clock;
      scroll.follow(s, time, run);
    }
    view.draw(s, clock);
    frames++;
    const angle = Math.round(s.yaw / rad);
    $("needle").setAttribute("transform", "rotate(" + -angle + " 34 34)");
    $("degree").textContent =
      angle % 360 === 0 ? "正面" : (((angle % 360) + 360) % 360) + "°";
    $("time").textContent = fmt(time);
    $("seek").value = String(time);
    $("seek").style.setProperty("--progress", (time / 30) * 100 + "%");
    $("hint").style.opacity = now > hintUntil ? "0" : "1";
  }
  const frame = (now) => {
    const dt =
      tickTime && !document.hidden
        ? clamp((now - tickTime) / 1000, 0, 0.23)
        : 0;
    tickTime = now;
    if (!$("guide").open) update(dt, now);
    requestAnimationFrame(frame);
  };
  if (params.has("review")) {
    // Review the same world point through a camera turn. Only enabled by ?review.
    window.probe = (x, y) => {
      const point = surfacePoint(x * innerWidth, y * innerHeight);
      if (!point) return null;
      return {
        point: point.toArray(),
        sheet: [point.x, row(point.y, point.z)],
      };
    };
    window.observe = (point) => {
      const q = new T.Vector3(...point).project(view.camera);
      const gl = view.r.getContext();
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight;
      const x = Math.round((q.x + 1) * w * 0.5),
        y = Math.round((q.y + 1) * h * 0.5);
      if (x < 4 || y < 4 || x >= w - 4 || y >= h - 4) return null;
      const pixels = new Uint8Array(9 * 9 * 4);
      gl.readPixels(x - 4, y - 4, 9, 9, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const rgb = [0, 0, 0];
      for (let i = 0; i < pixels.length; i += 4)
        for (let j = 0; j < 3; j++) rgb[j] += pixels[i + j] / 81;
      return { x, y, rgb };
    };
    if (full) {
      window.visit = visit;
      window.peakIds = [...land.peaks.keys()];
      window.inspectScroll = () => land.features;
      window.inspectPose = (id, yaw, tilt, span, isolate = false) => {
        if (!visit(id)) throw Error(id);
        if (isolate) solo(true);
        if (yaw != null) s.yaw = yaw * rad;
        if (tilt != null) s.tilt = tilt * rad;
        if (span != null) s.span = span;
        update(0, performance.now());
        return window.review();
      };
    }
    window.frame = (yaw, tilt, span) => {
      s = opening();
      s.yaw = yaw * rad;
      s.tilt = tilt * rad;
      s.span = span;
      update(0, performance.now());
    };
    window.review = () => ({
      yaw: s.yaw / rad,
      tilt: s.tilt / rad,
      span: s.span,
      eye: view.camera.position.toArray(),
      target: s.target.toArray(),
      flight,
      place,
      proof,
      motion,
      run,
      frames,
      time,
      size: [canvas.width, canvas.height],
      trees: hamlet.roots.length,
      houses: hamlet.houses.length,
      peaks: land.peaks.size,
      isolated: !!land.only,
      draw: view.r.info.render.calls,
    });
    if (!params.has("ui")) {
      $("ui").hidden = true;
      motion = false;
    }
  }
  if (params.has("solo") && full && visit(params.get("at")) && peakId)
    solo(true);
  else if (!visit(params.get("at")))
    tell("拖动环绕　·　滚轮或双指缩放　·　双击近看");
  refresh();
  update(0, performance.now());
  $("loading").hidden = true;
  window.ready = true;
  requestAnimationFrame(frame);
}
export function reportFailure(err) {
  console.error(err);
  $("message").textContent = "载入失败，请刷新页面。" + err.message;
  $("loading").querySelector("i").hidden = true;
}
