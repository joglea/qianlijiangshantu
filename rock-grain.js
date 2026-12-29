import { DataUtils } from "three";

// Spark stores log radii in steps of 21/254. Leave the original range
// byte-exact, and add symmetric pairs along the long local axis. One
// definition drives the CPU sub-strokes and the shader's central nib.
const sigma = Array.from({ length: 256 }, (_, i) =>
  Math.exp(((i - 1) * 21) / 254 - 12),
);
const half = DataUtils.toHalfFloat,
  value = DataUtils.fromHalfFloat;
const sign = (v) => (v < 0 ? -1 : 1);
const minCode = 126,
  minAlpha = 24;
const step = 21 / 254;
const tiers = [
  { gap: 26, pairs: 3, cut: 17 },
  { gap: 20, pairs: 2, cut: 14 },
  { gap: 13, pairs: 1, cut: 9 },
];
export const nibGLSL = `
float inkNib(vec3 size, float opacity) {
  if(size.x < ${sigma[minCode] * Math.exp(-0.5 * step)} || opacity < ${(minAlpha - 0.5) / 255}) return 1.;
  float ratio=size.x/max(.00001,size.y);
  ${tiers.map(({ gap, cut }) => `if(ratio>${Math.exp((gap - 0.5) * step)}) return ${Math.exp(-cut * step)};`).join("\n  ")}
  return 1.;
}`;
export function ends(data, n, tail = 0) {
  const selected = tiers.map(() => []);
  let total = n;
  for (let i = 0; i < n; i++) {
    const j = i * 16,
      a = data[j + 12],
      b = data[j + 13];
    if (a < minCode || a - b < tiers[2].gap || data[j + 3] < minAlpha) continue;
    const t = a - b >= tiers[0].gap ? 0 : a - b >= tiers[1].gap ? 1 : 2;
    selected[t].push(i);
    total += 2 * tiers[t].pairs;
  }
  if (total === n && !tail) return { bytes: data, total };
  const bytes = new Uint8Array(Math.ceil((total + tail) / 2048) * 32768);
  bytes.set(data.subarray(0, n * 16));
  const bits = new Uint16Array(bytes.buffer);
  let k = n;
  for (const [tier, indices] of selected.entries()) {
    const { pairs, cut } = tiers[tier];
    for (const i of indices) {
      const j = i * 16;
      // Decode Spark's octahedral rotation axis. R(q) times the X axis
      // gives the long tangent of this particular ellipsoid.
      const u = data[j + 10] / 127.5 - 1,
        v = data[j + 11] / 127.5 - 1;
      const z = 1 - Math.abs(u) - Math.abs(v);
      const x = z < 0 ? (1 - Math.abs(v)) * sign(u) : u;
      const y = z < 0 ? (1 - Math.abs(u)) * sign(v) : v;
      const a = (data[j + 15] * Math.PI) / 510;
      const q = Math.sin(a) / Math.hypot(x, y, z),
        w = Math.cos(a);
      const dx = 1 - 2 * q * q * (y * y + z * z);
      const dy = 2 * q * (x * q * y + w * z);
      const dz = 2 * q * (x * q * z - w * y);
      const len = sigma[data[j + 12]];
      const width = sigma[data[j + 13]];
      // Orthogonal local Y keeps the dry edges on the rock, not on
      // a screen-space axis. Seed with geometry, stable across bank edits.
      const ux = 2 * q * (x * q * y - w * z),
        uy = 1 - 2 * q * q * (x * x + z * z),
        uz = 2 * q * (y * q * z + w * x);
      let seed =
        (bits[i * 8 + 2] << 16) ^ (bits[i * 8 + 3] << 5) ^ bits[i * 8 + 4];
      for (let h = -pairs; h <= pairs; h++) {
        if (h === 0) continue;
        const b = k * 16;
        bytes.set(data.subarray(j, j + 16), b);
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const t =
          ((h + 0.12 * ((seed & 255) / 127.5 - 1)) * 3.18) / (2 * pairs + 1);
        const offset = t * len,
          edge = width * 0.37 * (((seed >>> 8) & 255) / 127.5 - 1);
        bits[k * 8 + 2] = half(
          value(bits[i * 8 + 2]) + offset * dx + edge * ux,
        );
        bits[k * 8 + 3] = half(
          value(bits[i * 8 + 3]) + offset * dy + edge * uy,
        );
        bits[k * 8 + 4] = half(
          value(bits[i * 8 + 4]) + offset * dz + edge * uz,
        );
        const tone = 0.855 + (0.31 * (seed >>> 24)) / 255;
        for (let l = 0; l < 3; l++)
          bytes[b + l] = Math.min(255, Math.round(data[j + l] * tone));
        const pressure = 0.6 + (0.44 * ((seed >>> 16) & 255)) / 255;
        bytes[b + 3] = Math.max(
          1,
          Math.round(data[j + 3] * pressure * Math.exp(-0.42 * t * t)),
        );
        bytes[b + 12] = data[j + 12] - cut;
        // Bound the X:Y ratio even on the thinnest, longest skeleton lines.
        bytes[b + 13] = Math.max(
          bytes[b + 12] - 14,
          data[j + 13] - (seed >>> 31),
        );
        bytes[b + 14] = Math.max(data[j + 14], bytes[b + 12] - 22);
        k++;
      }
    }
  }
  return { bytes, total };
}
