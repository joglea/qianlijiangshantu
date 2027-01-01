import fs from "node:fs";
import { makeBrush } from "./marks.mjs";
import sharp from "sharp";
import { gzipSync } from "node:zlib";
import {
  S,
  C,
  clamp,
  mix,
  smooth,
  depth,
  height,
  row,
  random,
  map,
  sheet,
  stream,
  waterLevel,
  channelWidth,
} from "./survey.js";
import { profiles } from "./profiles.js";
const out = "public/valley/";
fs.mkdirSync(out, { recursive: true });
const source = "reference/scroll.jpg";
const crop = async (name, x, w) => {
  const left = Math.round((x + 6000) / 0.435),
    width = Math.round(w / 0.435);
  await sharp(source)
    .extract({ left, top: 0, width, height: 1600 })
    .jpeg({ quality: 98, chromaSubsampling: "4:4:4" })
    .toFile(out + name + ".jpg");
};
if (!process.argv.includes("--geometry-only")) {
  await crop("ridge", -90, 1740);
  await crop("bank", -1160, 680);
  await makeBrush(out);
}
const { sin, cos, PI, abs, exp, hypot } = Math;
const high = new Float32Array(map.nx * map.nz);
const visible = new Float32Array(sheet.nx * sheet.nz).fill(-2000);
const blocks = [],
  meta = [];
const save = (name, b) =>
  fs.writeFileSync(out + name + ".gz", gzipSync(b, { level: 6, mtime: 0 }));
// Rasterise the upper surface for camera clearance and the foremost
// registered surface for the pigment bake. Both use the same triangles.
function stamp(g, a, x, y, z, X, Y, Z, u, v, w) {
  let den = (X - x) * (v - y) - (Y - y) * (u - x);
  if (abs(den) < 1e-6) return;
  let l = Math.max(0, Math.ceil(Math.min(x, X, u))),
    r = Math.min(g.nx - 1, Math.floor(Math.max(x, X, u)));
  let t = Math.max(0, Math.ceil(Math.min(y, Y, v))),
    b = Math.min(g.nz - 1, Math.floor(Math.max(y, Y, v)));
  for (let j = t; j <= b; j++)
    for (let i = l; i <= r; i++) {
      let d = ((i - x) * (v - y) - (j - y) * (u - x)) / den,
        e = ((j - y) * (X - x) - (i - x) * (Y - y)) / den;
      if (d >= -1e-5 && e >= -1e-5 && d + e <= 1.00001) {
        let k = j * g.nx + i;
        a[k] = Math.max(a[k], z + (Z - z) * d + (w - z) * e);
      }
    }
}
function triangle(buf, i, j, k) {
  i *= 8;
  j *= 8;
  k *= 8;
  let x = buf[i],
    y = buf[i + 1],
    z = buf[i + 2],
    X = buf[j],
    Y = buf[j + 1],
    Z = buf[j + 2],
    u = buf[k],
    v = buf[k + 1],
    w = buf[k + 2];
  stamp(
    map,
    high,
    (x - map.left) / 2,
    (z - map.back) / 2,
    y,
    (X - map.left) / 2,
    (Z - map.back) / 2,
    Y,
    (u - map.left) / 2,
    (w - map.back) / 2,
    v,
  );
  stamp(
    sheet,
    visible,
    x - sheet.left,
    row(y, z),
    z,
    X - sheet.left,
    row(Y, Z),
    Z,
    u - sheet.left,
    row(v, w),
    w,
  );
}
function push(id, buf, n, m, priority = 0) {
  for (let y = 0; y < m; y++)
    for (let x = 0; x < n; x++) {
      let a = y * (n + 1) + x,
        b = a + n + 1;
      triangle(buf, a, b, a + 1);
      triangle(buf, b, b + 1, a + 1);
    }
  for (const v of buf) if (!Number.isFinite(v)) throw Error(id);
  blocks.push(Buffer.from(buf.buffer));
  meta.push({ id, n, m, priority });
}
// Shape-preserving interpolation avoids overhangs at the narrow crown.
function edge(lines, v, index) {
  let k = 0;
  while (k < lines.length - 2 && lines[k + 1][0] < v) k++;
  const a = lines[k],
    b = lines[k + 1],
    h = b[0] - a[0],
    t = clamp((v - a[0]) / h);
  const slope = (i) =>
    (lines[i + 1][index] - lines[i][index]) / (lines[i + 1][0] - lines[i][0]);
  const d = (i) => {
    if (!i) return slope(0);
    if (i === lines.length - 1) return slope(i - 1);
    const a = slope(i - 1),
      b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return (
    mix(a[index], b[index], t * t * (3 - 2 * t)) +
    h * t * (1 - t) * (d(k) * (1 - t) - d(k + 1) * t)
  );
}
const motifs = [
  [
    [312, 1000, 1000],
    [338, 978, 1010],
    [369, 963, 1022],
    [394, 950, 1037],
    [433, 927, 1042],
    [455, 919, 1032],
  ],
  [
    [154, 990, 990],
    [177, 961, 1008],
    [208, 951, 1028],
    [244, 927, 1042],
    [278, 901, 1053],
    [305, 890, 1043],
  ],
  [
    [304, 445, 445],
    [325, 426, 457],
    [353, 398, 476],
    [380, 390, 480],
    [421, 378, 487],
    [474, 379, 486],
  ],
  [
    [356, 769, 769],
    [380, 739, 790],
    [411, 713, 796],
    [445, 710, 804],
    [470, 706, 803],
    [526, 702, 799],
  ],
  [
    [432, 279, 279],
    [447, 262, 297],
    [478, 238, 307],
    [502, 226, 318],
    [553, 205, 339],
    [579, 202, 355],
  ],
  [
    [462, 739, 739],
    [495, 719, 766],
    [522, 700, 779],
    [543, 694, 783],
    [573, 678, 790],
    [611, 670, 798],
  ],
  [
    [355, 277, 277],
    [369, 257, 285],
    [404, 232, 305],
    [427, 218, 315],
    [455, 219, 317],
    [488, 231, 312],
  ],
  [
    [70, 906, 906],
    [87, 886, 925],
    [109, 880, 945],
    [146, 865, 923],
    [192, 853, 903],
    [239, 841, 902],
  ],
];
function mountain([id, base, ratio, lines], i) {
  const main = id.startsWith("M-"),
    x0 = lines[0][1],
    v0 = lines[0][0],
    h = base - v0;
  const last = lines.at(-1),
    r = (last[2] - last[1]) * 0.5;
  const foot = Math.max(base + r * 0.72 + 22, last[0] + 20);
  const sections = [...lines, [foot, last[1] - r * 0.32, last[2] + r * 0.32]];
  const n = main ? 176 : h > 150 ? 104 : 68,
    m = main ? 180 : h > 150 ? 118 : 76;
  const mesh = new Float32Array((n + 1) * (m + 1) * 8);
  const phase = (i * 78.7463) % 6.28;
  const pattern = motifs[[1, 7, 0, 2, 1, 4, 6, 5, 3, 2, 7, 3][i % 12]];
  for (let j = 0; j <= m; j++) {
    const t = j / m,
      v = mix(v0, foot, t ** 1.24),
      l = edge(sections, v, 1),
      right = edge(sections, v, 2),
      rc = (right - l) * 0.5;
    const raw = (v - v0) / h,
      mid = 0.5 * (l + right),
      lean = sin(phase + raw * 3) * r * 0.15;
    for (let k = 0; k <= n; k++) {
      const a = (2 * PI * k) / n - PI,
        co = cos(a),
        si = sin(a);
      let u =
        7 * a +
        1.6 * sin(a * 2 + phase + raw * 2.66) +
        0.31 * sin(4 * a + phase + v * 0.026);
      let ravine =
        sin(u + phase) +
        0.39 * cos(2 * u - 0.018 * v) +
        0.103 * sin(5 * u + 0.04 * v);
      let ripple =
        0.5 * sin(21 * a + 0.078 * v + phase) +
        0.21 * cos(47 * a - 0.115 * v + phase) +
        0.1 * sin(63 * a + v * 0.23);
      // Keep high-frequency fluting normal to the rock. Moving it sideways
      // can invert the screen order of neighbouring samples near a ridge.
      let pressure = ravine + 0.39 * ripple;
      const widening = 1 + smooth(0.63, 1.14, raw) * 0.11;
      let x =
        mid +
        rc * si * widening +
        co * co * rc * 0.018 * pressure +
        smooth(0.0, 0.2, raw) * (0.081 * ripple + 1.3 * sin(0.082 * v + phase));
      const depthR =
        ratio *
        rc *
        (1 + 0.096 * pressure + 0.05 * cos(4 * a + phase + v * 0.021));
      let z =
        depth(base, 0) +
        lean +
        co * depthR +
        0.029 * rc * pressure +
        0.07 * r * sin(raw * 6 + phase);
      let y =
        height(v, z) +
        smooth(0.0, 0.46, raw) *
          smooth(0.8, -0.3, co) *
          Math.min(18, r * 0.14) *
          (pressure + 0.33 * sin(2 * a + phase));
      // Grade the concealed skirt to the common valley floor.
      y = mix(y, -9, smooth(0.91, 1, t));
      // The physical canyon passes through the islands, including the
      // cascade lips. Preserve its bed and abutments across all levels.
      if (z > 116 && z < 500 && x > 784 && x < 1030) {
        let cut =
          smooth(116, 158, z) *
          smooth(500, 442, z) *
          smooth(
            channelWidth(z) + 19,
            channelWidth(z) - 0.5,
            abs(x - stream(z)),
          );
        y = mix(y, Math.min(y, waterLevel(z) - 2), cut);
      }
      // Heights on the hidden face are measured relative to its foot.
      const fraction = clamp(
        1 - (y * C) / Math.max(1, h + 0.405 * r * 0.22),
        0,
        1,
      );
      const painted = mix(raw, fraction, 0.75);
      const panelV = mix(
        pattern[0][0] + 0.7,
        pattern.at(-1)[0],
        clamp(
          0.89 * painted +
            0.027 * ravine +
            0.018 * sin(4 * a + phase) * smooth(0, 0.1, raw),
          0,
          1,
        ),
      );
      const l2 = edge(pattern, panelV, 1),
        r2 = edge(pattern, panelV, 2);
      let panelU = mix(
        l2,
        r2,
        0.5 +
          0.409 *
            sin(2 * a + phase + 0.22 * sin(phase + raw * 3) + 0.032 * pressure),
      );
      const slot = (j * (n + 1) + k) * 8;
      mesh.set([x, y, z, panelU, panelV, pressure, painted, 1], slot);
    }
  }
  push(id, mesh, n, m, main ? 1 : 0);
}
// A continuous foot, with flat building terraces set into the hillside.
// Positions of related objects are assigned after this relief is complete.
function foothills() {
  const n = 1300,
    m = 748;
  const bed = new Float32Array((n + 1) * (m + 1) * 8);
  for (let k = 0; k < bed.length; k += 8) bed[k + 1] = -8;
  const x0 = -1350,
    z0 = -1000,
    step = 2.8;
  function deposit(x, z, w, d, h) {
    for (
      let j = Math.max(0, Math.floor((z - z0 - d) / step));
      j <= Math.min(m, (z - z0 + d) / step);
      j++
    )
      for (
        let i = Math.max(0, Math.floor((x - x0 - w) / step));
        i <= Math.min(n, (x - x0 + w) / step);
        i++
      ) {
        let k = (j * (n + 1) + i) * 8 + 1;
        const u = (x0 + i * step - x) / w,
          v = (z0 + j * step - z) / d;
        const elev = h * (1 - u * u - v * v);
        if (elev < -15) continue;
        const t = bed[k],
          f = Math.max(0, 8 - abs(t - elev));
        bed[k] = Math.max(t, elev) + (f * f) / 32;
      }
  }
  for (const [name, base, , sec] of profiles) {
    const [v, l, r] = sec.at(-1),
      s = (r - l) / 2;
    deposit(
      (l + r) / 2,
      depth(base, 0),
      s * 1.51,
      s * 1.84,
      Math.min(65, (base - sec[0][0]) * 0.23),
    );
  }
  for (const patch of [
    [843, -96, 292, 399, 87],
    [1124, -160, 176, 217, 47],
    [1120, -59, 210, 209, 65],
    [662, -10, 250, 290, 38],
    [1086, 244, 236, 229, 54],
    [760, 209, 278, 231, 52],
    [541, 218, 204, 143, 24],
    [420, 84, 281, 248, 34],
    [610, 345, 56, 93, 16],
    [720, 453, 182, 112, 31],
    [816, 348, 92, 107, 44],
    [987, 398, 85, 118, 38],
    [1133, 365, 207, 159, 69],
    [1303, 349, 172, 132, 39],
    [1443, 205, 168, 125, 24],
    [861, 125, 120, 110, 110],
    [257, 326, 188, 142, 26],
    [106, 268, 90, 97, 17],
    [129, 204, 125, 123, 25],
    [-920, 231, 257, 110, 27],
    [-737, 309, 213, 206, 34],
    [-804, 454, 261, 136, 28],
  ])
    deposit(...patch);
  for (let j = 0; j <= m; j++) {
    let z = z0 + j * step;
    for (let i = 0; i <= n; i++) {
      let x = x0 + i * step,
        k = (j * (n + 1) + i) * 8;
      let h = bed[k + 1],
        wav =
          sin(x * 0.053 + 0.032 * z) +
          0.55 * cos(x * 0.12 - 0.08 * z) +
          0.27 * sin(z * 0.23 + x * 0.17);
      h +=
        smooth(-7, 5, h) *
        (wav * 2.5 + 2.41 * cos(x * 0.064 - z * 0.034) + 1.1 * sin(z * 0.116));
      if (z > 118 && z < 520 && x > 730 && x < 1100) {
        const d = abs(x - stream(z)),
          w = channelWidth(z);
        const shore =
          waterLevel(z) - 2.9 + smooth(w - 0.6, w + 12, d) * (12 + 3 * wav);
        let ramp = mix(
          shore,
          Math.min(h, shore + 1.33 * Math.max(0, d - w)),
          smooth(w + 4, w + 15, d),
        );
        h = mix(
          h,
          ramp,
          smooth(117, 149, z) * smooth(513, 448, z) * smooth(w + 54, w + 19, d),
        );
      }
      if (x > 448 && x < 611 && z > 226) {
        const w = abs(x - 507 - 9 * sin(0.044 * z));
        h = mix(h, Math.min(h, -0.7), smooth(226, 318, z) * smooth(42, 16, w));
      }
      bed.set([x, h, z, 0, 0, wav, 1, 0], k);
    }
  }
  push("溪谷", bed, n, m);
}
foothills();
profiles.forEach(mountain);
const bytes = Buffer.concat(blocks);
save("valley", bytes);
save("floor", Buffer.from(high.buffer));
save("registry", Buffer.from(visible.buffer));
const items = JSON.parse(
  fs.readFileSync("public/register/items.json", "utf8"),
).items;
const survey = items
  .filter((i) => i.type === "T" || i.type === "H" || i.type === "P")
  .map((i) => {
    const [x, v, w, h] = i.box.map((q, n) => q * 0.435 - (n === 0 ? 6000 : 0));
    return { id: i.id, x: x + w / 2, v: v + h, w, h };
  })
  .filter(
    (i) =>
      ((i.x >= 40 && i.x < 1550) || (i.x > -1060 && i.x < -685)) && i.w < 70,
  );
fs.writeFileSync(out + "model.json", JSON.stringify({ meta, survey }));
console.log(
  "sections",
  meta.length,
  "vertices",
  bytes.length / 32,
  "survey",
  survey.length,
);
