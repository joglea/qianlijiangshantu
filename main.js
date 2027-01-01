import * as T from "three";
import { makeRenderer } from "./renderer";
import { pitch, bank, rad, chapters, shot } from "./timeline";
import { Closeup } from "./closeup";
import { Atlas } from "./atlas";
import { packingStats } from "./splat-pool";
import { orbitPose, flightFloor } from "./lens";
import sightlines from "./sightlines.json";
import { stops, views } from "./stops";
import "./style.css";
const $ = (id) => document.getElementById(id);
const cls = (name, val) => document.body.classList.toggle(name, val);
const clamp = T.MathUtils.clamp;
const ids = ["story", "orbit", "fly"],
  vols = "一二三四五六".split("");
const fmt = (t) => "00:" + String(Math.floor(t + 0.00001)).padStart(2, "0");
document
  .querySelectorAll("svg:not([viewBox])")
  .forEach((s) => s.setAttribute("viewBox", "0 0 24 24"));
const params = new URLSearchParams(location.search);
const canvas = $("land");
let broken = false;
function fail(err) {
  if (broken) return;
  broken = true;
  console.error(err);
  $("loading").hidden = false;
  $("loadMsg").textContent =
    "请通过 HTTP 打开网页，并检查浏览器的 WebGL 2 与图形加速。";
  $("loading").querySelector("i").hidden = true;
}
async function init() {
  const {
    scene,
    spark,
    r,
    cam,
    ortho,
    resize,
    setup,
    draw,
    orderStats,
    frameReady,
    invalidate,
    motionStatus,
    pigmentReady,
    rocks,
  } = makeRenderer(canvas);
  let aspect = 1,
    frames = 0,
    auto = false,
    pausedByModal = 0;
  const atlas = new Atlas(scene, fail);
  const fine = new Closeup(scene);
  const terrainReady = atlas.loadGround().catch(fail);
  const state = {
    heightAt: (x, z) => atlas.height(x, z),
    time: clamp(Number(params.get("t")) || 0, 0, 30),
    cover: !params.has("t"),
    flat: false,
    overview: false,
    raw: false,
    dir: 0,
    fade: 0,
  };
  const pointer = new T.Vector2(),
    drift = new T.Vector2(),
    keys = new Set();
  const flow = $("flow");
  $("nibs").checked = params.get("nibs") !== "0";
  $("mist").checked = params.get("mist") !== "0";
  flow.checked = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.flowTime = state.time;
  flow.onchange = () => {
    state.moving = flow.checked;
  };
  flow.onchange();
  let mode = "story",
    nav = null,
    proof = null,
    shotNow,
    ready = false,
    seekVersion = 0,
    preload = null,
    holding = false;
  function dimensions() {
    aspect = innerWidth / innerHeight;
    resize(innerWidth, innerHeight);
    if (state.overview) limitProof();
  }
  dimensions();
  addEventListener("resize", dimensions);
  // Timeline shots and their interactive continuation share a physical
  // dolly. Store the long-lens part separately, including the shorter
  // lens at the bridge. This also keeps prefetch and drawing in sync.
  function survey(time, cover = false) {
    const s = shot(time, aspect, cover);
    if (!cover) {
      s.chapterLens = { span: s.span, ratio: s.radius / s.span - 2.35 };
      s.radius = 2.35 * s.span;
    }
    s.scrollOrbit = true;
    s.mist = $("mist").checked;
    s.fineShore = $("fineShore").checked;
    s.showEstimates = $("inkTrees").checked;
    return s;
  }
  function snap() {
    const s = state.flat ? proof : nav || survey(state.time, state.cover);
    const pose = { ...s, target: s.target.clone() };
    // Switching controls alone must not move the optical centre.
    pose.flight = mode === "fly" && !state.flat && nav?.launch !== 1;
    // Opening the controls only changes the UI. Use the interactive
    // orbit pose, terrain clearance and lens even before the first drag.
    pose.scrollOrbit =
      !!(state.cover || s.chapterLens) && !state.flat && !pose.flight;
    const opening = pose.scrollOrbit && !nav;
    // Use the physical orbit axis for hover parallax as well. Capture
    // that same axis on pointer down, including an off-centre grab.
    if (opening) {
      pose.yaw += drift.x * 0.004;
      pose.tilt += drift.y * 0.003;
    }
    // Keep the exact orbit selection until the first actual displacement.
    if (pose.flight && pose.handOff && !pose.context) pose.anchored = true;
    else pose.anchored = false;
    if (opening || (nav && !state.flat && mode === "orbit")) {
      // Forecast in the orbit controls' axes. Terrain clearance changes
      // the effective pitch and radius nonlinearly, even on a level drag.
      if (
        nav &&
        !pose.objectId &&
        pose.span < 49 &&
        shotNow?.target.equals(pose.target) &&
        shotNow.span === pose.span &&
        Number.isFinite(shotNow.axisTilt)
      ) {
        const yaw = pose.yaw - shotNow.yaw,
          tilt = pose.tilt - shotNow.axisTilt;
        if (
          Math.abs(yaw) + Math.abs(tilt) > 1e-6 &&
          Math.hypot(yaw, tilt) < 0.46
        ) {
          let nextYaw = pose.yaw,
            nextTilt = pose.tilt;
          pose.nextOrbit = [1, 2, 3].map(() => {
            nextYaw += yaw;
            nextTilt = clamp(nextTilt + tilt, 0.045, 1.54);
            const next = { ...pose, yaw: nextYaw, tilt: nextTilt };
            return { yaw: nextYaw, ...orbitPose(next, atlas) };
          });
        }
      }
      Object.assign(pose, orbitPose(pose, atlas));
    }
    if (pose.objectId && !state.flat) {
      const p = pose.target;
      pose.buried = T.MathUtils.smoothstep(atlas.height(p.x, p.z) - p.y, 0, 7);
      // Recessed falls need room for the foot as well as the lip.
      // This mask releases as the eye leaves the selected waterfall.
      if (pose.objectId.startsWith("V-")) {
        const clearance = {
          "V-0302": 0.96,
          "V-0304": 0.95,
          "V-0402": 0.93,
          "V-0403": 0.87,
          "V-0404": 0.92,
          "V-0501": 1,
          "V-0801": 0.88,
          "V-0802": 0.9,
          "V-0803": 0.97,
        };
        pose.buried = Math.max(pose.buried, clearance[pose.objectId] || 0);
      }
    }
    pose.mist = nav || opening ? $("mist").checked : undefined;
    pose.fineShore = $("fineShore").checked;
    pose.showEstimates = $("inkTrees").checked;
    return pose;
  }
  function ui() {
    const n = Math.min(5, Math.floor(state.time / 5));
    cls("intro", state.cover && mode === "story" && !state.flat);
    cls("free", mode !== "story");
    cls("flying", mode === "fly" && !state.flat);
    cls("flat", state.flat);
    cls("overview", state.overview);
    $("skyBand").hidden = !state.overview;
    $("sky").setAttribute("aria-pressed", String(state.overview));
    cls("playing", state.dir !== 0);
    cls("rewind", state.dir < 0);
    $("raw").setAttribute(
      "aria-pressed",
      String(state.flat && !state.overview),
    );
    ids.forEach((id) =>
      $(id).setAttribute("aria-pressed", String(id === mode && !state.flat)),
    );
    $("play").setAttribute("aria-label", state.dir ? "暂停" : "播放");
    $("vol").textContent = "第" + vols[n] + "景";
    $("chapter").textContent = chapters[n][0];
    $("hint").textContent = state.flat
      ? "拖动看全卷 · 滚轮缩放"
      : mode === "fly"
        ? "WASD 飞行 · Q / E 升降"
        : mode === "orbit"
          ? auto
            ? "O 停止环绕"
            : "拖动旋转 · 滚轮推拉 · O 自动环绕"
          : "滚动展卷 · 拖动环视";
    $("mouse").hidden = mode !== "story";
    $("guidance").textContent =
      innerWidth > 940
        ? ""
        : state.flat
          ? "拖动看全卷 · 双指缩放"
          : mode === "orbit"
            ? "拖动旋转 · 双指缩放"
            : "";
    updateClock();
  }
  function updateClock() {
    if (state.overview) {
      const width = Math.min(13562, proof.span * aspect);
      $("sweep").value = proof.target.x;
      $("extent").style.width = (width / 13562) * 100 + "%";
      $("extent").style.left =
        ((proof.target.x - 682 - width / 2) / 13562) * 100 + "%";
      $("skyHint").textContent =
        innerWidth < 650
          ? "全卷俯览　·　轻触选景　双指缩放"
          : "全卷俯览　·　点选上图移步，滚轮缩放，按 F 飞入";
    }
    const ratio = state.flat
      ? clamp(
          (14244 - 0.5 * proof.span * aspect - proof.target.x) /
            (13562 - proof.span * aspect),
          0,
          1,
        )
      : state.time / 30;
    $("time").textContent = state.flat
      ? "画心 " + Math.round(ratio * 100) + "%"
      : fmt(state.time);
    $("scrub").value = String(ratio * 30);
    $("scrub").setAttribute("aria-label", state.flat ? "全卷位置" : "展卷进度");
    $("track").style.setProperty("--pct", ratio * 100 + "%");
  }
  function stop() {
    state.dir = 0;
    preload = null;
    auto = false;
  }
  let landing;
  function travel(t, dir = 0, cover = false) {
    // A seek can cross the entire painting. Keep the previous buffer
    // until the new rock and registered colour are in the sorted draw.
    landing = { survey: true, deadline: performance.now() + 1800 };
    stop();
    state.time = clamp(t, 0, 30);
    state.cover = cover;
    state.dir = dir;
    state.overview = state.flat = state.raw = false;
    mode = "story";
    nav = null;
    proof = null;
    holding = false;
    seekVersion++;
    drift.set(0, 0);
    pointer.set(0, 0);
    ui();
  }
  function play(d) {
    if (state.dir === d) {
      stop();
      ui();
      return;
    }
    const start =
      d > 0 && state.time >= 29.999
        ? 0
        : d < 0 && state.time <= 0.001
          ? 30
          : state.time;
    travel(start, d);
  }
  function togglePlay() {
    if (state.dir) {
      stop();
      ui();
    } else play(1);
  }
  function change(m) {
    if (m === "story") {
      travel(state.time, 0, state.cover);
      return;
    }
    if (m === mode && !state.flat && m === "orbit") {
      auto = !auto;
      ui();
      return;
    }
    if (m === mode && !state.flat) return;
    const s = snap();
    const fromSky = state.overview;
    if (state.overview) {
      delete s.overview;
      s.radius = Math.min(2500, s.span * 4.31);
      s.tilt = pitch;
    }
    stop();
    state.overview = state.flat = state.raw = false;
    mode = m;
    if (m === "orbit") {
      s.radius = s.dolly ?? 2.35 * s.span;
      s.tilt = s.axisTilt ?? s.tilt;
      delete s.launch;
      delete s.dolly;
      delete s.axisTilt;
      delete s.flightStart;
      delete s.handOff;
    } else {
      // Preserve a close-up's framing on entry into free flight.
      if (!nav && !fromSky && !s.scrollOrbit) s.radius = s.span * 1.92;
      else if (nav && !fromSky) s.dolly = nav.radius;
      if (s.scrollOrbit && !fromSky) {
        s.launch = 1;
        s.inspectTerrain = false;
      }
      if (s.objectId) {
        s.handOff = true;
        s.flightStart = eyeAt(s);
      }
    }
    nav = s;
    ui();
  }
  function toggleProof(overview = false) {
    stop();
    if (!state.flat || state.overview !== overview) {
      const s = snap();
      const v = 400 + 0.405 * s.target.z - Math.cos(pitch) * s.target.y;
      state.overview = overview;
      proof = {
        overview,
        target: bank(s.target.x, overview ? 290 : clamp(v, 145, 435), 85),
        span: overview ? 580 : Math.min(580, Math.max(225, s.span)),
        radius: 2500,
        yaw: 0,
        tilt: pitch,
      };
      state.flat = state.raw = true;
      limitProof();
    } else state.overview = state.flat = state.raw = false;
    ui();
  }
  function limitProof() {
    const half = proof.span / 2;
    const v = clamp(
      400 + 0.405 * proof.target.z - Math.cos(pitch) * proof.target.y,
      half,
      580 - half,
    );
    proof.target.copy(
      bank(
        clamp(proof.target.x, 682 + half * aspect, 14244 - half * aspect),
        v,
        85,
      ),
    );
    updateClock();
  }
  function zoom(factor) {
    if (state.flat) {
      proof.span = clamp(proof.span * factor, 45, 580);
      limitProof();
    } else if (mode === "orbit") {
      const previous = nav.radius;
      nav.radius = clamp(
        previous * factor,
        nav.objectKey ? 1.55 : 8,
        Math.max(1930, previous),
      );
      nav.span *= nav.radius / previous;
    } else if (mode === "fly") {
      nav.inspectTerrain = nav.inspectPeaks = true;
      move(
        0,
        0,
        -Math.log(factor) *
          Math.min(
            nav.radius * 0.65,
            nav.objectKey ? 4 + atlas.closeTo * 0.66 : 160,
          ),
      );
    }
  }
  function eyeAt(s) {
    const r = s.radius * Math.cos(s.tilt);
    return new T.Vector3(
      r * Math.sin(s.yaw),
      s.radius * Math.sin(s.tilt),
      r * Math.cos(s.yaw),
    ).add(s.target);
  }
  function updateStudy(s, eye) {
    if (!s.objectId) return;
    const extent = clamp(Math.hypot(...s.subjectSize), 6, 90);
    const pan = s.target.distanceTo(s.subjectCenter);
    const travel = s.flightStart ? eye.distanceTo(s.flightStart) : 0;
    // Also release a stationary eye that has turned away, and a subject
    // that is now far smaller than the frame in orbit.
    const excursion = Math.max(
      travel,
      pan * 0.86,
      s.flightStart ? 0 : s.span * 0.15,
    );
    s.context = T.MathUtils.smoothstep(
      excursion,
      0.52 * extent + 3,
      1.55 * extent + 16,
    );
    if (s.context >= 1) {
      for (const k of [
        "objectKey",
        "objectId",
        "subjectSize",
        "subjectCenter",
        "itemStart",
        "itemEnd",
        "handOff",
        "flightStart",
        "buried",
      ])
        delete s[k];
    }
  }
  function move(x, y, z) {
    const forward = new T.Vector3(
      -Math.sin(nav.yaw) * Math.cos(nav.tilt),
      -Math.sin(nav.tilt),
      -Math.cos(nav.yaw) * Math.cos(nav.tilt),
    );
    const right = new T.Vector3(Math.cos(nav.yaw), 0, -Math.sin(nav.yaw));
    nav.target.addScaledVector(right, x).addScaledVector(forward, z);
    // High climbs keep the valley in sight. Elevate the eye around the
    // point of interest instead of translating the focus into empty sky.
    const was = nav.target.y + nav.radius * Math.sin(nav.tilt);
    const up = Math.min(y, 1400 - was);
    const hold =
      !nav.objectId && nav.tilt > 0.065
        ? Math.max(0, was + up - 305) - Math.max(0, was - 305)
        : 0;
    nav.target.y += up - hold;
    if (hold) {
      const oldRadius = nav.radius;
      const flat = oldRadius * Math.cos(nav.tilt);
      const rise = oldRadius * Math.sin(nav.tilt) + hold;
      nav.tilt = Math.min(1.54, Math.atan2(rise, flat));
      nav.radius = Math.hypot(flat, rise);
      nav.span = clamp(nav.span * (nav.radius / oldRadius), 1, 1100);
      forward.set(
        -Math.sin(nav.yaw) * Math.cos(nav.tilt),
        -Math.sin(nav.tilt),
        -Math.cos(nav.yaw) * Math.cos(nav.tilt),
      );
      delete nav.axisTilt;
    }
    const cp = nav.target.clone().addScaledVector(forward, -nav.radius);
    updateStudy(nav, cp);
    const floor = flightFloor(nav, atlas, cp.x, cp.z);
    nav.target.add(
      new T.Vector3(
        clamp(cp.x, 682, 14244) - cp.x,
        clamp(cp.y, floor, 1400) - cp.y,
        clamp(cp.z, -1760, 2450) - cp.z,
      ),
    );
  }
  function drag(dx, dy, pan, spanAtStart) {
    if (mode === "story" && !state.flat) change("orbit");
    const s = state.flat ? proof : nav,
      scale = (spanAtStart ?? s.span) / innerHeight;
    if (state.flat) {
      proof.target.x -= dx * scale;
      proof.target.z -= (dy * scale) / 0.405;
      limitProof();
    } else if (pan) {
      s.target.addScaledVector(
        new T.Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw)),
        -dx * scale,
      );
      s.target.y += dy * scale;
    } else {
      auto = false;
      const old = s.launch ? eyeAt(s) : cam.position.clone();
      s.yaw -= (dx * 5.4) / Math.min(innerWidth * 1.2, innerHeight * 1.55);
      s.tilt = clamp(
        s.tilt + (dy * 3.2) / innerHeight,
        mode === "fly" ? -1.51 : 0.045,
        1.54,
      );
      if (mode === "fly") {
        s.inspectTerrain = s.inspectPeaks = true;
        delete s.axisTilt;
        s.target
          .copy(old)
          .sub(
            new T.Vector3(
              Math.sin(s.yaw) * Math.cos(s.tilt),
              Math.sin(s.tilt),
              Math.cos(s.tilt) * Math.cos(s.yaw),
            ).multiplyScalar(s.radius),
          );
      }
    }
  }
  const active = new Map();
  let pinchSpan,
    gesture = "",
    start = null;
  const two = () => {
    const [a, b] = active.values();
    return [a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b)];
  };
  canvas.onpointerdown = (e) => {
    if (!ready) return;
    canvas.setPointerCapture(e.pointerId);
    const p = new T.Vector2(e.clientX, e.clientY);
    active.set(e.pointerId, p);
    if (active.size === 1) {
      gesture = "";
      start = p;
    }
    if (active.size === 2) {
      if (!state.flat && mode === "story") change("orbit");
      // Both contacts move in separate events. Use the same translation
      // scale for the whole gesture so a centred pinch keeps its pivot.
      pinchSpan = (state.flat ? proof : nav).span;
      gesture = "two";
    }
  };
  canvas.onpointermove = (e) => {
    const p = new T.Vector2(e.clientX, e.clientY);
    if (!active.has(e.pointerId)) {
      if (e.pointerType === "mouse")
        pointer.set((p.x / innerWidth) * 2 - 1, (p.y / innerHeight) * 2 - 1);
      return;
    }
    if (active.size === 2) {
      const [a, d] = two();
      active.set(e.pointerId, p);
      const [b, f] = two();
      zoom(clamp(d / Math.max(1, f), 0.72, 1.38));
      drag(b.x - a.x, b.y - a.y, true, pinchSpan);
      return;
    }
    if (active.size !== 1) return;
    const delta = p.clone().sub(active.get(e.pointerId));
    if (!gesture) {
      if (start.distanceTo(p) < 4) return;
      gesture =
        e.pointerType === "touch" &&
        mode === "story" &&
        !state.flat &&
        Math.abs(p.y - start.y) > Math.abs(p.x - start.x)
          ? "scroll"
          : "look";
    }
    active.set(e.pointerId, p);
    if (gesture === "scroll")
      travel(state.time - (delta.y / innerHeight) * 7.5);
    else if (gesture === "look")
      drag(delta.x, delta.y, e.buttons === 2 || e.shiftKey);
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        active.delete(e.pointerId);
        if (active.size === 1) {
          gesture = "look";
          start = [...active.values()][0];
        }
      };
  canvas.onpointerleave = () => pointer.set(0, 0);
  canvas.oncontextmenu = (e) => e.preventDefault();
  addEventListener(
    "wheel",
    (e) => {
      if ($("panel").open || !ready) return;
      e.preventDefault();
      const d = clamp(
        (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 16 : 1),
        -180,
        180,
      );
      if (!state.flat && mode === "story" && !e.ctrlKey)
        travel(state.time + d * 0.008);
      else {
        if (mode === "story" && !state.flat) change("orbit");
        zoom(Math.exp(d * 0.0016));
      }
    },
    { passive: false },
  );
  for (const m of ids)
    $(m).onclick = () => {
      const spin = m === "orbit" && (mode !== "orbit" || state.flat);
      change(m);
      if (spin) {
        auto = true;
        ui();
      }
    };
  $("scrub").oninput = (e) => {
    if (state.flat) {
      const width = proof.span * aspect;
      proof.target.x =
        14244 - width * 0.5 - (13562 - width) * (+e.target.value / 30);
      limitProof();
    } else travel(+e.target.value);
  };
  $("play").onclick = togglePlay;
  $("rev").onclick = () => play(-1);
  $("raw").onclick = () => toggleProof();
  $("sky").onclick = () => toggleProof(true);
  $("skyEntry").onclick = () => {
    pausedByModal = 0;
    panel.close();
    if (!state.overview) toggleProof(true);
  };
  $("sweep").oninput = () => {
    if (!state.overview) return;
    proof.target.x = Number($("sweep").value);
    limitProof();
  };
  const panel = $("panel");
  function modal(isIndex) {
    pausedByModal = state.dir;
    stop();
    ui();
    $("index").hidden = !isIndex;
    $("guide").hidden = isIndex;
    $("closeups").hidden = true;
    panel.showModal();
  }
  panel.querySelector(".close").onclick = () => panel.close();
  panel.onclick = (e) => {
    if (e.target === panel) {
      const q = panel.getBoundingClientRect();
      if (
        e.clientX < q.left ||
        e.clientX > q.right ||
        e.clientY < q.top ||
        e.clientY > q.bottom
      )
        panel.close();
    }
  };
  panel.onclose = () => {
    if (pausedByModal) {
      state.dir = pausedByModal;
      ui();
    }
  };
  function focusOn([x, y, z, span, yaw, tilt, range = 2.35]) {
    travel(x > 12000 ? 3 : x > 9900 ? 7.2 : x > 7000 ? 14 : x > 4000 ? 19 : 23);
    change("orbit");
    // Keep cabins and the spread net within a narrow phone's horizontal field.
    span *= Math.max(
      1,
      Math.min(span > 250 ? 1.42 : 3.45, (span > 250 ? 0.76 : 1.42) / aspect),
    );
    // A catalogue entry supplies its own framing, independent of the scroll.
    delete nav.chapterLens;
    nav.scrollOrbit = false;
    Object.assign(nav, {
      target: new T.Vector3(x, y, z),
      span,
      yaw: yaw * rad,
      tilt: tilt * rad,
      radius: range * span,
    });
    // A chapter jump can leave Spark displaying the previous valley.
    // Prepare the new ground together instead of sorting every partial
    // arrival. User input always takes priority over this brief handoff.
    if (ready)
      landing = {
        target: nav.target.clone(),
        span,
        yaw: nav.yaw,
        tilt: nav.tilt,
        deadline: performance.now() + 1200,
      };
  }
  $("nearby").onclick = () => {
    modal(false);
    $("guide").hidden = true;
    $("closeups").hidden = false;
  };
  const itemId = params.get("item");
  let entryPeak = null;
  let entryObject = null;
  try {
    $("inkTrees").checked = localStorage.getItem("reviewUncertain") === "on";
  } catch {}
  $("inkTrees").onchange = () => {
    try {
      localStorage.setItem(
        "reviewUncertain",
        $("inkTrees").checked ? "on" : "off",
      );
    } catch {}
  };
  $("folio").onclick = () => {
    location.href =
      "./folio.html" + (itemId ? "#" + encodeURIComponent(itemId) : "");
  };
  Object.entries(stops).forEach(([id, title], i) => {
    const b = document.createElement("button");
    b.innerHTML = "<small>〇" + vols[i] + "</small>" + title;
    b.onclick = () => {
      pausedByModal = 0;
      panel.close();
      focusOn(views[id]);
    };
    $("stops").append(b);
  });
  $("nav").onclick = () => modal(true);
  $("help").onclick = () => modal(false);
  $("home").onclick = () => {
    pausedByModal = 0;
    panel.close();
    travel(0, 0, true);
  };
  chapters.forEach(([title], i) => {
    const button = document.createElement("button");
    button.innerHTML =
      "<span>第" +
      vols[i] +
      "景</span><strong>" +
      title +
      "</strong><small>" +
      fmt(i * 5) +
      "</small>";
    button.onclick = () => {
      pausedByModal = 0;
      panel.close();
      travel(i * 5);
    };
    $("list").append(button);
    if (i) {
      const tick = document.createElement("i");
      tick.style.left = (i / 6) * 100 + "%";
      $("ticks").append(tick);
    }
  });
  function clean() {
    document.body.classList.toggle("clean");
  }
  $("hide").onclick = $("show").onclick = clean;
  $("full").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      clean();
    }
  };
  const joy = new T.Vector2();
  const pad = $("pad");
  function stick(e) {
    const b = pad.getBoundingClientRect();
    joy
      .set(
        (e.clientX - b.x - b.width / 2) / 35,
        (e.clientY - b.y - b.height / 2) / 35,
      )
      .clampLength(0, 1);
    pad.firstChild.style.transform =
      "translate(" + joy.x * 32 + "px," + joy.y * 32 + "px)";
  }
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    stick(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) stick(e);
  };
  pad.onlostpointercapture = () => {
    joy.set(0, 0);
    pad.firstChild.style.transform = "";
  };
  for (const [id, k] of [
    ["up", "e"],
    ["down", "q"],
  ]) {
    $(id).onpointerdown = (e) => {
      $(id).setPointerCapture(e.pointerId);
      keys.add(k);
    };
    $(id).onlostpointercapture = () => keys.delete(k);
  }
  addEventListener("keydown", (e) => {
    if (panel.open || e.ctrlKey || e.altKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === " ") {
      e.preventDefault();
      if (!e.repeat) togglePlay();
      return;
    }
    if ("wasdqez".includes(k) || k === "shift" || k.startsWith("arrow")) {
      if (
        (e.target === $("scrub") || e.target === $("sweep")) &&
        k.startsWith("arrow")
      )
        return;
      e.preventDefault();
      keys.add(k);
      if (k !== "shift" && (mode !== "fly" || state.flat)) change("fly");
    }
    if (e.repeat) return;
    if (/^[1-6]$/.test(k)) travel((+k - 1) * 5);
    if (k === "h") clean();
    if (k === "y") toggleProof(true);
    if (k === "j") $("nibs").checked = !$("nibs").checked;
    if (k === "v") $("mist").checked = !$("mist").checked;
    if (k === "l") $("fineShore").checked = !$("fineShore").checked;
    if (k === "m") {
      flow.checked = !flow.checked;
      flow.onchange();
    }
    if (k === "f") change(mode === "fly" ? "story" : "fly");
    if (k === "o") {
      if (mode !== "orbit" || state.flat) {
        change("orbit");
        auto = true;
        ui();
      } else change("orbit");
    }
    if (k === "r") travel(0, 0, true);
    if (k === "escape") {
      cls("clean", false);
      if (state.flat) toggleProof(state.overview);
      else change("story");
    }
    if (k === "g") {
      spark.visible = !spark.visible;
    }
  });
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => {
    keys.clear();
    pointer.set(0, 0);
  });
  function tickNav(dt) {
    travelInput = false;
    if (state.flat || panel.open) return;
    if (auto && nav) nav.yaw += dt * 0.34;
    if (mode === "orbit" && nav?.objectId) updateStudy(nav);
    if (mode === "fly") {
      const key = (k) => Number(keys.has(k)),
        clearance =
          cam.position.y - atlas.height(cam.position.x, cam.position.z),
        speed =
          dt *
          (keys.has("shift")
            ? 370
            : keys.has("z")
              ? nav.objectKey
                ? clamp(nav.span * 0.058, 0.45, 6)
                : 6
              : clamp(
                  Math.min(
                    nav.span * 0.66,
                    12 + clearance * 1.25,
                    nav.objectKey ? 8 + atlas.closeTo * 1.6 : Infinity,
                  ),
                  nav.objectKey ? 1.4 : 12,
                  114,
                ));
      const dx =
          key("d") - key("a") + key("arrowright") - key("arrowleft") + joy.x,
        dy = key("e") - key("q"),
        dz = key("w") - key("s") + key("arrowup") - key("arrowdown") - joy.y;
      travelInput = !!(dx || dy || dz);
      // Stay on the camera-local order after a drag or wheel gesture.
      // Sustained travel returns to Spark's pipelined, full-scene order.
      if (travelInput) nav.inspectTerrain = false;
      // Pure ascent or descent must not pull the long-lens eye down
      // to the close dolly. Keep the survey lens until horizontal
      // travel or a look/zoom gesture actually enters the valley.
      if (nav.launch && (dx || dz || nav.inspectTerrain || nav.launch < 1)) {
        nav.launch = Math.max(0, nav.launch - dt / 0.85);
      }
      if (nav.launch !== 1 || dy) move(dx * speed, dy * speed, dz * speed);
    }
    if (!active.size) drift.lerp(pointer, 1 - Math.exp(-dt * 3.4));
  }
  // Downloaded buffers can still be one sort behind what Spark is
  // drawing. Check the active accumulator, not the scene graph alone.
  function presented(s) {
    if (landing && !s?.objectId && !state.flat) return false;
    if (!s?.objectId || state.flat) return true;
    if (fine.pending) return false;
    const display = spark.display?.mapping;
    if (!display?.some(({ node }) => node.name === s.objectKey)) return false;
    return fine.sets.every((id) =>
      display.some(({ node }) => node.name === "ink-" + id),
    );
  }
  let last = 0,
    firstDraw;
  let previousEye,
    travelInput = false;
  const velocity = new T.Vector3();
  function tick(now) {
    if (broken) return;
    if (!frameReady()) {
      requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.1, Math.max(0, (now - last) * 0.001));
    last = now;
    tickNav(dt);
    const old = state.time,
      idx = (t) => Math.min(5, Math.floor(t / 5));
    if (
      state.dir &&
      !landing?.survey &&
      !holding &&
      !document.hidden &&
      dt > 0
    ) {
      const next = clamp(old + dt * state.dir, 0, 30);
      const sign = state.dir,
        n = idx(old) + sign;
      if (n >= 0 && n < 6 && preload?.index !== n) {
        const goal = survey(sign > 0 ? n * 5 : n * 5 + 4.999);
        preload = { index: n, plan: atlas.plan(goal, aspect, true, false) };
      }
      if (idx(old) !== idx(next)) {
        const plan = atlas.plan(survey(next), aspect, true, false);
        if ([...plan.keys()].some((k) => !atlas.live.has(k))) {
          const revision = seekVersion;
          holding = true;
          atlas
            .prepare(plan)
            .then(() => {
              if (revision === seekVersion) holding = false;
            })
            .catch(fail);
        }
      }
      if (!holding) state.time = next;
      if (state.time >= 30 || state.time <= 0) stop();
      if (idx(old) !== idx(state.time)) {
        preload = null;
        landing = { survey: true, deadline: now + 1800 };
      }
      if (idx(old) !== idx(state.time) || !state.dir) ui();
      else updateClock();
    }
    const s = snap();
    shotNow = s;
    const plan = atlas.plan(s, aspect, !!nav || s.scrollOrbit, state.flat);
    atlas.sync(plan, s.flight, !s.flight || s.inspectTerrain || s.inspectPeaks);
    if (!state.dir) atlas.trackOrbit(s, aspect);
    // A full next chapter can occupy dozens of fetch slots. Let the
    // visible frame schedule first and leave capacity for new arrivals.
    else if (preload && !atlas.missing && !holding) {
      for (const [key, origin] of preload.plan) {
        if (atlas.queue.size >= 4) break;
        if (atlas.live.has(key) || atlas.queue.has(key)) continue;
        atlas.fetch(key, origin).catch(fail);
      }
    }
    const currentEye = s.flight ? eyeAt(s) : null;
    velocity.set(0, 0, 0);
    if (currentEye && previousEye && dt > 0) {
      velocity.subVectors(currentEye, previousEye).divideScalar(dt);
      if (velocity.length() > 850) velocity.set(0, 0, 0);
      velocity.clampLength(0, 540);
    }
    previousEye = currentEye;
    // Measure real travel, not wheel zoom or an orbit around a selected item.
    const fast =
      travelInput && dt > 0
        ? T.MathUtils.smoothstep(velocity.length(), 170, 300)
        : 0;
    // Ease back to the full brush when braking. A single stationary
    // sample along a cliff should not toggle all the fine layers.
    state.fastTravel =
      s.flight && !s.objectKey
        ? Math.max(fast, (state.fastTravel || 0) - dt * 9)
        : 0;
    atlas.anticipate(s, aspect, velocity);
    state.meeting = atlas.meeting;
    fine.update(
      s,
      (nav || s.scrollOrbit) && !state.flat && $("nibs").checked
        ? Array.from(atlas.keys, (k) => atlas.live.get(k).mesh)
        : [],
      s.objectId,
      false,
      velocity,
    );
    if (landing) {
      const waiting =
        !s.objectId &&
        !state.flat &&
        !travelInput &&
        now < landing.deadline &&
        (landing.survey
          ? !nav
          : nav &&
            nav.target.equals(landing.target) &&
            nav.span === landing.span &&
            nav.yaw === landing.yaw &&
            nav.tilt === landing.tilt);
      if (waiting) {
        const required = [...plan.keys()].filter((k) =>
          /^(near|shore|rock|peak)/.test(k),
        );
        const sorted = new Set(
          spark.display.mapping.map(({ node }) => node.name),
        );
        if (required.some((k) => !sorted.has(k))) {
          if (!spark.sorting && required.every((k) => atlas.live.has(k))) {
            scene.updateMatrixWorld(true);
            spark.update({ scene, camera: setup(s, state) }).catch(fail);
          }
          requestAnimationFrame(tick);
          return;
        }
      }
      landing = null;
    }
    if (
      atlas.missing &&
      [...plan.keys()].some(
        (k) =>
          /^(near|shore)/.test(k) &&
          !atlas.live.has("near" + k.slice(-2)) &&
          !atlas.live.has("shore" + k.slice(-2)) &&
          !atlas.live.has("far" + k.slice(-2)),
      )
    ) {
      last = now;
      requestAnimationFrame(tick);
      return;
    }
    if (state.flat) state.flowTime = 0;
    else if (!nav && !state.cover) state.flowTime = state.time;
    else if (state.moving && !document.hidden && !panel.open && ready)
      state.flowTime = (state.flowTime + dt) % 30;
    if ((nav || s.scrollOrbit) && state.waterSample !== undefined)
      state.flowTime = state.waterSample;
    const camera = setup(s, state);
    draw(
      camera,
      state.overview && !document.body.classList.contains("clean")
        ? $("strip").getBoundingClientRect()
        : null,
    );
    frames++;
    firstDraw ??= now;
    if (!ready && frames >= 4 && (presented(s) || now - firstDraw > 4500)) {
      $("loading").hidden = true;
      ready = true;
    }
    requestAnimationFrame(tick);
  }
  ui();
  if (params.get("view") === "raw") {
    toggleProof();
    proof.span = 580;
    proof.target.x = 14244;
    limitProof();
  }
  if (params.get("view") === "overview") {
    toggleProof(true);
    proof.target.x = Number(params.get("x")) || 5810;
    limitProof();
  }
  if (params.get("view") === "orbit") {
    change("orbit");
    auto = true;
    ui();
  }
  const focus = params.get("focus");
  if (Object.hasOwn(views, focus)) focusOn(views[focus]);
  let items;
  async function enter(params) {
    const itemId = params.get("item");
    entryObject = entryPeak = null;
    if (itemId) {
      if (!items) {
        const res = await fetch("./register/items.json");
        if (!res.ok) throw Error("register " + res.status);
        items = (await res.json()).items;
      }
      const item = items.find((o) => o.id === itemId);
      if (item) {
        const peak = item.type === "M" && item.model;
        const detail = item.model && "TKHBPQV".includes(item.type);
        const flank = params.get("angle");
        const span = peak
          ? Math.max(peak.size[1] * 1.37, peak.size[0] * 0.86)
          : item.ref === "mill.L1"
            ? 42
            : item.field;
        focusOn([
          ...item.world,
          span,
          peak
            ? flank === "back"
              ? 172
              : flank === "side"
                ? 89
                : 0
            : item.ref === "mill.L1"
              ? 25
              : item.model
                ? 12
                : 0,
          peak
            ? flank === "back"
              ? 22
              : 25
            : item.ref === "mill.L1"
              ? 6
              : item.model
                ? 18
                : pitch / rad,
          item.model ? 2.35 : 5,
        ]);
        state.time = (item.chapter - 1) * 5 + 2.5;
        if (peak) {
          nav.mountain = peak.key;
          entryPeak = peak;
        }
        if (detail) {
          entryObject = item.model;
          nav.objectKey = entryObject.key;
          nav.subjectSize = entryObject.size;
          nav.objectId = itemId;
          nav.subjectCenter = nav.target.clone();
          nav.itemStart = entryObject.offset;
          nav.itemEnd = entryObject.offset + entryObject.count;
          if (nav.objectKey.startsWith("bud")) $("inkTrees").checked = true;
          const [w, h, d] = entryObject.size;
          nav.span = Math.max(
            ((w + 0.29 * d) * 1.19) / aspect,
            (h + 0.32 * d) * 1.32,
            3.5,
          );
          const study = params.get("study");
          if (
            (study === "close" || study === "crown") &&
            params.get("view") !== "fly"
          ) {
            const standard = Math.max(
              ((w + 0.29 * d) * 1.19) / 1.455,
              (h + 0.32 * d) * 1.32,
              3.5,
            );
            if (study === "crown" && item.type === "T")
              nav.target.y += standard * 0.2344;
            nav.span =
              standard * 0.26914 * Math.min(1.39, Math.max(1, 0.76 / aspect));
          }
          nav.radius = nav.span * 2.35;
        }
        if (!item.model) {
          // Preserve exact frontal registration for features still in the shared terrain.
          toggleProof();
          proof.span = clamp(
            Math.max(span, (item.box[2] * 0.54) / aspect),
            54,
            580,
          );
          proof.target.set(...item.world);
          limitProof();
        }
        const tag = $("objectLink");
        tag.href =
          (peak ? "./folio.html?mountains&solo#" : "./folio.html#") + item.id;
        tag.textContent = "‹ " + item.name + "　" + item.id;
        tag.hidden = false;
        ui();
      }
    }
    if (params.get("view") === "fly") {
      await terrainReady;
      change("fly");
      if (entryObject && params.get("angle") === "close") {
        // Dedicated entry paths already have a measured line of sight.
        nav.handOff = false;
        const [x, y, z] = entryObject.center,
          [w, h, d] = entryObject.size;
        const kind = itemId[0];
        const size = Math.max(h, d * 0.58, w * 0.38, 3.2);
        // Start outside the near face. Leave space for the controls on a phone.
        // The same object can be flanked by a ridge or an overhang. Start
        // along a tested line of sight, retaining full camera freedom afterwards.
        const [yaw, tilt] = sightlines[itemId]?.[aspect < 0.9 ? 1 : 0] ?? [
          kind === "P" ? -0.55 : kind === "H" ? -0.32 : 0.16,
          kind === "H"
            ? 0.51
            : kind === "T"
              ? 0.3
              : kind === "P"
                ? 0.135
                : 0.235,
        ];
        const width = w * Math.abs(Math.cos(yaw)) + d * Math.abs(Math.sin(yaw));
        const depth = d * Math.abs(Math.cos(yaw)) + w * Math.abs(Math.sin(yaw));
        const fit = Math.max(
          (h + Math.sin(tilt) * depth * 0.76) * 1.23,
          (width / aspect) * 1.09,
        );
        const span =
          kind === "Q"
            ? Math.min(fit, Math.max(81, 118 / aspect))
            : kind === "B"
              ? fit * 0.89
              : fit;
        const distance = Math.max(span * 1.47 + depth * 0.27, 4.2);
        const dx = Math.sin(yaw) * distance,
          dz = Math.cos(yaw) * distance;
        const floor = atlas.height(x + dx, z + dz) + clamp(size * 0.09, 1, 3.6);
        const eyeY = Math.max(y + Math.tan(tilt) * distance, floor);
        const radius = Math.hypot(distance, eyeY - y);
        Object.assign(nav, {
          radius,
          yaw,
          tilt: Math.atan2(eyeY - y, distance),
          span:
            span *
            (1 + 0.36 * Math.max(0, Math.atan2(eyeY - y, distance) - tilt)),
        });
      }
      if (entryPeak && params.get("angle") === "close") {
        const [x, y, z] = entryPeak.crest,
          [w, h, d] = entryPeak.size;
        const back = clamp(d * 0.32, 25, 160);
        const a = x - Math.min(0.095 * w, back * 0.24),
          b = z - back;
        const eyeY = Math.max(
          atlas.height(a, b) + clamp(h * 0.068, 9, 23),
          y - back * 0.55,
        );
        const elevation = clamp(Math.atan2(eyeY - y, back) + 0.21, -0.7, 0.36);
        const yaw = Math.PI + Math.atan2(x - a, back);
        const reach = clamp(h * 0.38, 22, 107);
        const fwd = new T.Vector3(
          -Math.sin(yaw) * Math.cos(elevation),
          -Math.sin(elevation),
          -Math.cos(yaw) * Math.cos(elevation),
        );
        Object.assign(nav, {
          target: new T.Vector3(a, eyeY, b).addScaledVector(fwd, reach),
          yaw,
          tilt: elevation,
          span: reach * 0.81,
          radius: reach,
        });
      }
      if (entryObject) nav.flightStart = eyeAt(nav);
    }
  }
  await enter(params);
  if (!state.flat) {
    await terrainReady;
    state.meeting = atlas.meeting;
  }
  const s = snap();
  async function initialPlan() {
    if (
      (state.cover && s.scrollOrbit && !nav) ||
      (s.mountain && !s.flight && !state.flat)
    )
      return atlas.warmCover(s, aspect);
    const plan = atlas.plan(s, aspect, !!nav || s.scrollOrbit, state.flat);
    await atlas.prepare(plan);
    return plan;
  }
  const [plan] = await Promise.all([initialPlan(), pigmentReady]);
  atlas.sync(plan);
  scene.updateMatrixWorld(true);
  await spark.update({ scene, camera: setup(s, state) });
  if (params.has("review")) {
    // Deterministic, optional timing and layer isolation for image tests.
    window.redrawSplats = invalidate;
    window.sampleWater = (time, layers = 15) => {
      state.waterSample = time == null ? undefined : time;
      state.waterLayers = layers;
    };
    // Exercise the same registry entry code repeatedly in a single WebGL
    // context, including cache reuse and transitions between nearby items.
    window.reviewEntry = (id, direct = false) =>
      enter(
        new URLSearchParams(
          direct
            ? { item: id, view: "fly", angle: "close" }
            : { item: id, study: "close" },
        ),
      );
    window.review = () => ({
      motion: motionStatus(),
      mist: $("mist").checked,
      frames,
      dir: state.dir,
      t: state.time,
      mode,
      subject: shotNow?.objectId ?? null,
      presented: presented(shotNow),
      context: shotNow?.context ?? (shotNow?.objectKey ? 0 : 1),
      cover: state.cover,
      flat: state.flat,
      overview: state.overview,
      auto,
      projection: state.flat ? "orthographic" : "perspective",
      fov: cam.fov,
      eye: (state.flat ? ortho : cam).position.toArray(),
      yaw: shotNow?.yaw,
      target: shotNow?.target.toArray(),
      span: shotNow?.span,
      count: atlas.count + fine.count,
      finePending: !ready || fine.pending || !presented(shotNow),
      detail: fine.count,
      sets: fine.sets,
      failed: [...fine.failed],
      missing: atlas.missing,
      live: atlas.live.size,
      packing: { ...packingStats },
      fastTravel: state.fastTravel,
      rockCount: rocks.count,
      rockPending: rocks.pending,
      rockTiers: rocks.patch?.userData.tiers,
      rockSources: rocks.patch?.userData.cellsOf.map((g) => [
        g.name,
        g.hi - g.lo,
      ]),
      sortCapacity: spark.current.maxSplats,
      orderStats: { ...orderStats },
      orbitOrder: { ...spark.orbitOrder },
      sortRecords: spark.current.numSplats,
      queued: atlas.queue.size,
      draw: r.info.render.calls,
      visible: spark.visible,
      assets: [...atlas.keys],
      requested: [...atlas.requested.keys()],
      display: Array.from(spark.display.mapping, ({ node }) => node.name),
      predicted: [...atlas.predicted.keys()],
      prepared: atlas.prepared,
      rendered: [...atlas.live]
        .filter(([, row]) => !!row.mesh.parent)
        .map(([key]) => key),
      radius: shotNow?.radius,
      requestedRadius: nav?.radius,
      surface: atlas.height(cam.position.x, cam.position.z),
    });
    window.aim = focusOn;
    window.inspect = (t, yaw = 0, tilt = 26, m = "orbit") => {
      travel(t);
      if (m !== "story") {
        change(m);
        nav.yaw = yaw * rad;
        nav.tilt = tilt * rad;
      }
    };
  }
  requestAnimationFrame(tick);
}
init().catch(fail);
