// Split broad ellipsoids in their own tangent frame. Each level keeps
// the central portion of the old wash. The surrounding dabs carry
// the smaller planes, clefts and chipped rims in 3D, including thickness.
import { visibleBins, half as floats } from "./order-grid.js";
import { DataUtils } from "three";
import pressure from "./rock-pressure.json" with { type: "json" };
const f = (val) => floats[val],
  h = DataUtils.toHalfFloat;
const scale = Array.from({ length: 256 }, (_, i) =>
  Math.exp(((i - 1) * 21) / 254 - 12),
);
const sign = (x) => (x < 0 ? -1 : 1);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function basis(bytes, j) {
  const u = bytes[j + 10] / 127.5 - 1,
    v = bytes[j + 11] / 127.5 - 1,
    z = 1 - Math.abs(u) - Math.abs(v);
  const x = z < 0 ? (1 - Math.abs(v)) * sign(u) : u;
  const y = z < 0 ? (1 - Math.abs(u)) * sign(v) : v;
  const a = (bytes[j + 15] * Math.PI) / 510;
  const s = Math.sin(a) / Math.hypot(x, y, z),
    w = Math.cos(a);
  return [
    1 - 2 * s * s * (y * y + z * z),
    2 * s * (x * s * y + w * z),
    2 * s * (x * s * z - w * y),
    2 * s * (x * s * y - w * z),
    1 - 2 * s * s * (x * x + z * z),
    2 * s * (y * s * z + w * x),
    2 * s * (x * s * z + w * y),
    2 * s * (y * s * z - w * x),
    1 - 2 * s * s * (x * x + y * y),
  ];
}
// Tilt the strata in world coordinates, so neighbouring parent ellipsoids
// agree at a joint, even after the worker rebases the camera-local buffer.
function relief(x, y, z) {
  const a = 0.81 * x + 0.59 * z - 0.23 * y,
    b = 0.81 * z - 0.59 * x;
  const fold =
    Math.sin(0.91 * a + 0.24 * b) + 0.56 * Math.sin(0.71 * b - 0.41 * y);
  const bed = Math.sin(2.42 * y + 0.6 * a - 0.49 * b + 0.91 * fold);
  const wall =
    Math.cos(2.93 * a + 0.64 * y + 1.12 * fold) + 0.37 * Math.sin(b * 3.71);
  // Broad shelves, short shadowed breaks and a lifted lip.
  const seam = bed - 0.38 * wall;
  return (
    0.36 * fold +
    0.25 * bed +
    0.17 * wall +
    clamp(5 * seam, -1, 1) *
      clamp(1.05 - Math.abs(seam) * 1.14, 0, 1) *
      clamp(0.59 + 0.57 * wall, 0, 1)
  );
}
// Reuse candidate storage in each worker (and the orbit renderer).
// Only the final spans leave partition. Preserve traversal order and
// Float64 depth comparisons even at the boundary of a depth bin.
let scratch;
function candidatesFor(limit) {
  if (!scratch || scratch[0].address.length < limit) {
    scratch = Array.from({ length: 16 }, () => ({
      used: 0,
      address: new Uint32Array(limit),
      source: new Uint16Array(limit),
      tier: new Uint8Array(limit),
      bin: new Uint8Array(limit),
      depth: new Float64Array(limit),
    }));
  } else for (const band of scratch) band.used = 0;
  return scratch;
}
export function partition(sources, view, destination = null) {
  const { eye, right, up, back, tan, aspect, pixels, budget } = view;
  // Rank by projected coverage, with a margin around all four edges.
  // A bounded list at each scale avoids sorting millions of centres.
  const limit = Math.ceil(budget / 6),
    bands = candidatesFor(limit);
  const depthMap = new Float32Array(16 * 12).fill(Infinity);
  let nearest = Infinity;
  for (let source = 0; source < sources.length; source++) {
    const src = sources[source];
    const { bytes, origin } = src;
    const half = (src.half ||= new Uint16Array(
      bytes.buffer,
      bytes.byteOffset,
      bytes.length / 2,
    ));
    const dx = origin[0] - eye[0],
      dy = origin[1] - eye[1],
      dz = origin[2] - eye[2];
    let candidates;
    if (src.buckets && !view.ortho) {
      const ids = src.buckets.ids;
      const picks = new Uint32Array(Math.ceil(bytes.length / 512));
      // A broad brush in a distant bucket need not enlarge every
      // selection cone. The final per-record checks below still apply.
      const pad = src.buckets.pads ? null : 2.55 * 4.8 + 0.62;
      visibleBins(
        src.buckets,
        origin,
        { ...view, tan: tan * 1.38 },
        pad,
        (start, end, near, margin) => {
          if (near * tan > 31 + margin) return;
          for (let i = start; i < end; i++) {
            const id = ids[i];
            if (id * 16 < bytes.length) picks[id >>> 5] |= 1 << (id & 31);
          }
        },
      );
      candidates = picks;
    }
    for (let group = 0; group < bytes.length; group += 512) {
      let mask = candidates ? candidates[group >>> 9] : -1;
      while (mask) {
        const j = group + (31 - Math.clz32(mask & -mask)) * 16;
        mask &= mask - 1;
        if (j >= bytes.length) break;
        if (bytes[j + 3] < 32 || bytes[j + 12] < 103) continue;
        const k = j / 2 + 2;
        const x = dx + f(half[k]),
          y = dy + f(half[k + 1]),
          z = dz + f(half[k + 2]);
        if (src.terrain && y + eye[1] < 11) continue;
        if (view.ortho && j / 16 >= src.front) continue;
        const depth = -x * back[0] - y * back[1] - z * back[2];
        if (depth < 0.18) continue;
        const a = scale[bytes[j + 12]],
          b = scale[bytes[j + 13]];
        const height = view.ortho ? 0.5 * view.span : tan * depth,
          pad = 2.55 * Math.max(a, b) + 0.62;
        if (height > 31 + pad) continue;
        const px = x * right[0] + y * right[1] + z * right[2],
          u = Math.abs(px);
        if (u > height * aspect * 1.38 + pad) continue;
        const py = x * up[0] + y * up[1] + z * up[2],
          v = Math.abs(py);
        if (v > height * 1.38 + pad) continue;
        const size = (Math.sqrt(a * b) * pixels) / (2 * height);
        if (size < 2.5 || a > 4.8 || b > 4.8) continue;
        const r = Math.max(
          0,
          (u - pad * 0.42) / (height * aspect),
          (v - pad * 0.42) / height,
        );
        const weight = size / (0.8 + 0.75 * r * r);
        const bin =
          clamp(Math.floor(8 + (8 * px) / (height * aspect)), 0, 15) +
          16 * clamp(Math.floor(6 + (6 * py) / height), 0, 11);
        if (bytes[j + 3] > 120 && r < 1.15)
          depthMap[bin] = Math.min(depthMap[bin], depth);
        const band = clamp(Math.floor(2.25 * Math.log2(weight)), 0, 15);
        const entries = bands[band];
        if (entries.used >= limit) continue;
        const slot = entries.used++;
        entries.source[slot] = source;
        entries.address[slot] = j;
        entries.tier[slot] = size > 18 ? 2 : size > 7 ? 1 : 0;
        entries.depth[slot] = depth;
        entries.bin[slot] = bin;
        nearest = Math.min(nearest, depth);
      }
    }
  }
  const out = destination || new Uint8Array(Math.ceil(budget / 2048) * 32768);
  if (out.byteOffset || out.byteLength < budget * 16)
    throw Error("Invalid chip destination");
  const pos = new Uint16Array(out.buffer);
  const anchor = eye.map(
    (c, i) =>
      Math.round((c - back[i] * (Number.isFinite(nearest) ? nearest : 0)) / 8) *
      8,
  );
  let next = 0,
    forecast = 0,
    reused = 0;
  const groups = new Map();
  const tiers = [0, 0, 0];
  let planned = 0;
  choose: for (let i = 15; i >= 0; i--) {
    const band = bands[i];
    for (let k = 0; k < band.used; k++) {
      const depth = band.depth[k],
        bin = band.bin[k];
      if (depth > depthMap[bin] + Math.min(18, 6 + 0.05 * depth)) continue;
      const tier = band.tier[k],
        src = sources[band.source[k]],
        j = band.address[k];
      const n = [8, 20, 44][tier];
      if (planned + n > budget) continue;
      const front = j / 16 < src.front;
      const id = src.name + (front ? "-face" : "-rock");
      if (!groups.has(id)) groups.set(id, { src, front, list: [] });
      groups.get(id).list.push(j, tier);
      planned += n;
      tiers[tier]++;
      // The smallest complete group contains eight children.
      if (planned + 8 > budget) break choose;
    }
  }
  const spans = [];
  for (const { src, front, list } of groups.values()) {
    const lo = next,
      ids = [];
    const { bytes, origin, half } = src;
    // On an inferred face only, carry the painted split through the
    // ellipsoids themselves. Its direction is fixed in the parent frame.
    const pressureHere = front ? 0 : pressure[src.name] || 0;
    for (let entry = 0; entry < list.length; entry += 2) {
      const j = list[entry],
        tier = list[entry + 1];
      ids.push(j / 16);
      // Cache intrinsic child centres and pigment, never the quantised
      // position in a previous camera's floating origin.
      const start = next;
      const amount = [8, 20, 44][tier];
      const cache = src.memory;
      const saved = cache?.get(j);
      if (saved && saved.tier >= tier) {
        const { paint, centres } = saved;
        out.set(
          paint.length === amount * 16 ? paint : paint.subarray(0, amount * 16),
          next * 16,
        );
        // A cached paint block already includes all three half-float
        // centres in its original local frame. Rebase only across anchors.
        const previous = saved.anchor;
        if (
          previous &&
          previous[0] === anchor[0] &&
          previous[1] === anchor[1] &&
          previous[2] === anchor[2]
        )
          next += amount;
        else
          for (let i = 0; i < amount; i++, next++) {
            const t = next * 8 + 2;
            pos[t] = h(centres[3 * i] - anchor[0]);
            pos[t + 1] = h(centres[3 * i + 1] - anchor[1]);
            pos[t + 2] = h(centres[3 * i + 2] - anchor[2]);
          }
        if (saved.prepared) {
          forecast += amount;
          saved.prepared = false;
        }
        reused += amount;
        continue;
      }
      const centres = cache ? new Float64Array(amount * 3) : null;
      const k = j / 2 + 2;
      const x = origin[0] + f(half[k]) - anchor[0],
        y = origin[1] + f(half[k + 1]) - anchor[1],
        z = origin[2] + f(half[k + 2]) - anchor[2];
      const a = scale[bytes[j + 12]],
        b = scale[bytes[j + 13]],
        c = scale[bytes[j + 14]];
      const frame = basis(bytes, j);
      let seed =
        (Math.imul(j + 17, 1664525) ^
          half[k] ^
          (half[k + 1] << 12) ^
          half[k + 2]) >>>
        0;
      const rand = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const angle = rand() * 6.2831853;
      const slope = rand() - 0.5;
      const handed = rand() < 0.5 ? -1 : 1;
      for (let level = 0; level <= tier; level++) {
        const count = [8, 12, 24][level];
        for (let t = 0; t < count; t++) {
          const phi = angle + ((t + 0.33 * (rand() - 0.5)) * 6.2831853) / count;
          const radius =
            level === 0 ? 1.03 + 0.32 * (rand() - 0.5) : 0.26 + 1.43 * rand();
          const u = radius * Math.cos(phi),
            v = radius * Math.sin(phi);
          const split = Math.sin(
            3.1 * u + angle + slope * 2 * v + 0.62 * Math.cos(3 * v + angle),
          );
          const facet =
            0.42 * Math.cos(2.2 * v + angle) +
            0.34 * split +
            0.22 * (rand() - 0.5);
          // Broken, nested flecks run across the deposit. Their displacement
          // and pressure stay bound to their parent under rotation and sorting.
          const cut = split < -0.48;
          const shelf = front
            ? 0
            : relief(
                x + anchor[0] + frame[0] * a * u + frame[3] * b * v,
                y + anchor[1] + frame[1] * a * u + frame[4] * b * v,
                z + anchor[2] + frame[2] * a * u + frame[5] * b * v,
              );
          const facing = sign(frame[7] + 0.31 * frame[6] - 0.48 * frame[8]);
          let shift =
            (handed * (0.13 * facet + (rand() - 0.5) * 0.07) +
              0.19 * facing * shelf) *
              Math.min(a, b) +
            c * (rand() - 0.5) * 0.62;
          const rock = level === 2 ? pressureHere : 0;
          // Recess short dark cuts and lift the adjacent rock lip. Bound
          // displacement by the smaller tangent radius, keep the body intact.
          const lip = Math.max(0, 1 - Math.abs(split + 0.19) * 4.3);
          if (rock)
            shift +=
              rock *
              facing *
              Math.min(a, b) *
              (0.051 * lip - (cut ? 0.034 : 0));
          const base = next * 16;
          for (let q = 0; q < 3; q++) {
            const d = q === 0 ? x : q === 1 ? y : z;
            const value =
              d +
              frame[q] * a * u +
              frame[3 + q] * b * v +
              frame[6 + q] * shift;
            pos[next * 8 + 2 + q] = h(value);
            if (centres) centres[(next - start) * 3 + q] = value + anchor[q];
          }
          const ink = level === 0 ? 0.21 : level === 1 ? 0.36 : 0.53;
          const tone =
            1 +
            0.225 * shelf +
            rock * (0.078 * lip - (cut ? 0.039 : 0)) +
            ink * (0.82 * facet + 0.54 * (rand() - 0.5) + (cut ? -0.54 : 0.12));
          for (let q = 0; q < 3; q++)
            out[base + q] = clamp(
              Math.round(bytes[j + q] * tone + (q === 2 ? 4 * facet : 0)),
              0,
              255,
            );
          out[base + 3] = Math.max(
            1,
            Math.round(
              bytes[j + 3] *
                (level === 0 ? 0.64 : level === 1 ? 0.53 : 0.64) *
                Math.exp(-0.35 * radius * radius),
            ),
          );
          const step = [9, 18, 28][level];
          const rx = bytes[j + 12] - step,
            ry = bytes[j + 13] - step - (level ? 4 : 0);
          out[base + 12] = Math.max(1, Math.min(rx, ry + 14));
          out[base + 13] = Math.max(1, Math.min(ry, rx + 14));
          out[base + 14] = Math.max(
            1,
            Math.min(bytes[j + 14] - step, rx - 5, ry - 4),
            Math.min(rx, ry) - 19,
          );
          out[base + 10] = bytes[j + 10];
          out[base + 11] = bytes[j + 11];
          out[base + 15] = bytes[j + 15];
          next++;
        }
      }
      if (cache) {
        if (cache.size >= 8192) cache.delete(cache.keys().next().value);
        cache.set(j, {
          anchor,
          tier,
          centres,
          paint: out.slice(start * 16, next * 16),
        });
      }
    }
    spans.push({
      lo,
      hi: next,
      name: src.name,
      ids: Uint32Array.from(ids),
      front,
    });
  }
  return {
    buffer: destination
      ? out.buffer
      : out.buffer.slice(0, Math.ceil(next / 2048) * 32768),
    count: next,
    anchor,
    spans,
    tiers,
    forecast,
    reused,
  };
}
