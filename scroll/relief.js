// One unit on this survey is 1/.435 pixels on the original scan.
// Coordinates agree with the approved valley. The positive Z bank faces the reader.
import {
  S,
  C,
  row,
  height,
  clamp,
  smooth,
  mix,
  stream,
  channelWidth,
  waterLevel,
} from "../valley/survey.js";
const { sin, cos, abs, PI, min, max, ceil } = Math;
export const left = 1880 * 0.435 - 6000,
  right = 39294 * 0.435 - 6000;
export const sheetX = (x) => (x + 6000) / 0.435;
function spline(a) {
  const slope = (i) =>
    (a[i + 1][1] - a[i][1]) / Math.max(0.0001, a[i + 1][0] - a[i][0]);
  const d = a.map((p, i) => {
    if (i === 0) return slope(i);
    if (i === a.length - 1) return slope(i - 1);
    const l = slope(i - 1),
      r = slope(i);
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  });
  let k = 0;
  return (x) => {
    while (k < a.length - 2 && a[k + 1][0] < x) k++;
    const h = a[k + 1][0] - a[k][0],
      t = clamp((x - a[k][0]) / h);
    return (
      mix(a[k][1], a[k + 1][1], t * t * (3 - 2 * t)) +
      h * t * (1 - t) * mix(d[k], -d[k + 1], t)
    );
  };
}
// The same triangle samples drive visibility, object placement and flight clearance.
export function isolatedGround(mesh) {
  const { geometry: g } = mesh;
  if (!g.boundingBox) g.computeBoundingBox();
  const { min: lo, max: hi } = g.boundingBox;
  const surface = field(lo.z - 2, hi.z + 2, 0.88, 0, lo.x - 2, hi.x + 2);
  const p = g.attributes.position.array,
    idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3)
    surface.stamp(p, idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3, false);
  return surface.sample;
}
function field(z0, z1, step, initial, left, right) {
  const w = ceil((right - left) / step) + 1,
    h = ceil((z1 - z0) / step) + 1;
  const a = new Float32Array(w * h).fill(initial);
  function triangle(x, y, z, X, Y, Z, u, v, t) {
    const den = (X - x) * (v - y) - (Y - y) * (u - x);
    if (abs(den) < 0.000001) return;
    const l = max(0, ceil(min(x, X, u))),
      r = min(w - 1, max(x, X, u)),
      b = max(0, ceil(min(y, Y, v))),
      e = min(h - 1, max(y, Y, v));
    for (let j = b; j <= e; j++)
      for (let i = l; i <= r; i++) {
        const s = ((i - x) * (v - y) - (j - y) * (u - x)) / den,
          k = ((X - x) * (j - y) - (Y - y) * (i - x)) / den;
        if (s >= -0.0001 && k >= -0.0001 && s + k <= 1.0001) {
          const c = j * w + i;
          a[c] = max(a[c], z + s * (Z - z) + k * (t - z));
        }
      }
  }
  function stamp(p, i, j, k, front) {
    const x = (p[i] - left) / step,
      X = (p[j] - left) / step,
      u = (p[k] - left) / step;
    if (front)
      triangle(
        x,
        (row(p[i + 1], p[i + 2]) - z0) / step,
        p[i + 2],
        X,
        (row(p[j + 1], p[j + 2]) - z0) / step,
        p[j + 2],
        u,
        (row(p[k + 1], p[k + 2]) - z0) / step,
        p[k + 2],
      );
    else
      triangle(
        x,
        (p[i + 2] - z0) / step,
        p[i + 1],
        X,
        (p[j + 2] - z0) / step,
        p[j + 1],
        u,
        (p[k + 2] - z0) / step,
        p[k + 1],
      );
  }
  function sample(x, z) {
    const s = (x - left) / step,
      t = (z - z0) / step;
    if (s < 0 || s >= w - 1 || t < 0 || t >= h - 1) return initial;
    const i = Math.floor(s),
      j = Math.floor(t),
      k = i + j * w;
    return mix(
      mix(a[k], a[k + 1], s - i),
      mix(a[k + w], a[k + w + 1], s - i),
      t - j,
    );
  }
  return { stamp, sample };
}
// Each station has its own crest and front/rear run. Diverging spurs are
// constrained under the original silhouette. No model is mirrored in Z.
// Offsets measured along the viewing ray where nearby shoulders buried
// the registered crest. Increasing Z by d raises Y by d*S/C at fixed v.
const forward = {
  "M-0102": 15,
  "M-0106": 20,
  "M-0107": 60,
  "M-0301": 10,
  "M-0312": 55,
  "M-0313": 45,
  "M-0407": 10,
  "M-0411": 65,
  "M-0412": 150,
  "M-0413": 20,
  "M-0507": 10,
  "M-0510": 65,
  "M-0605": 10,
  "M-0607": 115,
  "M-0703": 35,
  "M-0804": 70,
  "M-0808": 20,
  "M-0902": 81,
  "M-0903": 25,
  "M-1206": 10,
  "M-0910": 50,
  "M-1002": 25,
  "M-1006": 10,
  "M-1102": 55,
  "M-1103": 15,
  "M-1107": 20,
};
export function loft(spec, seed, boats) {
  const { id, top, base, k, run, box } = spec;
  const main = !!box;
  const start = max(left, top[0][0]),
    end = min(right, top.at(-1)[0]),
    width = end - start;
  if (width <= 0) throw Error("Outside register " + id);
  const n = main ? max(60, ceil(width / 1.94)) : max(40, ceil(width / 4.3));
  const m = main ? max(47, min(138, ceil(box[3] / 1.96))) : 38;
  const stride = n + 1,
    bottom = 2 * m + 2,
    len = (bottom + 1) * stride;
  const verso = new Float32Array(len * 2);
  const p = new Float32Array(len * 3),
    info = new Float32Array(len * 3);
  const indices = new (len > 65535 ? Uint32Array : Uint16Array)(
    6 * ((bottom + 1) * n + bottom - 1),
  );
  const edge = spline(top),
    shore = !main && spline(spec.foot);
  const phase = seed * 2.174;
  const channels = boats.filter(
    (b) => abs(b.x - (start + end) / 2) < width / 2 + b.w + 4,
  );
  let peak = 0,
    cap = Infinity;
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      x = start + u * width;
    const toe = main
      ? box[1] +
        box[3] *
          (0.81 + 0.17 * sin(PI * u) + 0.029 * sin(box[0] / 1.2 + u * 11))
      : shore(x);
    const f = clamp(min(u, 1 - u) * (main ? 5.8 : width / 56));
    const relief = max(0, toe - edge(x)) * f * (2 - f);
    const v = toe - relief;
    const strength =
      smooth(0, 22, relief) * (main ? smooth(0, 0.187, min(u, 1 - u)) : 1);
    const crownBase =
      (base * (0.91 + 0.085 * sin(5 * u + phase)) + (forward[id] || 0) * S) *
      strength;
    const rise =
      relief *
      clamp(
        k + 0.04 * sin(7 * u + phase) + 0.015 * sin(19 * u - phase),
        0.55,
        0.9,
      );
    const ridgeline = (toe + crownBase + rise - relief - 480) / S;
    const reach = (relief - rise) / S;
    const rear =
      (rise + 0.67 * crownBase) *
      min(1.57, run) *
      (0.86 + 0.13 * cos(u * 11 - phase) + 0.045 * sin(26 * u + phase));
    const span = main ? u * 12 + phase : x * 0.054 + phase;
    const lead = sin(2.31 * span + 0.64 * cos(span));
    const contour = i + stride * (m + 1);
    if (v < cap) {
      peak = contour;
      cap = v;
    }
    for (let j = 0; j <= bottom; j++) {
      const front = j >= m + 1,
        t = min(1, abs(j - m - 1) / m);
      const sign = front ? 1 : -1,
        q = sign * t;
      const g = sin(PI * t),
        a = span + 0.9 * q + 0.51 * sin(span * 1.38 + q * 2);
      const crest =
        cos(2.35 * a + 2 * q) +
        0.54 * sin(4.2 * a - q * 3) +
        0.23 * cos(span * 12.04 + q * 4.8);
      const branch =
        0.52 * lead +
        0.28 * crest +
        0.2 * sin(span * 6.5 + 0.46 * sin(q * 17) + phase);
      const nick =
        cos(x * 0.423 + q * 7 + phase) + 0.6 * sin(x * 0.91 + q * 13 + phase);
      // Use smooth stations across the crest, with greater relief on hidden slopes.
      const r =
        (front ? reach : rear) *
        (0.118 * branch + 0.042 * sin(a + q * 3) + 0.009 * nick);
      const z =
        ridgeline +
        sign * (t * (front ? reach : rear) + g * r) +
        (front ? 0.57 * crownBase * smooth(0.62, 1, t) : 0);
      const X =
        x +
        min(width * (front ? 0.029 : 0.105), front ? 5.5 : 28) *
          q *
          sin(PI * u) *
          sin(u * 4.25 + phase + q * 1.65);
      const ink = crest * 0.33 + branch * 0.62 + nick * 0.091;
      const dv = front ? t * relief : (rise - S * rear) * t;
      const rib = g * min(28, relief * 0.12) * (front ? 0.54 : 1.13);
      let y = height(v + dv, z) + rib * ink;
      if (!front) y = min(y, height(v + t * relief * 0.03, z));
      // Submerge the full perimeter, including both edges of each shore.
      const taper = smooth(0, main ? 12 : 20, min(x - start, end - x));
      y = mix(
        y,
        -4,
        smooth(front ? 0.69 : 0.48, 1, t) * (0.96 + 0.04 * (1 - taper)),
      );
      if (j === 1 || j === bottom - 1) y = -3;
      if (main) y = mix(-4, y, smooth(0.0, 0.068, min(u, 1 - u)));
      const mirror = 2 * (i + j * stride);
      verso[mirror] =
        x + g * min(width * 0.071, 14) * (branch + 0.5 * sin(4 * q + phase));
      verso[mirror + 1] =
        v + relief * clamp(0.025 + 0.78 * t + 0.085 * g * ink);
      if (j === 0 || j === bottom) y = -6;
      if (X > 777 && X < 1029 && z > 108 && z < 501) {
        const w = channelWidth(z);
        const a =
          smooth(114, 154, z) *
          smooth(497, 442, z) *
          smooth(w + 17, w - 0.3, abs(X - stream(z)));
        y = mix(y, min(y, waterLevel(z) - 2), a);
      }
      if (X > 6350 && X < 6760 && z > 80 && z < 385) {
        const gap =
          smooth(6365, 6418, X) *
          smooth(6750, 6700, X) *
          smooth(88, 160, z) *
          smooth(385, 323, z);
        y = mix(y, min(y, -2), gap);
      }
      for (const b of channels) {
        const v = abs(X - b.x) / max(8, b.w * 0.83);
        if (v < 1) {
          const gap = smooth(1, 0.58, v) * smooth(b.d + 17, b.d, abs(z - b.z));
          y = mix(y, min(y, -2), gap);
        }
      }
      const h = (i + j * stride) * 3;
      p[h] = X;
      p[h + 1] = y;
      p[h + 2] = z;
      info[h] = ink;
      info[h + 1] = t;
      info[h + 2] = front ? 1 : 1 - smooth(0, 0.28, t);
    }
  }
  // Return both disappearing shoulders to the plan of the main ridge.
  // Without this correction a high datum collapses at either end of the
  // outline and leaves two needle-like toes in a reverse view.
  if (main) {
    const crownZ = p[3 * peak + 2],
      crownY = p[3 * peak + 1],
      uk = (peak % stride) / n;
    const capRadius = Math.max(22, Math.min(0.42 * width, 0.36 * crownY));
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        edge = Math.min(u, 1 - u);
      const ret =
        (1 - smooth(0.015, 0.285, edge)) * smooth(0.0, 0.112, abs(u - uk));
      for (let j = 0; j <= bottom; j++) {
        const slot = 3 * (j * stride + i);
        const t = (j - m - 1) / m;
        const old = p[slot + 2];
        const limit =
          crownZ - capRadius * (0.21 + 1.32 * smooth(0, 0.26, edge));
        const lower = limit + Math.max(0, capRadius * 0.19 * t);
        p[slot + 2] = mix(old, max(old, lower), ret);
      }
    }
  }
  let cursor = 0;
  const tri = (a, b, c) => {
    indices[cursor++] = a;
    indices[cursor++] = b;
    indices[cursor++] = c;
  };
  for (let j = 0; j <= bottom; j++)
    for (let i = 0; i < n; i++) {
      const a = j * stride + i,
        b = ((j + 1) % (bottom + 1)) * stride + i;
      tri(a, b, a + 1);
      tri(b, b + 1, a + 1);
    }
  for (let j = 1; j < bottom; j++) {
    tri(0, (j + 1) * stride, j * stride);
    tri(n, j * stride + n, (j + 1) * stride + n);
  }
  if (cursor !== indices.length) throw Error("Unclosed " + id);
  return {
    verso,
    id,
    main,
    n,
    m,
    p,
    info,
    indices,
    peak,
    cap,
    box,
    palette: spec.palette,
  };
}
// Low, irregular talus shelves join the high skirts to the shared lake.
// They are clipped around moorings and use the same height and occlusion pass.
function skirt(part, i, boats) {
  const { p: surface, peak, box, palette } = part;
  const [cx, cy, cz] = surface.subarray(3 * peak, 3 * peak + 3);
  const w = clamp(box[2] * 0.81, 58, 260),
    d = clamp(cy * 1.64, 68, 338);
  const n = 48,
    m = 54,
    len = (n + 1) * (m + 1);
  const p = new Float32Array(3 * len),
    info = new Float32Array(3 * len),
    verso = new Float32Array(2 * len),
    indices = new Uint16Array(6 * n * m);
  const channels = boats.filter((o) => abs(o.x - cx) < w + o.w);
  const h = clamp(cy * 0.32, 7, 78),
    phase = i * 3.66;
  let cursor = 0;
  for (let j = 0; j <= m; j++)
    for (let a = 0; a <= n; a++) {
      const u = (a * 2) / n - 1,
        t = (j * 2) / m - 1,
        q = j * (n + 1) + a;
      const x = clamp(cx + w * u, left, right),
        z = cz + d * (t - 0.12);
      const wave =
        0.55 * sin(0.074 * x + 0.044 * z + phase) +
        0.28 * sin(0.147 * x - 0.056 * z) +
        0.17 * cos(0.21 * z + 0.082 * x);
      const s = u + 0.1 * sin(phase + t * 4);
      const lump =
        1 -
        1.17 * s * s -
        1.13 * t * t +
        0.12 * sin(4 * u + 2 * t + phase) +
        0.058 * wave;
      let y =
        h * lump * (0.8 + 0.2 * cos(4 * t + phase)) + 0.083 * h * wave - 4;
      if (j === 0 || a === 0 || j === m || a === n) y = -7;
      if (x > 777 && x < 1029 && z > 108 && z < 501)
        y = mix(
          y,
          min(y, waterLevel(z) - 3),
          smooth(
            channelWidth(z) + 18,
            channelWidth(z) - 1,
            abs(x - stream(z)),
          ) *
            smooth(114, 154, z) *
            smooth(497, 442, z),
        );
      if (x > 6350 && x < 6760 && z > 80 && z < 385)
        y = mix(
          y,
          min(y, -2),
          smooth(6365, 6418, x) *
            smooth(6750, 6700, x) *
            smooth(88, 160, z) *
            smooth(385, 323, z),
        );
      for (const b of channels)
        if (abs(x - b.x) < b.w + 10)
          y = mix(
            y,
            min(y, -1),
            smooth(b.w + 9, b.w * 0.55, abs(x - b.x)) *
              smooth(b.d + 17, b.d, abs(z - b.z)),
          );
      p[q * 3] = x;
      p[q * 3 + 1] = max(-8, y);
      p[q * 3 + 2] = z;
      info[q * 3] = wave;
      info[q * 3 + 1] = clamp(0.96 - (0.45 * y) / h);
      info[q * 3 + 2] = smooth(-0.18, 0.73, t);
      verso[q * 2] = box[0] + box[2] * (0.5 + 0.29 * u + 0.05 * wave);
      verso[q * 2 + 1] = box[1] + box[3] * (0.84 - (0.33 * y) / h);
      if (a < n && j < m) {
        const k = q + n + 1;
        indices.set([q, k, q + 1, q + 1, k, k + 1], cursor);
        cursor += 6;
      }
    }
  return {
    id: "坡麓" + i,
    owner: part.id,
    main: false,
    n,
    m,
    p,
    info,
    verso,
    indices,
    palette,
    peak: Math.floor(len / 2),
  };
}
export function relief(model) {
  const { peaks, shores, objects } = model;
  const groundMap = field(-1560, 1250, 2.1, 0, left, right),
    visible = field(0, 712, 1.6, -2048, left, right);
  const boats = objects
    .filter((o) => o.type === "B")
    .map((o) => ({ ...o, z: (o.v - 480) / S, d: Math.max(6, 0.39 * o.w) }));
  const parts = [...peaks, ...shores].map((o, i) => loft(o, i + 1, boats));
  for (const [i, obj] of parts.slice(0, peaks.length).entries())
    parts.push(skirt(obj, i, boats));
  for (const { p, indices } of parts) {
    for (let f = 0; f < indices.length; f += 3) {
      let i = indices[f] * 3,
        j = indices[f + 1] * 3,
        k = indices[f + 2] * 3;
      if (Math.max(p[i + 1], p[j + 1], p[k + 1]) <= 0) continue;
      visible.stamp(p, i, j, k, true);
      groundMap.stamp(p, i, j, k, false);
    }
  }
  for (const { p, info, n } of parts) {
    const width = n + 1,
      len = info.length / 3;
    let a = new Float32Array(len),
      b = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const k = 3 * i;
      const dz = visible.sample(p[k], row(p[k + 1], p[k + 2])) - p[k + 2];
      a[i] = info[k + 2] * (1 - smooth(3, 14, dz));
    }
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < len; i++) {
        let x = i % width;
        b[i] =
          0.4 * a[i] +
          0.15 *
            (a[x ? i - 1 : i] +
              a[x < n ? i + 1 : i] +
              a[i >= width ? i - width : i] +
              a[i < len - width ? i + width : i]);
      }
      [b, a] = [a, b];
    }
    for (let i = 0; i < len; i++) info[3 * i + 2] = a[i];
  }
  const ground = groundMap.sample;
  function plant(x, v) {
    const z = visible.sample(x, v);
    let score = Infinity,
      hit;
    const start = z < -1500 ? (v - 480) / S : z;
    for (let k = -37; k <= 54; k += 0.65) {
      const zz = start + k,
        y = ground(x, zz);
      if (y < 0.1) continue;
      const e = abs(row(y, zz) - v) + 0.046 * abs(k);
      if (e < score) {
        score = e;
        hit = [x, y, zz];
      }
    }
    return score < 28 ? hit : null;
  }
  return { parts, ground, plant, front: visible.sample, objects, boats };
}
