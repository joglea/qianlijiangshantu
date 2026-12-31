// Bucket local half-float centres once. The packed records stay in their
// original order: all material, split and animation ids are source indices.
import { DataUtils } from "three";
export const half = new Float32Array(65536);
for (let i = 0; i < 65536; i++) half[i] = DataUtils.fromHalfFloat(i);

// Worker-local scratch, reused across synchronous pack jobs. Collisions
// widen bounds, never lose a centre.
let scratch;
const reach = Float32Array.from(
  { length: 256 },
  (_, i) => 2.55 * Math.min(4.8, Math.exp(((i - 1) * 21) / 254 - 12)) + 0.621,
);
export function indexCentres(bytes, count) {
  const h = new Uint16Array(bytes.buffer, bytes.byteOffset, count * 8);
  // An occasional distant record can share a bin because of the wrap.
  // Its exact bounds below are still conservative.
  const offsets = (scratch ??= new Uint32Array(1 << 19)).fill(0),
    ids = new Uint32Array(count),
    bin = new Uint32Array(count);
  for (let i = 0, j = 2; i < count; i++, j += 8) {
    const k =
      (Math.floor(half[h[j]] * 0.125) & 63) |
      ((Math.floor(half[h[j + 1]] * 0.125) & 63) << 6) |
      ((Math.floor(half[h[j + 2]] * 0.125) & 127) << 12);
    bin[i] = k;
    offsets[k]++;
  }
  let total = 0,
    n = 0;
  for (let k = 0; k < offsets.length; k++) {
    const m = offsets[k];
    if (!m) continue;
    n++;
    offsets[k] = total;
    total += m;
  }
  for (let i = 0; i < count; i++) ids[offsets[bin[i]]++] = i;
  // Sequential splat coordinates for the hot projection loop, decoded
  // once by the pack worker in spatial order. Keep source ids unchanged.
  const xyz = new Float32Array(count * 3);
  const bounds = new Float32Array(n * 5),
    pads = new Float32Array(n);
  let start = 0,
    ptr = 0;
  for (let k = 0; k < offsets.length; k++) {
    const end = offsets[k];
    if (!end) continue;
    let l = Infinity,
      b = l,
      f = l,
      r = -l,
      t = r,
      q = r,
      span = 0;
    for (let i = start; i < end; i++) {
      const j = ids[i] * 8 + 2,
        x = half[h[j]],
        y = half[h[j + 1]],
        z = half[h[j + 2]];
      // Same eligibility and upper bound as partition(). Use the two
      // tangent radii, including the larger one on steep slopes.
      const d = ids[i] * 16;
      if (bytes[d + 3] >= 32 && bytes[d + 12] >= 103)
        span = Math.max(span, bytes[d + 12], bytes[d + 13]);
      xyz[i * 3] = x;
      xyz[i * 3 + 1] = y;
      xyz[i * 3 + 2] = z;
      l = Math.min(l, x);
      b = Math.min(b, y);
      f = Math.min(f, z);
      r = Math.max(r, x);
      t = Math.max(t, y);
      q = Math.max(q, z);
    }
    pads[ptr / 5] = span ? reach[span] : 0;
    bounds[ptr++] = (r + l) * 0.5;
    bounds[ptr++] = (t + b) * 0.5;
    bounds[ptr++] = (q + f) * 0.5;
    bounds[ptr++] = 0.5 * Math.hypot(r - l, t - b, q - f) + 0.005;
    bounds[ptr++] = end;
    start = end;
  }
  return { ids, bounds, xyz, pads };
}

// The actual vertex shader clips centres. Expand by the maximum possible
// motion, then reject only entire buckets beyond one of the four planes.
export function visibleBins(grid, origin, view, pad, visit) {
  const { bounds } = grid,
    { eye, right, up, back, tan, aspect } = view;
  const tx = tan * aspect,
    ty = tan,
    ax = Math.hypot(1, tx),
    ay = Math.hypot(1, ty);
  const x0 = origin[0] - eye[0],
    y0 = origin[1] - eye[1],
    z0 = origin[2] - eye[2];
  const perCell = pad === null && grid.pads;
  for (let i = 0, cell = 0; i < bounds.length; i += 5, cell++) {
    const margin = perCell ? perCell[cell] : pad;
    if (perCell && !margin) continue;
    const x = bounds[i] + x0,
      y = bounds[i + 1] + y0,
      z = bounds[i + 2] + z0,
      r = bounds[i + 3] + margin;
    const d = -x * back[0] - y * back[1] - z * back[2];
    if (
      d + r <= 0 ||
      Math.abs(x * right[0] + y * right[1] + z * right[2]) > d * tx + r * ax ||
      Math.abs(x * up[0] + y * up[1] + z * up[2]) > d * ty + r * ay
    )
      continue;
    // Additional world-space guard for finite Gaussian tails.
    if (view.hidden && view.hidden(x, y, z, r + 7)) continue;
    visit(i ? bounds[i - 1] : 0, bounds[i + 4], d - r, margin);
  }
}
