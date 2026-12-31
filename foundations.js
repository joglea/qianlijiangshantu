import { DataUtils } from "three";
import plans from "./foundations.json" with { type: "json" };
import catalog from "./catalog.json" with { type: "json" };
const beds = new Map();
for (const [key, origin] of catalog) {
  if (!plans[key]) continue;
  beds.set(key, { origin, rows: plans[key] });
}

// Additional physical splats share the house tile's coordinate frame.
// Full and draft tiles use exactly the same foot and deterministic seed.
export function foundations(key) {
  const group = beds.get(key.replace(/^draft/, ""));
  if (!group) return null;
  const { origin, rows } = group;
  const parts = [];
  let total = 0;
  for (const [id, x, y, z, rx, rz, floor, dx, dz, wood] of rows) {
    let seed = Number(id.replace(/\D/g, "")) + 1421;
    const rand = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const tau = Math.PI * 2;
    const H = y - floor;
    const tall = !wood && H > 18;
    const spacing = tall ? 0.47 : 0.63;
    const levels = Math.ceil(Math.max(H, Math.hypot(dx, dz)) / spacing);
    const count = Math.ceil((6.7 * Math.max(rx, rz)) / 0.62);
    const buf = new Uint8Array(
      (count * (levels + 5) +
        Math.ceil(5 * rx + 6) * Math.ceil(5 * rz + 6) +
        2400) *
        16,
    );
    const half = new Uint16Array(buf.buffer);
    const scale = (v) =>
      Math.max(
        1,
        Math.min(255, Math.round((Math.log(v) + 12) * (254 / 21) + 1)),
      );
    let i = 0;
    const mark = (a, b, c, sx, sy, sz, angle, tone, value) => {
      const j = i++ * 16;
      buf[j] = Math.round(tone[0] * value);
      buf[j + 1] = Math.round(tone[1] * value);
      buf[j + 2] = Math.round(tone[2] * value);
      buf[j + 3] = 246;
      half[j / 2 + 2] = DataUtils.toHalfFloat(x + a - origin[0]);
      half[j / 2 + 3] = DataUtils.toHalfFloat(y + b - origin[1]);
      half[j / 2 + 4] = DataUtils.toHalfFloat(z + c - origin[2]);
      buf[j + 10] = 128;
      buf[j + 11] = 255;
      buf[j + 12] = scale(sx);
      buf[j + 13] = scale(sy);
      buf[j + 14] = scale(sz);
      buf[j + 15] = Math.round(((2 - angle / Math.PI) % 1) * 255);
    };
    const stone = [101, 98, 67],
      earth = [125, 99, 58],
      shadow = [62, 62, 42],
      beam = [71, 53, 35];
    // Bonded cap, slightly recessed into the lower wall.
    for (let j = -Math.ceil(rx / 0.52); j <= Math.ceil(rx / 0.52); j++)
      for (let k = -Math.ceil(rz / 0.52); k <= Math.ceil(rz / 0.52); k++) {
        const edge =
          Math.abs(j * 0.52) > rx - 0.1 || Math.abs(k * 0.52) > rz - 0.1;
        mark(
          j * 0.52,
          -0.06,
          k * 0.52,
          0.43,
          0.36,
          0.43,
          0,
          wood ? beam : edge ? shadow : stone,
          0.87 + 0.23 * rand(),
        );
      }
    if (wood) {
      const posts = Math.max(2, Math.ceil(rx / 3));
      for (let j = -posts; j <= posts; j++)
        for (const k of [-1, 1]) {
          const a = (rx * 0.9 * j) / posts,
            c = k * rz * 0.85;
          for (let n = 0; n <= levels; n++)
            mark(
              a,
              (-n * H) / levels,
              c,
              0.25,
              0.52,
              0.25,
              0,
              beam,
              0.7 + 0.25 * rand(),
            );
          mark(a, -0.64, c, 0.42, 0.16, 0.42, 0, shadow, 1.15);
        }
      mark(0, -H, 0, 0.38, 0.34, 0.38, 0, shadow, 0.82);
    } else {
      // The ledge meets an actual rock sample at its lower end. Break
      // the contour into folded ribs without altering the registered roof.
      const phase = rand() * tau;
      for (let j = 0; j <= levels; j++) {
        const t = j / levels,
          u = Math.min(1, t * H * 0.55);
        const toe = tall ? Math.max(0, (t - 0.62) / 0.38) : 0;
        const a =
          1 +
          Math.min(tall ? 2.55 : 0.69, H / 18) * t * (0.28 + 0.72 * t) +
          toe * 0.33;
        mark(
          dx * t,
          -H * t,
          dz * t,
          Math.max(0.6, 0.42 * rx * a),
          0.61,
          Math.max(0.6, 0.42 * rz * a),
          0,
          shadow,
          0.9,
        );
        for (let k = 0; k < count; k++) {
          const angle = (tau * (k + 0.27 * rand())) / count;
          const q = Math.cos(angle),
            v = Math.sin(angle);
          const fold =
            Math.sin(5 * angle + phase + t * 1.4) +
            0.55 * Math.cos(9 * angle - t * 3);
          const w = 1 / Math.pow(q ** 6 + v ** 6, 1 / 6);
          const rib =
            (1 - u) * w +
            u *
              (0.98 +
                0.12 * fold +
                0.055 * Math.cos(17 * angle + 4 * t) +
                0.17 * (w - 1));
          const flare = tall
            ? 0.27 * Math.sin(3 * angle + phase + 0.74 * t) +
              0.18 * Math.cos(2 * angle + 1.6 * t)
            : 0;
          const r = a * rib * (1 + flare * t);
          const sink = tall
            ? Math.max(0, t - 0.69) * H * 0.98 * (1 + 0.22 * fold)
            : 0;
          const tint = fold + 0.95 * Math.sin(2 * angle + 3 * t + phase) - t;
          const tone =
            j < 2
              ? j === 0
                ? shadow
                : stone
              : tint > 0.6
                ? [63, 97, 80]
                : tint > -0.5
                  ? [85, 102, 72]
                  : earth;
          mark(
            dx * t + rx * q * r,
            -H * t + 0.12 * rand() - sink,
            dz * t + rz * v * r,
            0.64 * a,
            0.58 + 0.21 * u + toe * 0.34,
            0.53 + 0.25 * u,
            angle + Math.PI / 2,
            tone,
            0.83 +
              0.2 * rand() +
              0.09 * fold +
              0.09 * Math.sin(0.84 * j + 2 * fold),
          );
        }
      }
    }
    if (i * 16 > buf.length) throw Error("Footing capacity " + id);
    total += i;
    parts.push(buf.subarray(0, i * 16));
  }
  return { total, parts };
}
