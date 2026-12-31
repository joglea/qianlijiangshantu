import { PackedSplats, SplatMesh } from "@sparkjsdev/spark";
import { gunzipSync } from "fflate";
import { DataUtils } from "three";
import { hasDetail } from "./closeup";
import { prepareRecords } from "./splat-pool";
import understory from "./groves32.json";
import interiors from "./interiors.json";
import { closeFlight, lensExtension } from "./lens.js";
import { addCascades } from "./cascade";
import { prepareStrata } from "./strata";
import villages from "./catalog.json" with { type: "json" };
import peaks from "./peaks.json";
import relief from "./reverse14.json";
import probes from "./peak-probes.json";
import gorges from "./gorges.json";
import studyBounds from "./study-bounds.json";
import terraces from "./terraces.json";
import { inspectionFrustum, inStudyRange } from "./inspection.js";
const summits = Object.values(peaks);
const newSet = /^(budT|pen[THKBPQ])\d/;
const detailed = new Set(villages.filter((v) => v[4]).map((v) => v[0]));
const otherLevel = (key) =>
  key.startsWith("arc")
    ? "peak" + key.slice(3)
    : key.startsWith("shore")
      ? "near" + key.slice(5)
      : key.startsWith("near")
        ? "shore" + key.slice(4)
        : key.startsWith("draft")
          ? key.slice(5)
          : detailed.has(key)
            ? "draft" + key
            : key.startsWith("peak")
              ? "ridge" + key.slice(4)
              : key.startsWith("ridge")
                ? "peak" + key.slice(5)
                : null;
const pad = (i) => String(i).padStart(2, "0");
const tiles = Array.from({ length: 36 }, (_, i) => ({ i, x: 768 + i * 384 }));
async function decompress(key) {
  const res = await fetch("./atlas/" + key);
  if (!res.ok) throw Error(key + " " + res.status);
  let data;
  if (typeof DecompressionStream !== "undefined" && res.body)
    data = new Uint8Array(
      await new Response(
        res.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer(),
    );
  else data = gunzipSync(new Uint8Array(await res.arrayBuffer()));
  return data;
}
export async function loadRecords(key, range = null) {
  const face = key.startsWith("face") ? peaks[key.slice(4)] : null;
  if (face) range = { offset: 0, count: face.front };
  const shoreKey = key.startsWith("shore");
  const back = relief[key] && (!range || range.crest);
  const tile =
    !range && /^(rock|distant)\d\d$/.test(key) ? key.slice(-2) : null;
  const stand = tile && understory[tile];
  const [data, shore, ledge, accents, fit, strata, wood] = await Promise.all([
    decompress(
      (shoreKey ? "near" + key.slice(5) : (face?.key ?? key)) + ".gsp",
    ),
    shoreKey ? decompress(key + ".gsz") : null,
    key === "shore34" ? decompress("ledge34.gsz") : null,
    back ? decompress("../relief/" + key + ".gsz") : null,
    !range && terraces[key] ? decompress("fit-" + key + ".gsz") : null,
    back || key.startsWith("ridge") ? prepareStrata(decompress) : null,
    stand ? decompress("../relief/grove-" + tile + ".gsz") : null,
  ]);
  if (stand && wood.length !== 16 * stand.roots.length * stand.perTree)
    throw Error("Incomplete grove " + tile);
  if (
    accents &&
    (data.byteLength !== peaks[key.slice(4)].count * 16 ||
      accents.byteLength !== relief[key].count * 16)
  )
    throw Error("Relief size " + key);
  // The shared pigment atlas must stay on the main thread. Only copy
  // the tiny, per-peak range into a transferable, independent buffer.
  const ridges = back ? strata.get(key).slice() : null;
  return {
    key,
    range: range
      ? { offset: range.offset, count: range.count, crest: !!range.crest }
      : null,
    data,
    shore,
    wood,
    ledge,
    fit,
    accents,
    ridges,
  };
}
export async function read(key, x, range = null, indexed = false) {
  const load = async () => ({ ...(await loadRecords(key, range)), indexed });
  const records = await load();
  const ridgeCount = (records.ridges?.length || 0) / 16;
  const offset = records.range?.offset ?? 0;
  const packed = await prepareRecords(records, load);
  const cascadeRanges = !range && addCascades(key, x, packed);
  const { n, baseEnd, bytes } = packed;
  const src = new PackedSplats({
    packedArray: new Uint32Array(packed.bytes.buffer),
    numSplats: packed.total,
    maxSplats: packed.bytes.byteLength / 16,
  });
  const mesh = new SplatMesh({
    packedSplats: src,
    enableLod: false,
    raycastable: false,
    editable: false,
  });
  await mesh.initialized;
  mesh.name = key;
  mesh.userData.buckets = packed.buckets;
  if (!range && interiors[key]) {
    mesh.userData.core = interiors[key];
    mesh.userData.shell = peaks[key.slice(4)];
  }
  if (packed.trees) mesh.userData.copse = [baseEnd, baseEnd + packed.trees];
  if (packed.fill) mesh.userData.shoulder = [n, n + packed.fill];
  if (packed.frame) mesh.userData.timberFrame = packed.frame;
  if (packed.footings) mesh.userData.footings = [n, n + packed.footings];
  if (cascadeRanges) mesh.userData.cascades = cascadeRanges;
  if (Array.isArray(x)) mesh.position.fromArray(x);
  else mesh.position.set(x, 100, 0);
  mesh.userData.size = packed.total;
  if (key.startsWith("arc")) {
    const peak = peaks[key.slice(3)],
      back = relief[peak.key];
    const grove = n - back.trees * back.perTree;
    if (grove <= peak.front) throw Error("Incomplete orbit model " + key);
    // The compact shell is followed directly by the reverse grove.
    // Preserve the existing leaf actor and per-tree wind motion.
    Object.assign(mesh.userData, {
      frontCount: peak.front,
      rockBed: grove,
      ridgeEnd: grove,
      grove,
      treeCount: back.trees,
    });
  }
  if (/^(peak|arc|ridge)\d+$/.test(key) && (!range || range.crest)) {
    // brushwork.py places the ridge stroke directly before the shrubs.
    // The survey ridge uses every fourth stroke and eight shrub bands.
    const { craft } = peaks[key.slice(-4)];
    const coarse = key.startsWith("ridge");
    const end =
      (mesh.userData.grove ?? n) - (coarse ? craft.clumps * 8 : craft.plants);
    const start = end - (coarse ? Math.ceil(craft.rim / 4) : craft.rim);
    if (start < 0 || end > n) throw Error("Bad ridge ink span " + key);
    mesh.userData.rim = [start, end];
  }
  if (key.startsWith("peak"))
    mesh.userData.frontCount = Math.max(
      0,
      Math.min(n, peaks[key.slice(4)].front - offset),
    );
  if (baseEnd > n) mesh.userData.rockStart = n;
  if (ridgeCount) {
    mesh.userData.rockBed = baseEnd;
    mesh.userData.ridgeEnd = baseEnd + ridgeCount;
    mesh.userData.grove = baseEnd + ridgeCount + relief[key].rock;
    mesh.userData.treeCount = relief[key].trees;
  }
  if (/^(peak|shore|near|rock)\d+$/.test(key))
    mesh.userData.cells = bytes.subarray(0, n * 16);
  if (hasDetail(key)) mesh.userData.strokes = bytes;
  mesh.userData.motionOffset = offset;
  if (range?.crest) {
    const samples = [];
    const half = new Uint16Array(bytes.buffer);
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 15000))) {
      for (let j = 0; j < 3; j++)
        samples.push(x[j] + DataUtils.fromHalfFloat(half[i * 8 + 2 + j]));
    }
    mesh.userData.samples = samples;
  }
  return mesh;
}
export class Atlas {
  constructor(scene, problem) {
    this.scene = scene;
    this.problem = problem;
    this.live = new Map();
    this.queue = new Map();
    this.keys = new Set();
    this.predicted = new Map();
    this.prepared = 0;
    this.lastForecast = -Infinity;
    this.ground = null;
  }
  fetch(k, x, speculative = false) {
    if (this.live.has(k)) {
      this.live.get(k).used = performance.now();
      return Promise.resolve();
    }
    if (this.queue.has(k)) return this.queue.get(k);
    const promise = read(k, x, null, this.indexed)
      .then((m) => {
        this.live.set(k, { mesh: m, used: performance.now() });
        this.queue.delete(k);
      })
      .catch((e) => {
        this.queue.delete(k);
        if (!speculative) this.problem(e);
        throw e;
      });
    this.queue.set(k, promise);
    return promise;
  }
  // Least majorant of the sampled ground with a bounded slope on each
  // grid axis. Each pass propagates the high side of a cliff outwards.
  // The two opposite sweeps on each axis make this independent of yaw.
  orbitHeight(x, z) {
    if (!this.ground) return 0;
    if (this.orbitSource !== this.ground) {
      const g = this.ground.slice(),
        w = 3456,
        fall = 112;
      for (let j = 0; j < g.length; j += w) {
        for (let i = j + 1; i < j + w; i++)
          g[i] = Math.max(g[i], g[i - 1] - fall);
        for (let i = j + w - 2; i >= j; i--)
          g[i] = Math.max(g[i], g[i + 1] - fall);
      }
      for (let i = w; i < g.length; i++) g[i] = Math.max(g[i], g[i - w] - fall);
      for (let i = g.length - w - 1; i >= 0; i--)
        g[i] = Math.max(g[i], g[i + w] - fall);
      this.orbitField = g;
      this.orbitSource = this.ground;
    }
    return this.height(x, z, this.orbitField);
  }
  height(x, z, field = this.ground) {
    if (!this.ground) return 0;
    const u = Math.min(3454.99, Math.max(0, (x - 576) * 0.25)),
      v = Math.min(354.99, Math.max(0, (z + 800) * 0.25));
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = j * 3456 + i;
    return (
      ((field[k] * (1 - a) + field[k + 1] * a) * (1 - b) +
        (field[k + 3456] * (1 - a) + field[k + 3457] * a) * b) /
      32
    );
  }
  async loadGround() {
    this.meeting = await decompress("meeting.gsz");
    if (this.meeting.length !== 3456 * 3840) throw Error("Seam weights");
    const r = await fetch("./atlas/ground.gsz");
    if (!r.ok) throw Error("terrain " + r.status);
    this.ground = new Uint16Array(
      gunzipSync(new Uint8Array(await r.arrayBuffer())).buffer,
    );
    if (this.ground.length !== 3456 * 356)
      throw Error("Incomplete height data");
  }
  plan(s, aspect, free, flat) {
    // Inspection has a single mountain representation. A narrower lens,
    // a change in azimuth, or a neighbour consuming the streaming budget
    // must never replace a visible peak with its survey proxy.
    const inspect =
      free &&
      !flat &&
      !s.canonical &&
      (!s.flight || s.inspectTerrain || s.inspectPeaks);
    this.indexed =
      free &&
      !flat &&
      !s.objectKey &&
      (inspect || s.inspectTerrain || closeFlight(s, globalThis.innerWidth));
    const half = Math.min(1180, s.span * aspect * 0.51),
      closeOrbit =
        free &&
        !s.flight &&
        !flat &&
        !s.objectKey &&
        s.span < 60 &&
        !!s.mountain,
      // A shallow turn must not swap a bank or its trees for coarser
      // records. Keep a symmetric fringe around the front survey. Only
      // the residency bounds have a margin; camera and sort stay exact.
      fringe = s.scrollOrbit && s.span >= 340 ? 0.08 : 0,
      side = closeOrbit ? 1 : Math.max(fringe, Math.abs(Math.sin(s.yaw)));
    const x = s.target.x;
    const eyeX = x + Math.sin(s.yaw) * Math.cos(s.tilt) * s.radius;
    // A wide orbit pivots on the painting. The eye may be a thousand
    // units off to one side, well outside the visible bank.
    const panorama =
      free &&
      !s.flight &&
      !flat &&
      !s.canonical &&
      !s.objectKey &&
      s.span >= 100;
    const under = panorama
      ? x + Math.max(-210, Math.min(210, eyeX - x))
      : free && !closeOrbit
        ? eyeX
        : x;
    // Keep the terrain surrounding the pivot at fixed resolutions too.
    // The 384-unit banks and their underlying rock can show through a
    // cut. Tying them to the moving dolly changes the visible pigment.
    const anchorX = s.flight ? eyeX : x;
    const margin = Math.min(106, fringe * s.radius);
    const focus = Math.min(under, x - margin),
      farEnd = Math.max(under, x + margin);
    const request = new Map();
    const order = tiles
      .slice()
      .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
    for (const t of order) {
      const d = Math.abs(t.x - x);
      const physical = Math.abs(under - t.x);
      const bankDistance = Math.abs(t.x - anchorX);
      const near = inspect
        ? bankDistance < 712
        : d < half + 242 || (free && physical < 335);
      const fine =
        free &&
        !flat &&
        !s.canonical &&
        s.fineShore &&
        (inspect
          ? bankDistance < 348
          : s.span < 345 &&
            Math.min(d, physical) <
              (this.keys.has("shore" + pad(t.i)) ? 348 : 289));
      if (near) request.set((fine ? "shore" : "near") + pad(t.i), t.x);
    }
    const eyeZ = s.target.z + Math.cos(s.yaw) * Math.cos(s.tilt) * s.radius;
    const eyeY = s.target.y + Math.sin(s.tilt) * s.radius;
    const extension = lensExtension(s);
    const inspection = inspect
      ? inspectionFrustum(s, aspect, eyeX, eyeY, eyeZ, extension, anchorX)
      : null;
    const visiblePeaks = [];
    const approach = free && !flat && !s.canonical && !s.objectKey;
    // Ahead-of-camera GPU work must not change the visible set's ranking.
    const retained = (k) =>
      this.keys.has(k) &&
      (!s.flight || !this.requested || this.requested.has(k));
    // During orbit the pivot and sight line, not the dolly distance, define
    // the inspection subject. Flight follows the moving eye instead.
    const anchored = free && !flat && !s.canonical && (!s.flight || s.anchored);
    const axis = anchored ? (s.axisTilt ?? s.tilt) : s.tilt;
    const dirX = -Math.sin(s.yaw) * Math.cos(axis),
      dirY = -Math.sin(axis),
      dirZ = -Math.cos(s.yaw) * Math.cos(axis);
    const gap = (v, p, width) => Math.max(0, Math.abs(v - p) - width * 0.5);
    // A rear-facing desktop strafe can cross the survey boundary
    // before the first two frames retire. Reserve a quarter-second of
    // lateral travel in the ridge list while the camera is still idle.
    // The oblique frustum already has a larger margin. Keep the same
    // full-resolution budget and the mobile residency limits.
    const rearFlight =
      free &&
      s.flight &&
      !s.objectKey &&
      innerWidth >= 700 &&
      Math.cos(s.yaw) < 0;
    const horizon = free
      ? Math.max(450 + side * 790, rearFlight ? 550 : 0)
      : 57;
    for (const peak of summits) {
      const [px, py, pz] = peak.center,
        [w, h, d] = peak.size;
      const across = Math.max(focus - px, px - farEnd, 0) - w * 0.5;
      if (inspect) {
        if (
          (!s.flight && peak.key === s.mountain) ||
          inspection.intersects(peak)
        )
          request.set(peak.key, peak.origin);
        continue;
      }
      if (across > half + horizon) continue;
      const nearEye = Math.hypot(
        gap(eyeX, px, w),
        gap(eyeY, py, h),
        gap(eyeZ, pz, d),
      );
      const nearTarget = Math.hypot(
        gap(x, px, w),
        gap(s.target.y, py, h),
        gap(s.target.z, pz, d),
      );
      const preferred =
        peak.key === s.mountain &&
        (!s.flight || Math.min(nearEye, nearTarget) < 118);
      const projectedRow =
        0.405 * (s.target.z - pz) - 0.9143 * (s.target.y - py);
      const dist = free
        ? anchored
          ? nearTarget
          : Math.min(nearEye, nearTarget + 0.06 * s.span)
        : Math.hypot(
            gap(x, px, w),
            Math.max(0, Math.abs(projectedRow) - 0.55 * h - 0.24 * d),
          );
      let priority = dist;
      if (approach && dist < 175) {
        // Rank actual sampled surfaces, not their often overlapping bounding
        // volumes. Prefer the closest wall along the camera's forward ray.
        const cloud = probes[peak.key];
        let best = Infinity;
        for (let i = 0; i < cloud.length; i += 3) {
          const dx = cloud[i] - (anchored ? x : eyeX),
            dy = cloud[i + 1] - (anchored ? s.target.y : eyeY),
            dz = cloud[i + 2] - (anchored ? s.target.z : eyeZ);
          const depth = dx * dirX + dy * dirY + dz * dirZ;
          if (!anchored && depth < -9) continue;
          const axial = anchored ? (depth < 0 ? 0.84 : 0.46) : 0.91;
          const score = dx * dx + dy * dy + dz * dz - axial * depth * depth;
          if (score < best) best = score;
        }
        priority = Math.sqrt(best);
        const [cx, cy, cz] = peak.crest;
        const focusGap = Math.hypot(cx - x, cy - s.target.y, cz - s.target.z);
        if (focusGap < 2) priority = -100 + focusGap;
        else if (!anchored && retained(peak.key)) priority -= 9;
      }
      visiblePeaks.push({ peak, dist, preferred, priority });
    }
    visiblePeaks.sort(
      (a, b) =>
        Number(b.preferred) - Number(a.preferred) ||
        a.priority - b.priority ||
        a.dist - b.dist,
    );
    // Reserve one full-detail model even on a phone. The former mobile
    // limit was smaller than the main summit, so it could never be selected.
    let room =
      innerWidth < 700
        ? approach
          ? 1240000
          : 740000
        : approach
          ? 1760000
          : 1280000;
    // On a phone the wider field can put a near flank just past the
    // normal 133-unit gate. Admit it during the first stationary sort,
    // before any speculative distant peak, within the same model budget.
    const narrowFlight = innerWidth < 700 && s.flight && !s.objectKey;
    for (const { peak, dist, preferred } of visiblePeaks) {
      // At the exact orthographic registration angle the continuous terrain
      // already supplies the distant ink. Draw only the front ranges of
      // the closest models, never the inferred back through a crest.
      if (flat || s.canonical) {
        if (dist < half && room > 0) {
          request.set(peak.key.replace("peak", "face"), peak.origin);
          room -= peak.count;
        }
        continue;
      }
      const full =
        preferred ||
        (!(panorama && s.span >= 340) &&
          dist <
            (free
              ? anchored
                ? 156
                : approach && (narrowFlight || retained(peak.key))
                  ? 165
                  : 133
              : Math.min(260, half + 0.3 * s.span)) &&
          peak.count < room);
      if (full) room -= peak.count;
      request.set(full ? peak.key : otherLevel(peak.key), peak.origin);
    }
    this.closeTo = Infinity;
    const small = [];
    for (const [key, center, w, count, low] of villages) {
      // Added small objects retain their source pigment in the original terrain.
      // The frontal orthographic survey uses that layer once, without double ink.
      const extra = newSet.test(key);
      if ((flat || s.canonical) && (extra || /^(detail|mill|sail)/.test(key)))
        continue;
      const dx = Math.max(focus - center[0], center[0] - farEnd, 0);
      const chosen = s.objectKey === key && dx < w + 180;
      if (extra && key.startsWith("bud") && !s.showEstimates) continue;
      if (!chosen && dx >= half + w + 40 + (free ? 140 : 0)) continue;
      if (!low) {
        request.set(key, center);
        continue;
      }
      const [a, b, c] = center;
      // Treat distance to camera and point of interest separately. Small
      // clusters directly under the camera should never give way to a large
      // but distant horizontal bounding radius.
      const extent = studyBounds[key] || [2 * w, 2 * w, 2 * w];
      const [sx, sy, sz] = extent;
      const toBox = (i, j, k) =>
        Math.hypot(gap(i, a, sx), gap(j, b, sy), gap(k, c, sz));
      const proximity = toBox(eyeX, eyeY, eyeZ);
      const targetGap = toBox(x, s.target.y, s.target.z);
      const dist = anchored
        ? targetGap
        : Math.min(proximity, targetGap + s.span * 0.062);
      if (free && proximity < 48)
        this.closeTo = Math.min(this.closeTo, proximity);
      small.push({ dist, chosen, key, center, count });
    }
    let fineBudget =
      innerWidth < 700 ? (free ? 525000 : 365000) : free ? 960000 : 760000;
    small.sort(
      (a, b) => Number(b.chosen) - Number(a.chosen) || a.dist - b.dist,
    );
    for (const { key, center, dist, chosen, count } of small) {
      const previous = this.keys.has(key);
      const full =
        chosen ||
        (free && dist < 18 && fineBudget > 0) ||
        (dist < (anchored ? 151 : previous ? 177 : 139) && count <= fineBudget);
      if (full) fineBudget -= count;
      request.set(full ? key : "draft" + key, center);
    }
    if (free && !flat) {
      const closeTiles = tiles.filter((t) =>
        inspect
          ? Math.abs(anchorX - t.x) < 490
          : Math.abs(under - t.x) < 368 ||
            Math.abs(x - t.x) <
              Math.max(margin ? 368 + margin : 0, Math.min(half + 170, 443)),
      );
      for (const t of closeTiles) request.set("rock" + pad(t.i), t.x);
    }
    for (const t of order) {
      const d = Math.abs(t.x - x),
        id = pad(t.i);
      const dist = Math.max(focus - t.x, t.x - farEnd, 0);
      if (
        !flat &&
        (free ? dist < half + 443 + side * 594 : request.has("near" + id))
      ) {
        request.set("flank" + id, t.x);
        // Shared joins and cloud banks belong to free spatial views.
        // Exclude fixed object studies and the orthographic registration.
        if (free && !s.canonical && (!s.objectKey || s.context > 0)) {
          if (gorges["join" + id]) request.set("join" + id, t.x);
          if (gorges["mist" + id] && s.mist !== false)
            request.set("mist" + id, t.x);
        }
        // The head-on front already covers the hidden slope. Culling it
        // avoids superimposing the coarse ridge on the pigment at the crest.
        if (!s.canonical && !request.has("rock" + id))
          request.set("distant" + id, t.x);
      }
      if (
        !request.has("near" + id) &&
        !request.has("shore" + id) &&
        // A one-eighth tile lead covers the first step without loading
        // a trailing bank that would immediately force a full remap.
        dist <
          half + 490 + (free ? Math.max(side * 1080, rearFlight ? 48 : 0) : 0)
      )
        request.set("far" + id, t.x);
    }
    // The overview and the upper part of a flight share the registered
    // far-field Gaussians. Keep one representation of each section.
    if (s.overview || (s.flight && eyeY > 345)) {
      for (const t of order) {
        const id = pad(t.i);
        if (!request.has("near" + id) && !request.has("shore" + id))
          request.set("far" + id, t.x);
      }
    }
    return request;
  }
  // The reserve holds source records only. A model never gets a second
  // draw just because a later view could use it. Rank by the same
  // projected survey bounds as the real view, in both directions.
  reserveOrbit(s, aspect) {
    const records = new Map();
    // A chapter jump can be followed by a half turn before the first
    // background queue drains. Prepare adjacent slopes before far banks.
    if (s.mountain) {
      for (const hill of summits) {
        if (Math.abs(hill.center[0] - s.target.x) < 360 + 0.5 * hill.size[0])
          records.set(hill.key, hill.origin);
      }
    }
    const scale = s.radius / s.span;
    const saved = this.closeTo;
    const add = (yaw, span, filter) => {
      const probe = this.plan(
        { ...s, yaw, span, radius: span * scale },
        aspect,
        true,
        false,
      );
      for (const [k, x] of probe) if (filter.test(k)) records.set(k, x);
    };
    for (let i = 0; i < 8; i++)
      add((i * Math.PI) / 4, 72, /^(peak|shore|rock)/);
    // Include the small silhouettes against the silk. When zooming out,
    // a missing tree line can look like a change of focus on the ridge.
    const wide = Math.max(220, s.span * 1.12);
    for (const yaw of [0, -0.63, 0.63, Math.PI])
      add(yaw, wide, /^(draft|ridge|rock)/);
    // Include the scenery that would otherwise arrive late when the
    // user pulls back from a narrow inspection or turns across a valley.
    // This is a CPU reserve. Do not composite out-of-view scenery.
    if (s.mountain || s.scrollOrbit) {
      const widest = Math.max(wide, 1930 / scale);
      for (const yaw of [0, Math.PI / 2, -Math.PI / 2])
        add(yaw, widest, /^(?!peak)/);
    }
    // The full camera sweep shares one CPU cache. Upload only the
    // peaks intersecting this frame. A neighbouring ridge becoming
    // visible is no reason to demote any already visible surface.
    for (const peak of summits)
      if (inStudyRange(peak, s.target.x)) records.set(peak.key, peak.origin);
    // Looking along the scroll exposes banks beyond the portrait frame.
    // Keep those lateral views resident while the user is at this pivot.
    if (s.span >= 340) {
      for (const yaw of [-Math.PI / 2, Math.PI / 2])
        add(yaw, s.span, /^(arc|ridge|rock|far|join|flank|mist|distant)/);
    }
    // Between the front and the axial view a foreground spur can
    // enter and leave a narrow frame without appearing at either end.
    // Reserve both the grazing and the cropped survey in CPU memory.
    if (s.scrollOrbit) {
      for (let i = 0; i < 12; i++) {
        const yaw = (i * Math.PI) / 6;
        add(yaw, Math.max(582, s.span), /^(arc|ridge|near|rock)/);
        add(yaw, 260, /^(arc|ridge|shore|rock|near|far)/);
        add(yaw, 380, /^(arc|ridge|near|far)/);
        add(yaw, 95, /^(arc|ridge|far)/);
      }
    }
    this.closeTo = saved;
    this.reserve = { records, center: s.target.clone(), aspect };
    return records;
  }
  trackOrbit(s, aspect) {
    if (s.flight && s.inspectPeaks && !s.objectKey) {
      // A fly-camera drag pivots around the eye, not the target point.
      const eyeX = s.target.x + s.radius * Math.cos(s.tilt) * Math.sin(s.yaw);
      if (!this.reserve?.eye || Math.abs(this.reserve.eye - eyeX) > 140) {
        const records = new Map();
        for (const peak of summits)
          if (inStudyRange(peak, eyeX)) records.set(peak.key, peak.origin);
        this.reserve = { records, eye: eyeX };
      }
    } else if (s.flight || s.canonical || s.objectKey || s.mist === undefined) {
      if (!this.warm) this.reserve = null;
      return;
    } else if (
      !this.reserve?.center ||
      this.reserve.center.distanceTo(s.target) > 144 ||
      Math.abs(aspect - this.reserve.aspect) > 0.3
    )
      this.reserveOrbit(s, aspect);
    const slots = s.mountain && !s.flight ? 7 : 3;
    if (this.queue.size >= slots) return;
    const { records } = this.reserve;
    for (const [k, x] of records) {
      if (this.live.has(k) || this.queue.has(k)) continue;
      this.fetch(k, x, true).catch(() => records.delete(k));
      if (this.queue.size >= slots) break;
    }
  }
  async warmCover(s, aspect) {
    const first = this.plan(s, aspect, true, false);
    const plan = new Map(first);
    for (const yaw of [-0.52, 0.52]) {
      for (const [k, x] of this.plan({ ...s, yaw }, aspect, true, false))
        plan.set(k, x);
    }
    for (const [k, x] of this.reserveOrbit(s, aspect)) plan.set(k, x);
    this.warm = new Set(plan.keys());
    await this.prepare(plan);
    return first;
  }
  async prepare(plan) {
    await Promise.all([...plan].map(([k, x]) => this.fetch(k, x)));
  }
  // Look ahead in world units along the direction of travel (including
  // strafing and reverse). Never advance the camera or change the current
  // scene's level of detail merely to warm the cache.
  anticipate(s, aspect, velocity) {
    const now = performance.now();
    if (!s.flight || s.canonical || (s.objectKey && velocity.lengthSq() < 49)) {
      this.predicted.clear();
      this.onDeck = [];
      this.lastForecast = -Infinity;
      this.lastMoving = -Infinity;
      return;
    }
    const speed = velocity.length();
    const moving = speed > 7;
    // A clamped time step or a very steep climb can give one zero
    // velocity sample. Do not evict an in-flight sort on that frame.
    if (moving) this.lastMoving = now;
    else if (this.predictMoving && now - this.lastMoving < 170) return;
    if (
      now - this.lastForecast > (moving ? 64 : 110) ||
      moving !== this.predictMoving ||
      (moving && this.lastVelocity?.dot(velocity) < 0)
    ) {
      this.lastForecast = now;
      this.predictMoving = moving;
      this.lastVelocity = velocity.clone();
      const small = innerWidth < 700;
      const budget = small ? 1650000 : 3320000;
      // A missing stretch of bank blocks presentation, even when every
      // summit is ready. Reserve two small requests outside the heavy
      // mesh queue. Keep the existing far/near/shore exclusion in sync().
      const eyeX = s.target.x + Math.cos(s.tilt) * s.radius * Math.sin(s.yaw);
      const reach = Math.max(335, Math.min(1180, 0.51 * s.span * aspect) + 242);
      const lo = Math.min(eyeX, s.target.x) + Math.min(0, velocity.x * 1.65);
      const hi = Math.max(eyeX, s.target.x) + Math.max(0, velocity.x * 1.65);
      const margin = reach + (moving ? 96 : small ? 320 : 480);
      let slots = 2;
      for (const k of this.queue.keys()) if (k.startsWith("far")) slots--;
      if (slots > 0) {
        const distance = (t) =>
          Math.min(Math.abs(t.x - eyeX), Math.abs(t.x - s.target.x));
        for (const t of tiles
          .filter((t) => t.x >= lo - margin && t.x <= hi + margin)
          .sort((a, b) => distance(a) - distance(b))) {
          const id = pad(t.i),
            key = "far" + id;
          if (
            this.live.has(key) ||
            this.queue.has(key) ||
            this.live.has("near" + id) ||
            this.live.has("shore" + id)
          )
            continue;
          this.fetch(key, t.x, true).catch(() => {});
          if (--slots === 0) break;
        }
      }
      const old = this.closeTo;
      const goals = new Map();
      const queueForDisplay = new Map();
      const add = (k, x, score, count) => {
        if (this.requested.has(k)) return;
        if (!goals.has(k) || goals.get(k).score > score)
          goals.set(k, { x, score, count });
      };
      const steps = moving ? [0.16, 0.39, 0.68, 0.93, 1.24, 1.6, 1.94] : [0];
      this.warmNear = new Set();
      this.visibleRidges = new Set();
      // In a narrow viewport the eye can be several hundred units away
      // from a ridge that still fills a third of the screen. Rank sampled
      // surface coverage at the actual pose before predicting later poses.
      if (small && !s.objectKey && !s.anchored) {
        const sy = Math.sin(s.yaw),
          cy = Math.cos(s.yaw);
        const st = Math.sin(s.tilt),
          ct = Math.cos(s.tilt);
        const y = s.target.y + s.radius * st,
          z = s.target.z + s.radius * ct * cy;
        const tan = (0.5 * s.span) / s.radius;
        for (const hill of summits) {
          const k = hill.key;
          if (!this.requested.has(otherLevel(k))) continue;
          const points = probes[k],
            limit = 1.9 * Math.max(...hill.size);
          let coverage = 0;
          for (let i = 0; i < points.length; i += 3) {
            const dx = points[i] - eyeX,
              dy = points[i + 1] - y,
              dz = points[i + 2] - z;
            const along = sy * dx + cy * dz,
              depth = -(ct * along + st * dy);
            const half = depth * tan;
            if (depth <= 0 || half > limit) continue;
            const u = Math.abs(cy * dx - sy * dz) / (half * aspect);
            const v = Math.abs(ct * dy - st * along) / half;
            if (u < 1.14 && v < 1.14) coverage += 1.2 - 0.4 * Math.max(u, v);
          }
          if (coverage < 5) continue;
          const priority = -400 - coverage / points.length;
          this.warmNear.add(k);
          this.visibleRidges.add(k);
          queueForDisplay.set(k, priority);
          add(k, hill.origin, priority, hill.count);
        }
      }
      for (const t of steps) {
        const target = s.target.clone().addScaledVector(velocity, t);
        const d = Math.cos(s.tilt) * s.radius;
        const eyeX = target.x + d * Math.sin(s.yaw),
          eyeZ = target.z + d * Math.cos(s.yaw);
        const eyeRise = s.radius * Math.sin(s.tilt);
        target.y = Math.max(target.y, this.height(eyeX, eyeZ) + 3.6 - eyeRise);
        const eyeY = target.y + eyeRise;
        // Include ridges just beyond the priority threshold. A competing
        // hill can vacate the visible budget before the next sample.
        for (const hill of summits) {
          const [x, y, z] = hill.center,
            [w, h, l] = hill.size;
          const gap = (a, b, c) =>
            Math.hypot(
              Math.max(0, Math.abs(a - x) - 0.5 * w),
              Math.max(0, Math.abs(b - y) - 0.5 * h),
              Math.max(0, Math.abs(c - z) - 0.5 * l),
            );
          const dist = Math.min(
            gap(eyeX, eyeY, eyeZ),
            gap(target.x, target.y, target.z),
          );
          // Let the nearest ridges finish their first sort before takeoff.
          // The memory and visible-splat budgets below still apply.
          // Include a further quarter second of desktop travel so a sorted
          // ridge can be presented as the viewer reaches the falls.
          const warmRadius = small ? 247 : Math.cos(s.yaw) < 0 ? 618 : 545;
          if (!s.objectKey && !moving && dist < warmRadius)
            this.warmNear.add(hill.key);
          if (!s.objectKey && dist < (moving ? 190 : warmRadius)) {
            const time = t * 430 + dist + Math.max(0, dist - 145);
            queueForDisplay.set(
              hill.key,
              Math.min(time, queueForDisplay.get(hill.key) ?? Infinity),
            );
          }
          // Prime up to roughly two seconds of desktop sprint distance
          // before the camera starts moving. The total budget is fixed.
          if (dist < (moving ? 158 : small ? 325 : 740))
            add(hill.key, hill.origin, t * 160 + dist + 52, hill.count);
        }
        if (!moving) continue;
        const future = this.plan(
          { ...s, objectKey: undefined, anchored: false, target },
          aspect,
          true,
          false,
        );
        for (const [key, x] of future) {
          // A confirmed future full-detail request must outrank nearby
          // bounding boxes, including peaks behind a strafing camera.
          if (key.startsWith("peak") && t <= 1.24)
            queueForDisplay.set(
              key,
              Math.min((t - 1.25) * 270, queueForDisplay.get(key) ?? Infinity),
            );
          if (key.startsWith("peak"))
            add(key, x, t * 160, peaks[key.slice(4)].count);
          else if (/^(shore|near|rock)\d+$/.test(key))
            add(key, x, t * 160 + 182, 270000);
          else if (/^(pen|bud|detail)/.test(key))
            add(key, x, t * 160 + 335, 125000);
        }
      }
      this.closeTo = old;
      // Negative times are actual full-detail requests on the forecast
      // path. A nearby bounding box alone cannot spend retention space.
      this.upcoming = new Set(
        [...queueForDisplay]
          .filter(([, score]) => score < 0)
          .map(([key]) => key),
      );
      this.onDeck = [...queueForDisplay]
        .sort((a, b) => a[1] - b[1])
        .map(([key]) => key);
      this.predicted.clear();
      // A large ridge can take longer to fetch and pack than the
      // remaining approach time once a sprint begins. Stage one such
      // model in CPU memory while idle. It is not attached to the scene
      // here and cannot evict any required model from the GPU budget.
      if (!small && !moving && !s.objectKey) {
        const large = [...goals]
          .filter(
            ([key, row]) =>
              key.startsWith("peak") &&
              row.count >= budget * 0.2 &&
              row.score < 680,
          )
          .sort(
            (a, b) => b[1].count - a[1].count || a[1].score - b[1].score,
          )[0];
        if (large) this.predicted.set(large[0], large[1].x);
      }
      let count = 0;
      for (const [key, row] of [...goals].sort(
        (a, b) => a[1].score - b[1].score,
      )) {
        if (this.predicted.has(key)) continue;
        if (
          count + row.count > budget ||
          this.predicted.size >= (small ? 6 : moving ? 13 : 16)
        )
          continue;
        count += row.count;
        this.predicted.set(key, row.x);
      }
    }
    // Two ridges already intersecting a phone viewport may be stuck
    // behind shoreline requests even though they are first in onDeck.
    // Start those requests with the banks, preserving both the prediction
    // and presentation budgets. This does not change the desktop route.
    let started = 0;
    const priority =
      innerWidth < 700
        ? this.onDeck.filter((k) => this.visibleRidges.has(k)).slice(0, 2)
        : [];
    for (const [k, x] of this.predicted) {
      if (this.live.has(k)) {
        this.live.get(k).used = now;
        continue;
      }
      // Reserve speculative slots for mountains even while shoreline
      // tiles and small-object requests occupy the normal queue.
      const limit =
        innerWidth < 700
          ? priority.includes(k)
            ? 11
            : 5
          : k.startsWith("peak")
            ? moving
              ? 16
              : 12
            : 10;
      if (this.queue.has(k) || this.queue.size >= limit || started >= 5)
        continue;
      started++;
      this.prepared++;
      // Failed speculative requests are retried normally on demand.
      this.fetch(k, x, true).catch(() => this.predicted.delete(k));
    }
  }
  sync(plan, flying = false, inspect = false) {
    this.requested = plan;
    const active = new Set(plan.keys());
    if (this.warm && ![...active].some((k) => k.startsWith("face"))) {
      for (const k of this.warm) {
        const row = this.live.get(k);
        if (row) row.used = performance.now() + 9000;
      }
      this.warm = null;
    }
    // Prioritise heavy upgrades while the previous representation is still
    // drawn. A just-requested key is not yet an active GPU model.
    // A far tile covers the background but cannot resolve the near
    // bank. Submit the bank and its rock bed together with the summits,
    // ahead of lateral ridges and speculative work during a handoff.
    const rank = (key) =>
      /^(peak|arc)/.test(key)
        ? 3
        : /^(near|shore)/.test(key)
          ? 2
          : key.startsWith("rock")
            ? 1
            : 0;
    const upgrades = Array.from(plan).sort(([a], [b]) => rank(b) - rank(a));
    for (const [k, x] of upgrades) {
      if (!this.live.has(k)) {
        active.delete(k);
        if (/^(arc|peak|ridge)/.test(k) && !(inspect && k.startsWith("peak"))) {
          const id = k.slice(-4),
            available = ["peak", "arc", "face", "ridge"]
              .map((p) => p + id)
              .find((p) => this.live.has(p));
          if (available) active.add(available);
        }
        const alt = /^(arc|peak|ridge)/.test(k) ? null : otherLevel(k);
        if (alt && this.live.has(alt)) active.add(alt);
        const fallback = k.startsWith("shore")
          ? "far" + k.slice(5)
          : k.startsWith("near")
            ? k.replace("near", "far")
            : k.startsWith("rock")
              ? k.replace("rock", "distant")
              : k.startsWith("distant")
                ? k.replace("distant", "rock")
                : k.startsWith("far")
                  ? (this.live.has("near" + k.slice(3)) ? "near" : "shore") +
                    k.slice(3)
                  : k.startsWith("face")
                    ? "peak" + k.slice(4)
                    : null;
        if (fallback && this.live.has(fallback) && !active.has(alt))
          active.add(fallback);
        const slots = this.predicted.size ? 13 : 6;
        const reserve = flying && rank(k) ? 3 : 0;
        if (this.queue.size < slots + reserve) this.fetch(k, x).catch(() => {});
      }
    }
    // Move the nearest predicted full surfaces through Spark's sort before
    // the usual visibility threshold. Never draw both levels of one hill.
    const now = performance.now();
    if (flying) {
      const small = innerWidth < 700;
      // Spark pads each generator to a 2048-wide row. A speculative
      // upgrade across row 4096 grows *each* extended accumulator by
      // 144 MiB. Budget the actual packed records, including rock tips,
      // rather than the original survey count. Leave room for fine marks
      // attached after sync. Required models always take precedence.
      const padded = (key) =>
        2048 * Math.ceil((this.live.get(key)?.mesh.userData.size || 0) / 2048);
      let headroom = 2048 * (4096 - 112);
      for (const key of active) headroom -= padded(key);
      const fits = (key, low) => {
        const delta = padded(key) - (active.has(low) ? padded(low) : 0);
        if (delta > headroom) return false;
        headroom -= delta;
        return true;
      };
      // Leave room for the adjacent near ridge too. A forecast made
      // from a narrow viewport may otherwise replace the near flank with
      // a distant but central peak until the first moving sort finishes.
      let reserve = small ? 1030000 : 1690000;
      for (const k of this.onDeck || []) {
        if (!this.predictMoving && !this.warmNear?.has(k)) continue;
        // A full model can already be the fallback for a requested
        // ridge that is still in transit. Its padded rows were charged
        // once above and it is already part of the visible set.
        if (!k.startsWith("peak") || !this.live.has(k) || active.has(k))
          continue;
        const low = otherLevel(k);
        const n = peaks[k.slice(4)].count;
        // On desktop let an impending peak borrow the previous ridge's
        // grace allowance. Keep the joint 2.11M cap and the GPU row limit.
        const credit =
          !small && this.predictMoving && this.upcoming?.has(k) ? 420000 : 0;
        if (!plan.has(low) || n > reserve + credit || !fits(k, low)) continue;
        reserve -= n;
        active.delete(low);
        active.delete("face" + k.slice(4));
        active.add(k);
      }
      // Terrain-following can briefly pitch the forecast above a ridge.
      // Avoid swapping out and re-sorting an already displayed peak for
      // one frame. A retained peak cannot extend its own grace period.
      if (this.predictMoving && this.onDeck?.length) {
        let spare = reserve + (small ? 120000 : 420000);
        for (const k of this.keys) {
          if (!k.startsWith("peak") || active.has(k)) continue;
          const low = otherLevel(k);
          const row = this.live.get(k);
          if (!row || !plan.has(low) || !(row.keepUntil > now)) continue;
          const cost = peaks[k.slice(4)].count;
          if (cost > spare || !fits(k, low)) continue;
          spare -= cost;
          active.delete(low);
          active.add(k);
        }
      }
    }
    let count = 0;
    for (const [key, row] of this.live) {
      const m = row.mesh;
      if (active.has(key)) {
        if (
          flying &&
          key.startsWith("peak") &&
          (plan.has(key) || this.onDeck?.includes(key))
        )
          row.keepUntil = now + 360;
        if (!m.parent) this.scene.add(m);
        row.used = now;
        count += m.userData.size;
      } else {
        if (m.parent) this.scene.remove(m);
        if (this.warm?.has(key) || this.reserve?.records.has(key)) continue;
        if (
          now - row.used >
            (/^(rock|peak|face|draft|bud|pen|shore)/.test(key) ? 2850 : 7800) &&
          !key.startsWith("far")
        ) {
          this.live.delete(key);
          m.dispose();
        }
      }
    }
    this.count = count;
    this.keys = active;
    this.missing = [...plan.keys()].filter((k) => !this.live.has(k)).length;
  }
}
