// Complete the underside of exposed ochre shoulders. The source centres
// lie on the measured slope (bake.py). Move inward along the registered
// line of sight, leaving the original colour, covariance and position intact.
import { half } from "./order-grid.js";
import { DataUtils } from "three";
const sin = 0.405,
  cos = Math.sqrt(1 - sin * sin);
const axis = (r) => Math.round(1 + ((12 + Math.log(r)) * 254) / 21);
export function shoulders(key, data, n) {
  if (!/^(near|shore|far)\d\d$/.test(key)) return null;
  const coarse = key.startsWith("far"),
    step = coarse ? 4 : 1.5;
  const nx = Math.ceil(384 / step),
    cells = new Uint32Array(nx * Math.ceil(580 / step));
  const fp = (i, k) => half[data[i + k * n] | (data[i + (k + 1) * n] << 8)];
  let count = 0;
  for (let i = 0; i < n; i++) {
    const y = fp(i, 6) + 100;
    if (y < 9) continue;
    const z = fp(i, 8),
      v = 400 + sin * z - cos * y;
    if (
      z < -455 ||
      v < 0 ||
      v >= 580 ||
      cos * y < Math.max(0, (205 - v) * 0.82) + 1.8
    )
      continue;
    // Infer the covering rock at steep projecting shoulders. At low
    // banks leave bare ink and the wet margins of the painting alone.
    if (z < 88 && (data[i] < data[n + i] + 3 || data[i + 2 * n] + 20 > data[i]))
      continue;
    const col = Math.floor((fp(i, 4) + 192) / step);
    if (col < 0 || col >= nx) continue;
    const k = Math.floor(v / step) * nx + col;
    if (!cells[k]) count++;
    cells[k] = i + 1;
  }
  if (!count) return null;
  const out = new Uint8Array(count * 32),
    xyz = new Uint16Array(out.buffer);
  const mid = 768 + Number(key.slice(-2)) * 384;
  const a = axis(step * 0.532),
    b = axis(step * 0.52),
    // Coarse samples cover more ground in X and Y. Their depth must
    // stay bounded by the same physical bank as the close samples.
    c = axis(step * (coarse ? 0.83 : 1.28));
  let j = 0;
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k] - 1;
    if (i < 0) continue;
    const x = fp(i, 4),
      y = fp(i, 6) + 100,
      z = fp(i, 8);
    const rib = Math.sin(0.14 * (x + mid) + 0.09 * y + 0.08 * z);
    const fold = Math.sin(
      0.055 * (x + mid) - 0.049 * z + 0.032 * y + 1.25 * rib,
    );
    const fleck = Math.sin(1.59 * x - 0.79 * y + 0.49 * z + rib);
    // Blend a narrow cap over the cut into deeper shelves on the
    // projecting bank. Depth is measured along the scroll sightline.
    const u = Math.min(1, Math.max(0, (z + 12 * fold + 7 * rib - 72) / 96));
    const rise = u * u * (3 - 2 * u);
    // Break the periodic projection of equal-spaced cap courses along
    // the registered sightline. The surfacing Gaussian and the inner
    // one remain at the original scroll (x,v), even on steep shelves.
    const stratum = Math.sin((x + mid) * 12.93 + y * 4.17 + z * 5.38);
    const d = Math.min(
      (y - 3) / sin,
      Math.min(1.65, step) *
        (0.94 +
          0.14 * fold +
          0.09 * rib +
          rise *
            (7.2 + 1.04 * fold + 0.54 * rib + 0.27 * fleck + 0.52 * stratum)),
    );
    // Short mineral dabs on the exposed part of the bank. Keep their
    // phase attached to the local rock, independent of the camera.
    const grain = Math.sin(
      0.95 * (x + mid) + 0.31 * z - 0.4 * y + 2.2 * rib + fold,
    );
    const light =
      0.97 +
      0.11 * rib +
      0.09 * fleck +
      rise * (0.078 * grain + 0.019 * fleck) +
      0.0008 * (data[i + n] - 112);
    out[j] = Math.round((89 + 17 * fold) * light);
    out[j + 1] = Math.round((112 + 6 * fold) * light);
    out[j + 2] = Math.round((91 - 10 * fold) * light);
    out[j + 3] = 243;
    xyz[j / 2 + 2] = DataUtils.toHalfFloat(x);
    xyz[j / 2 + 3] = DataUtils.toHalfFloat(y - 100 - sin * d);
    xyz[j / 2 + 4] = DataUtils.toHalfFloat(z - cos * d);
    // Overlap along the depth of the cut, not across the rock. The
    // raised shoulder previously exposed repeated gaps between ledges.
    // Tilt the long axis towards the registered ray, so the projected
    // footprint stays narrow at the silhouette. Octahedral axis = -X.
    out[j + 10] = 0;
    out[j + 11] = 128;
    out[j + 15] = Math.round(34 + rib * 6);
    out[j + 12] = a + Math.round(rise * 7);
    out[j + 13] = b + Math.round(rise * 14);
    out[j + 14] = c + Math.round(rise * (coarse ? 12 : 18));
    j += 16;
    // The reverse wall can be several sample steps from its registered
    // face. Lay a second course low inside the exposed wedge.
    // Catch the intermediate slopes as well as deep shelves. Stagger
    // the inner course to break repeated diagonal gaps along the ridge.
    if (!coarse && d > 6.5 && y > 31) {
      const inside = 3.45 + 0.48 * fold + 0.43 * fleck - 0.71 * stratum;
      out.copyWithin(j, j - 16, j);
      xyz[j / 2 + 3] = DataUtils.toHalfFloat(y - 100 - sin * inside);
      xyz[j / 2 + 4] = DataUtils.toHalfFloat(z - cos * inside);
      out[j + 12] = a + 6;
      out[j + 13] = b + 11;
      out[j + 14] = c + 8;
      j += 16;
    }
  }
  return out.subarray(0, j);
}
