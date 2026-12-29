import { setPackedSplat } from "@sparkjsdev/spark";
import falls from "./falls.json";
import profiles from "./cascade20.json";
import { traceChannels } from "./watercourse";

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
    const channels = traceChannels(id, profile);
    const stream = streams.push({ ...profile, channels, id }) - 1;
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
      const curve = channels[lane];
      const [lx, lz] = profile.lips[lip++];
      const pool = {
        lip: [lx + curve.x[level], lz + curve.z[level]],
        index: landings.length,
        stream,
        start,
        x: x + curve.x[level + 1],
        y: curve.heights[level + 1],
        z: z + curve.z[level + 1],
        width: width * (0.4 + 0.6 * curve.width),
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
export const perPool = 384 + 384;
const buttress = (pool) =>
  streams[pool.stream].id === "V-0304" && pool.lane === 0;
export const bankMarks = 5 * 32 * 48;

export function addCascades(key, origin, packed) {
  const pools = byTile.get(key);
  if (!pools) return;
  const total =
    packed.total +
    pools.length * perPool +
    pools.filter(buttress).length * bankMarks;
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
    const write = (a, b, c, rx, ry, rz, yaw, opacity, tone, roll = 0) => {
      const light = 0.92 + 0.14 * rnd();
      const sy = Math.sin(yaw * 0.5),
        cy = Math.cos(yaw * 0.5),
        sr = Math.sin(roll * 0.5),
        cr = Math.cos(roll * 0.5);
      setPackedSplat(
        words,
        next++,
        x - origin[0] + a,
        y - origin[1] + b,
        z - origin[2] + c,
        rx,
        ry,
        rz,
        sy * sr,
        sy * cr,
        cy * sr,
        cy * cr,
        opacity,
        tone[0] * light,
        tone[1] * light,
        tone[2] * light,
      );
    };
    const jade = [0.225, 0.322, 0.27],
      poolInk = [0.33, 0.384, 0.281],
      silk = [0.79, 0.724, 0.524],
      foam = [0.72, 0.702, 0.528],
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
    const current = Math.sin(index * 4.7);
    mark(0, 32, () => {
      const a = rnd() * tau,
        r = Math.sqrt(rnd());
      write(
        w * r * (1.23 * Math.cos(a) + current * 0.39 * Math.sin(a)),
        -0.11 - 0.12 * rnd(),
        w * (0.24 + 0.64 * r * Math.sin(a)),
        w * (0.29 + 0.27 * rnd()),
        0.053 * scale,
        0.18 * w,
        0.26 * rnd() - 0.13,
        terminal ? 0.3 : 0.14,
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
          w *
          (1 +
            0.11 * Math.sin(a * 3 + index) +
            0.046 * Math.cos(a * 6 + ring) +
            0.078 * current * cs);
        const fade = Math.max(
          0.025,
          0.4 + 0.3 * Math.sin(a * 3 + index) + 0.36 * Math.cos(a * 7 + ring),
        );
        write(
          radius * (cs + 0.19 * current * sn),
          0.018 + ring * 0.022,
          (0.49 + 0.12 * current) * radius * sn,
          radius * (ring ? 0.064 : 0.093),
          0.027 * scale,
          scale * (0.039 + 0.028 * rnd()),
          -Math.atan2(0.67 * cs, -sn),
          (terminal ? 0.34 : 0.025) *
            fade *
            Math.max(0.03, Math.min(1, 0.46 + sn)),
          ring && sn < 0.35 ? jade : silk,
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
    const curve = streams[pool.stream].channels[pool.lane];
    const span = curve.heights[pool.level] - y;
    const shoulder = pool.level > 0;
    const [sx, sz] = pool.lip;
    const side = Math.sign(curve.bow) * (pool.lane % 2 ? -1 : 1);
    mark(6, 512 + (buttress(pool) ? bankMarks : 0), (i) => {
      if (i >= 128) {
        // Recessed wet wall and a bank of interlocking spurs in the
        // narrow ravine. Each lobe has its own depth, strata and crest.
        const bank = i >= 512;
        const t = bank ? i - 512 : i - 128;
        const columns = bank ? 32 : 16,
          rows = bank ? 48 : 24;
        const lobe = Math.floor(t / (columns * rows));
        const u = (((t % columns) + rnd()) * 2) / columns - 1;
        const v = ((Math.floor(t / columns) % rows) + rnd()) / rows;
        const swing = Math.sin(4.8 * v + index + 0.4 * lobe);
        const fracture = bank
          ? 0.58 * Math.sin(15 * u + 18 * v + index) +
            0.36 * Math.cos(31 * v + 8 * u + lobe)
          : 0;
        const seam = Math.sin(11 * u + 2.4 * swing + index + lobe + fracture);
        const dip = Math.cos(7 * v + 2.6 * u + 0.7 * index);
        const flank = 1 - u * u;
        const height = bank
          ? span * (0.62 + 0.17 * Math.sin(lobe * 2.5 + 1))
          : span;
        const half = bank ? 9.4 + 2.6 * lobe : w * (1.02 + 0.19 * swing);
        const top = bank
          ? span + [3.5, -6.5, -15, -24, 7][lobe]
          : span - 0.11 * w;
        const along = bank
          ? u * half + 2.4 * swing - 11.3 - 7 * lobe
          : (sx - x) * (1 - v) + half * (u + 0.17 * swing);
        const depth = bank
          ? -6 +
            flank * (7.7 + lobe * 2.7) +
            2.5 * dip +
            seam * 1.3 +
            0.44 * Math.sin(38 * u + 6 * v)
          : (sz - z) * (1 - v) ** 3 -
            0.48 * w -
            1.1 +
            w * (0.14 * dip + 0.062 * seam - 0.31 * u * u);
        const edge = bank ? seam < -0.84 && fracture > 0.05 : seam < -0.67;
        const shade =
          0.84 +
          0.14 * flank +
          0.12 * dip +
          0.084 * seam +
          0.14 * rnd() -
          0.12 * v;
        const patina = bank
          ? 0.51 * Math.sin(v * 5 - lobe * 2.3 + u) +
            0.43 * dip +
            0.41 * fracture
          : dip;
        const tone = edge
          ? [0.156, 0.187, 0.12]
          : patina > 0.32
            ? [0.203, 0.324, 0.337]
            : patina < -0.2
              ? [0.368, 0.311, 0.177]
              : [0.303, 0.351, 0.242];
        write(
          along,
          top -
            height * v +
            (0.116 * flank + 0.021 * seam + 0.035 * dip - 0.063) * height,
          depth,
          half * (edge ? 0.052 : 0.098) * (bank ? 0.48 : 1),
          height * (0.033 + 0.021 * rnd()) * (bank ? 0.49 : 1),
          half * (0.109 + 0.088 * rnd()) * (bank ? 0.53 : 1),
          0.64 * u,
          (bank
            ? 0.87 * Math.min(1, Math.max(0, (-along - 2.3) / 2.7))
            : 0.64) *
            Math.min(1, (1 - v) * 6) *
            Math.min(1, flank * 3.7),
          tone.map(
            (c, axis) =>
              (bank ? 0.66 * c + 0.34 * [0.313, 0.361, 0.273][axis] : c) *
              shade *
              (bank ? 1.06 + 0.15 * Math.sin(31 * u + 8 * swing + dip) : 1),
          ),
          0.28 * swing + 0.2 * u,
        );
        return;
      }
      // An asymmetric outcrop interrupts the lip. Stagger dark seams
      // between three overlapping masses, with a mineral-blue crown.
      if (i < 64) {
        const row = Math.floor(i / 8),
          col = i % 8;
        const u = (col + 0.34 * rnd()) / 7,
          v = (row + 0.37 * rnd()) / 7;
        const arch = Math.sin(2.88 * u + 0.13);
        const seam = row === 5 || (row === 2 && col > 3);
        const rock = seam
          ? [0.104, 0.149, 0.116]
          : row < 3
            ? [0.197, 0.328, 0.393]
            : [0.232, 0.282, 0.209];
        const lift = (shoulder ? 0.43 : 0.27) * Math.min(w, span * 0.4);
        const light =
          0.93 + 0.23 * arch - 0.28 * v + 0.09 * Math.sin(8 * u + index);
        write(
          sx - x + side * w * (0.58 + u * 1.36 - 0.32 * v + 0.14 * current),
          span -
            lift * 0.45 +
            lift * (arch - 2.48 * v + 0.38 * u + 0.18 * rnd()),
          sz - z + w * (0.31 * arch - 0.12 + 0.24 * v + 0.14 * rnd()),
          w * (0.138 + 0.077 * rnd()),
          lift * (seam ? 0.083 : 0.246),
          w * (0.19 + 0.14 * rnd()),
          0.21 * side - 0.32 * u,
          (0.75 - 0.24 * v) * Math.min(1, arch + 0.17),
          rock.map((t) => t * light),
        );
        return;
      }
      const u = 2 * rnd() - 1,
        v = ((i % 16) + rnd()) / 16;
      const abut = Math.abs(u);
      const rough =
        0.54 * Math.cos(7 * u + index) + 0.35 * Math.cos(4 * v + index);
      const face = (shoulder ? 0.49 : 0.26) * v * (1 - 0.47 * abut);
      const edge = abut ** 2;
      const dz = Math.min(1, face * 1.65);
      const out = sz + (z - sz) * (1 - (1 - dz) ** 3);
      const tone = 0.94 + 0.14 * edge + 0.19 * rough - 0.24 * v;
      const ink = i % 11 === 0 || v > 0.71;
      const tint = ink
        ? [0.161, 0.212, 0.17]
        : abut > 0.62
          ? [0.236, 0.373, 0.381]
          : [0.273, 0.294, 0.199];
      write(
        sx -
          x +
          u * w * (1.54 - 0.28 * v) +
          side * w * (0.45 + 0.16 * rough) +
          (x - sx) * face,
        span * (1 - face) -
          0.29 * scale +
          (0.57 * rough - 0.51 * edge + side * u * 0.35) * scale,
        out - z - scale * (1.43 + 0.67 * rnd() - 0.38 * rough - 0.45 * edge),
        w * (ink ? 0.063 : 0.112 + 0.077 * rnd()),
        Math.max(0.12, span * (shoulder ? 0.069 : 0.029)) * (ink ? 0.77 : 1),
        scale * (0.42 + 0.37 * rnd()),
        0.36 * rough,
        (shoulder ? 0.73 : 0.39) * Math.min(1, (1 - v) * 2.3),
        tint.map((c) => c * tone),
      );
    });
  }
  if (next !== total) throw Error("Cascade range");
  packed.bytes = bytes;
  packed.total = total;
  return spans;
}
