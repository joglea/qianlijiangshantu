import { setPackedSplat } from "@sparkjsdev/spark";
import falls from "./falls.json";
import profiles from "./cascade20.json";

// Each tile carries its own effects in the same sorted Spark accumulator.
// No extra draw pass, per-frame geometry rebuild, or independent clock.
export const streams = [];
export const landings = [];
export const effectStart = 65100;
export const stride = 8;
const byTile = new Map();
const tau = Math.PI * 2;
for (const [key, rows] of Object.entries(falls)) {
  const tile = [];
  byTile.set(key, tile);
  for (const [start, , id] of rows) {
    const profile = profiles[id];
    const stream = streams.push(profile) - 1;
    let lip = 0;
    for (const [
      x,
      y,
      z,
      width,
      lift,
      mist,
      level,
      lane,
      terminal,
    ] of profile.pools) {
      const pool = {
        lip: profile.lips[lip++],
        index: landings.length,
        stream,
        start,
        x,
        y,
        z,
        width,
        lift,
        mist,
        level,
        lane,
        terminal,
      };
      tile.push(pool);
      landings.push(pool);
    }
  }
}
if (effectStart + landings.length * stride > 65531)
  throw Error("Cascade IDs overlap terrain");
export const perPool = 384;

export function addCascades(key, origin, packed) {
  const pools = byTile.get(key);
  if (!pools) return;
  const total = packed.total + pools.length * perPool;
  const bytes = new Uint8Array(Math.ceil(total / 2048) * 2048 * 16);
  bytes.set(packed.bytes.subarray(0, packed.total * 16));
  const words = new Uint32Array(bytes.buffer);
  const spans = [];
  let next = packed.total;
  for (const pool of pools) {
    const { index, x, y, z, width: w, lift, mist, terminal } = pool;
    let seed = 1137 + Math.imul(811, index);
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const scale = Math.min(1.45, 0.63 + 0.14 * w);
    const write = (a, b, c, rx, ry, rz, yaw, opacity, tone) => {
      const light = 0.92 + 0.14 * rnd();
      setPackedSplat(
        words,
        next++,
        x - origin[0] + a,
        y - origin[1] + b,
        z - origin[2] + c,
        rx,
        ry,
        rz,
        0,
        Math.sin(yaw * 0.5),
        0,
        Math.cos(yaw * 0.5),
        opacity,
        tone[0] * light,
        tone[1] * light,
        tone[2] * light,
      );
    };
    const jade = [0.24, 0.37, 0.32],
      poolInk = [0.32, 0.44, 0.37],
      silk = [0.86, 0.81, 0.63],
      foam = [0.83, 0.82, 0.68],
      air = [0.75, 0.79, 0.68];
    const mark = (kind, n, fn) => {
      const first = next;
      for (let i = 0; i < n; i++) fn(i);
      spans.push([
        first,
        next,
        effectStart + index * stride + kind,
        pool.start,
      ]);
    };
    // A broken oval of dark water beneath the spray. Ledges only carry
    // a shallow, close-fitting wet lip, not a separate lake.
    mark(0, 32, () => {
      const a = rnd() * tau,
        r = Math.sqrt(rnd());
      write(
        0.98 * w * r * Math.cos(a),
        -0.11 - 0.12 * rnd(),
        0.17 * w + 0.55 * w * r * Math.sin(a),
        w * (0.23 + 0.18 * rnd()),
        0.053 * scale,
        0.18 * w,
        0.26 * rnd() - 0.13,
        terminal ? 0.16 : 0.12,
        rnd() < 0.52 ? jade : poolInk,
      );
    });
    // Spray origins follow the width of the active stream.
    mark(1, 64, () => {
      const u = rnd() * 2 - 1;
      write(
        0.86 * w * u,
        0.02 + 0.12 * rnd(),
        0.65 * scale * rnd(),
        scale * (0.034 + 0.046 * rnd()),
        scale * (0.06 + 0.089 * rnd()),
        0.053 * scale,
        0,
        0.42 + 0.43 * rnd(),
        rnd() < 0.56 ? silk : foam,
      );
    });
    mark(2, 16, () => {
      write(
        (rnd() - 0.5) * 1.94 * w,
        0.18 * lift * rnd(),
        (0.1 + 0.74 * rnd()) * scale,
        scale * (0.44 + rnd() * 0.93),
        lift * (0.21 + 0.25 * rnd()),
        scale * (0.44 + rnd() * 0.74),
        rnd(),
        (0.125 + 0.098 * rnd()) * mist,
        air,
      );
    });
    // Oriented tangents form broken elliptical ripples on the XZ plane.
    for (let ring = 0; ring < 2; ring++) {
      mark(3 + ring, 56, (i) => {
        const a = (tau * (i + ring * 0.44)) / 56,
          cs = Math.cos(a),
          sn = Math.sin(a);
        const radius =
          w * (1 + 0.044 * Math.sin(a * 5 + index) + 0.014 * Math.cos(a * 9));
        const fade = Math.max(
          0.025,
          0.4 + 0.3 * Math.sin(a * 3 + index) + 0.36 * Math.cos(a * 7 + ring),
        );
        write(
          radius * cs,
          0.018 + ring * 0.022,
          0.67 * radius * sn,
          radius * 0.076,
          0.027 * scale,
          scale * (0.039 + 0.028 * rnd()),
          -Math.atan2(0.67 * cs, -sn),
          (terminal ? 0.48 : 0.05) *
            fade *
            Math.max(0.03, Math.min(1, 0.46 + sn)),
          ring ? foam : silk,
        );
      });
    }
    mark(5, 32, () => {
      write(
        (rnd() - 0.5) * 1.98 * w,
        0.028 + 0.18 * rnd(),
        scale * (0.11 + 0.74 * rnd()),
        scale * (0.13 + 0.26 * rnd()),
        scale * (0.053 + 0.087 * rnd()),
        0.112 * scale,
        rnd() * 0.7 - 0.35,
        (terminal ? 0.81 : 0.38) * (0.31 + 0.36 * rnd()),
        rnd() < 0.5 ? silk : foam,
      );
    });
    // On terraced cascades the scroll shows wet stone behind the veil.
    // Shape the convex lip with a dark undercut and short blue-green dabs.
    // Bind both ends to measured strands, not a horizontal screen plane.
    const { stops } = streams[pool.stream];
    const span = stops[pool.level] - y;
    const shoulder = pool.level > 0;
    const [sx, sz] = pool.lip;
    const side = pool.lane % 2 ? -1 : 1;
    mark(6, 128, (i) => {
      const u = 2 * rnd() - 1,
        v = ((i % 16) + rnd()) / 16;
      const abut = Math.abs(u);
      const rough =
        0.54 * Math.cos(7 * u + index) + 0.35 * Math.cos(4 * v + index);
      const face = (shoulder ? 0.43 : 0.24) * v * (1 - 0.47 * abut);
      const edge = abut ** 2;
      const dz = Math.min(1, face * 1.65);
      const out = sz + (z - sz) * (1 - (1 - dz) ** 3);
      const tone = 1.01 + 0.12 * edge + 0.15 * rough - 0.17 * v;
      const ink = i % 11 === 0;
      const tint = ink
        ? [0.2, 0.27, 0.19]
        : abut > 0.62
          ? [0.36, 0.439, 0.354]
          : [0.33, 0.37, 0.286];
      write(
        sx - x + u * w * (1.63 - 0.28 * v) + side * 0.49 * rough,
        span * (1 - face) -
          0.29 * scale +
          (0.57 * rough - 0.51 * edge + side * u * 0.35) * scale,
        out - z - scale * (1.43 + 0.67 * rnd() - 0.38 * rough - 0.45 * edge),
        w * (ink ? 0.063 : 0.112 + 0.077 * rnd()),
        Math.max(0.12, span * (shoulder ? 0.062 : 0.026)) * (ink ? 0.77 : 1),
        scale * (0.42 + 0.37 * rnd()),
        0.36 * rough,
        (shoulder ? 0.47 : 0.22) * Math.min(1, (1 - v) * 2.3),
        tint.map((c) => c * tone),
      );
    });
  }
  if (next !== total) throw Error("Cascade range");
  packed.bytes = bytes;
  packed.total = total;
  return spans;
}
