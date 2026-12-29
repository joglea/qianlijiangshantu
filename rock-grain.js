import { DataUtils } from "three";

// Split only the long dry-brush marks on full 3D peaks and rock beds.
// A central body stays intact for the distant view. The two displaced
// ends share its quaternion and retain non-zero width and depth.
const sigma = Array.from({ length: 256 }, (_, i) =>
  Math.exp(((i - 1) * 21) / 254 - 12),
);
const half = DataUtils.toHalfFloat,
  value = DataUtils.fromHalfFloat;
const sign = (v) => (v < 0 ? -1 : 1);
export function ends(data, n) {
  const selected = [];
  for (let i = 0; i < n; i++) {
    const j = i * 16,
      a = data[j + 12],
      b = data[j + 13];
    if (sigma[a] > 0.37 && a - b >= 13 && data[j + 3] > 48) selected.push(i);
  }
  if (!selected.length) return { bytes: data, total: n };
  const total = n + selected.length * 2;
  const bytes = new Uint8Array(Math.ceil(total / 2048) * 32768);
  bytes.set(data.subarray(0, n * 16));
  const bits = new Uint16Array(bytes.buffer);
  let k = n;
  for (const i of selected) {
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
    const dir = Math.imul(i + 1, 2654435761) >>> 31 ? 1 : -1;
    for (const t of [-1, 1]) {
      const b = k * 16;
      bytes.set(data.subarray(j, j + 16), b);
      const offset = t * len * 1.015;
      bits[k * 8 + 2] = half(value(bits[i * 8 + 2]) + offset * dx);
      bits[k * 8 + 3] = half(value(bits[i * 8 + 3]) + offset * dy);
      bits[k * 8 + 4] = half(value(bits[i * 8 + 4]) + offset * dz);
      const tone = t === dir ? 1.088 : 0.872;
      for (let l = 0; l < 3; l++)
        bytes[b + l] = Math.min(255, Math.round(data[j + l] * tone));
      bytes[b + 3] = Math.round(data[j + 3] * 0.72);
      bytes[b + 12] = data[j + 12] - 8;
      bytes[b + 13] = Math.max(1, data[j + 13] - 2);
      bytes[b + 14] = Math.max(1, data[j + 14] - 2);
      k++;
    }
  }
  return { bytes, total };
}
