// Refine the measured beam, plank and leaf frames in object coordinates.
// Renderable output uses the same PackedSplats format as the full scene.
import { DataUtils, Quaternion, Vector3 } from "three";
const { cos, sin, PI, round, min, max, abs, hypot, exp } = Math;
const scale = Array.from({ length: 256 }, (_, i) =>
  exp(((i - 1) * 21) / 254 - 12),
);
const sigma = (v) =>
  max(1, min(255, round(((Math.log(max(v, 0.00016)) + 12) * 254) / 21 + 1)));
const rgb = (v) => max(0, min(255, round(v)));
const V = (x, y, z) => new Vector3(x, y, z),
  X = V(1, 0, 0);
const half = DataUtils.toHalfFloat,
  value = DataUtils.fromHalfFloat;
const sgn = (x) => (x < 0 ? -1 : 1);
export function refine({
  data,
  entry,
  origin,
  budget = entry[0][0] === "T" ? 208000 : 310000,
}) {
  const [id, offset, n, x, y, z, w, h, d, actor, roof, holes, ship] = entry;
  const tree = id[0] === "T",
    hull = id[0] === "B";
  const out = new Uint8Array(Math.ceil(budget / 2048) * 32768),
    bits = new Uint16Array(out.buffer);
  const source = new Uint16Array(data.buffer, data.byteOffset, n * 8);
  let count = 0,
    tiles = 0,
    leaves = 0,
    strokes = 0,
    planks = 0;
  const quaternion = new Quaternion(),
    axis = V(0, 0, 0);
  let rx = 0,
    ry = 0,
    angle = 0;
  function rotation(q) {
    const sign = q.w < 0 ? -1 : 1;
    const norm = sign / max(1e-10, abs(q.x) + abs(q.y) + abs(q.z));
    const a = q.x * norm,
      b = q.y * norm;
    rx = round(127.5 * (1 + (q.z * sign < 0 ? (1 - abs(b)) * sgn(a) : a)));
    ry = round(127.5 * (1 + (q.z * sign < 0 ? (1 - abs(a)) * sgn(b) : b)));
    angle = round((Math.acos(min(1, abs(q.w))) * 510) / PI);
  }
  function add(px, py, pz, u, v, t, r, g, b, alpha) {
    if (count >= budget) return;
    const i = count++ * 16;
    out[i] = rgb(r);
    out[i + 1] = rgb(g);
    out[i + 2] = rgb(b);
    out[i + 3] = alpha;
    bits[i / 2 + 2] = half(px);
    bits[i / 2 + 3] = half(py);
    bits[i / 2 + 4] = half(pz);
    out[i + 10] = rx;
    out[i + 11] = ry;
    out[i + 12] = sigma(u);
    out[i + 13] = sigma(v);
    out[i + 14] = sigma(t);
    out[i + 15] = angle;
  }
  function line(a, b, size, luma, tone, thick = 1) {
    const len = axis.subVectors(b, a).length();
    if (len < 0.0001) return;
    rotation(quaternion.setFromUnitVectors(X, axis.normalize()));
    add(
      (a.x + b.x) * 0.5,
      (a.y + b.y) * 0.5,
      (a.z + b.z) * 0.5,
      len * 0.655,
      size,
      size * thick,
      luma * tone[0],
      luma * tone[1],
      luma * tone[2],
      248,
    );
  }
  if (roof) {
    // Four curved planes. Work from the eave centres measured on the
    // built structure. Each tubular cover tile has a separate closed end.
    const [cx, cy, cz, W, D, rise, yaw] = roof;
    const ca = cos(yaw),
      sa = sin(yaw);
    const local = (i, j, k) =>
      V(cx - x + ca * i - sa * k, cy - y + j, cz - z + sa * i + ca * k);
    const blue = [62, 61, 51],
      ochre = [150, 117, 71];
    const density = min(1, Math.sqrt(109 / (W * D * 4)));
    for (let face = 0; face < 2; face++)
      for (const sign of [-1, 1]) {
        const span = face ? D : W;
        const N = Math.floor((2 * span) / 0.18);
        const pitch = (2 * span) / N;
        function at(u, t, dy = 0, off = 0) {
          const a = W * (0.59 + t * 0.41),
            b = t * D;
          const h = rise * ((1 - t) ** 1.53 + 0.19 * t * t * u ** 4);
          return local(
            face ? sign * (a + off) : a * u,
            h + dy,
            face ? b * u : sign * (b + off),
          );
        }
        const runs = max(
          32,
          Math.ceil(12 * density * hypot(face ? 0.41 * W : D, rise)),
        );
        const across = max(2, Math.floor(4 * density));
        const seams = max(5, round(hypot(face ? 0.41 * W : D, rise) / 0.45));
        for (let i = 0; i <= N * across; i++) {
          const s = i / across,
            u = (2 * s) / N - 1,
            roll = cos(PI * 0.5 * s);
          const lip = max(0, roll) ** 2;
          const col =
            (1 + 0.087 * cos(s * 1.72) + 0.043 * sin(s * 2.1)) *
            (face ? 0.93 : 1);
          let last;
          for (let j = 0; j <= runs; j++) {
            const t = j / runs;
            const seam = t * seams + 0.017 * sin(s * 1.13);
            const f = seam - Math.floor(seam);
            const height =
              0.142 + lip * 0.149 + 0.051 * f + 0.014 * cos(PI * s);
            const p = at(u, t, height);
            const dark =
              f < (seams / runs) * 0.65
                ? 0.58
                : f > 1 - (seams / runs) * 0.65
                  ? 1.35
                  : 1;
            const tone =
              col *
              (0.92 + 0.28 * lip + 0.15 * sin(PI * 0.5 * s)) *
              dark *
              (1 + 0.039 * sin(17 * s + j));
            if (last && (!face || t > 0.046)) {
              const radius = max(
                0.012,
                (pitch / across) * (face ? t : 0.59 + 0.41 * t) * 0.72,
              );
              line(last, p, radius, tone, blue, 0.63);
            }
            if (j && s % 4 === 0) {
              const edge = at(u, t, height + 0.021);
              const prev = at(u, (j - 1) / runs, height + 0.02);
              line(prev, edge, 0.0165, dark * (1.63 - 0.39 * t), blue);
              // A narrow broken kiln edge catches light beside each raised
              // tile. Its opposite side remains an ink-dark undercut.
              for (const side of [-1, 1]) {
                const du = (side * 0.84) / N;
                if (abs(u + du) > 1 || (face && t < 0.12)) continue;
                const lift = height - 0.04 + 0.005 * sin(j * 0.6 + s);
                line(
                  at(u + du, (j - 1) / runs, lift),
                  at(u + du, t, lift + 0.004),
                  0.009,
                  dark * (side > 0 ? 1.43 : 0.53),
                  blue,
                  0.78,
                );
              }
            }
            last = p;
          }
        }
        // Closed timber fascia beneath the pans and split brush accents on
        // its upper and lower edges. Follow the actual kicked-up corners.
        const beams = 2 * N;
        const wood = [111, 76, 45];
        for (let j = 0; j < beams; j++) {
          const u = (j * 2) / beams - 1,
            v = ((j + 1) * 2) / beams - 1;
          for (let band = 0; band < 12; band++) {
            const dy = -0.065 - 0.045 * band;
            const ext = 0.181 + 0.024 * cos(band * 0.96);
            line(
              at(u, 1, dy, ext),
              at(v, 1, dy, ext),
              0.032,
              (band === 4 || band === 10 ? 0.52 : band === 3 ? 1.32 : 0.86) +
                0.082 * sin(j * 0.24 + band * 2),
              wood,
            );
          }
          for (let k = 0; k < 3; k++) {
            const top = -0.091 - k * 0.168;
            const h = (f) => top + 0.012 * sin(27 * f + sin(k + f * 26));
            line(
              at(u, 1, h(u), 0.218),
              at(v, 1, h(v), 0.218),
              0.007,
              k === 0 ? 1.02 : 0.79,
              ochre,
            );
          }
        }
        // Ink hems on successive, overlapping courses of baked clay.
        for (let j = 1; j <= seams; j++) {
          const t = j / seams;
          const edge = (i, lift) => {
            const s = (i * N) / (beams * 2),
              roll = max(0, cos(PI * 0.5 * s)) ** 2;
            return at(
              i / beams - 1,
              t,
              0.198 + 0.14 * roll + 0.017 * cos(PI * s) + lift,
              0.003,
            );
          };
          for (let i = 0; i < 2 * beams; i++) {
            line(edge(i, 0), edge(i + 1, 0), 0.014, 0.49, blue);
            line(
              edge(i, 0.017),
              edge(i + 1, 0.017),
              0.009,
              1.36 + 0.15 * cos(i + j),
              blue,
            );
          }
        }
        for (let i = 0; i <= N; i += 4) {
          const u = (2 * i) / N - 1;
          const rim = (phi, r, ext) =>
            at(u + (r * cos(phi)) / span, 1, r * sin(phi), ext);
          for (let k = 0; k < 36; k++) {
            const a = (PI * k) / 18,
              b = a + PI / 18;
            const tone =
              0.87 + 0.21 * sin(a) - 0.14 * cos(a) + 0.07 * cos(6 * a);
            line(
              rim(a, 0.119, 0.374),
              rim(b, 0.119, 0.374),
              0.0058,
              tone * 0.53,
              blue,
            );
            line(
              rim(a, 0.096, 0.376),
              rim(b, 0.096, 0.376),
              0.0049,
              tone * 1.24,
              ochre,
            );
            // Fill the recessed end disk beneath the rim and radial lines.
            line(
              rim(a, 0.005, 0.357),
              rim(a, 0.067, 0.357),
              0.013,
              tone * 0.82,
              blue,
            );
            line(
              rim(a, 0.109, 0.356),
              rim(b, 0.109, 0.356),
              0.012,
              tone,
              ochre,
            );
            line(
              rim(a, 0.086, 0.359),
              rim(b, 0.086, 0.359),
              0.011,
              tone * 0.87,
              blue,
            );
            line(
              rim(a, 0.067, 0.363),
              rim(b, 0.067, 0.363),
              0.013,
              tone * 1.29,
              blue,
            );
            if (k % 4 === 0)
              line(
                rim(a, 0.031, 0.367),
                rim(a, 0.064, 0.367),
                0.0074,
                tone * 0.95,
                ochre,
              );
            line(
              rim(a, 0.115, 0.344),
              rim(a, 0.119, 0.061),
              0.026,
              0.83 + 0.18 * cos(a * 3),
              blue,
            );
          }
        }
      }
    tiles = count;
  }
  if (ship) {
    // Re-evaluate the fitted curved hull in its own local frame. The
    // original drawing uses the same family of sections for all 58 craft.
    const [cx, cy, cz, L, D, yaw] = ship;
    const ca = cos(yaw),
      sa = sin(yaw),
      u = L / 50;
    const wood = [134, 98, 54],
      ink = [51, 40, 29],
      light = [170, 137, 84];
    const rib = (t, k, side, off = 0, lift = 0) => {
      const a = L * t * 0.5,
        b =
          side *
          (D * 0.49 * (0.61 + 0.39 * k) * (1 - 0.94 * abs(t) ** 2.55) +
            off * u);
      const h = (-0.53 + 3.28 * k + 2.27 * t ** 4 + lift) * u;
      return V(cx - x + ca * a - sa * b, cy - y + h, cz - z + sa * a + ca * b);
    };
    const N = 296;
    for (const side of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const t = (i * 2) / N - 1,
          b = ((i + 1) * 2) / N - 1;
        for (let j = 0; j <= 26; j++) {
          const k = 0.09 + j * 0.037;
          const c =
            0.76 +
            k * 0.29 +
            0.066 * cos(19 * k + 0.38 * sin(t * 20)) +
            0.059 * sin(t * 23 + j) +
            0.06 * cos(t * 68 + j * 0.91);
          for (const d of [1, -1]) {
            line(
              rib(t, k, side, 0.156 * d),
              rib(b, k, side, 0.156 * d),
              0.081 * u,
              (d > 0 ? 1 : 0.85) * c,
              wood,
            );
          }
        }
        for (const k of [0.19, 0.36, 0.52, 0.68, 0.85, 1]) {
          const wave = (v) =>
            0.021 * sin(12 * v + 8 * k) + 0.011 * sin(48 * v + 11 * k);
          for (const d of [1, -1]) {
            if (d === 1 && sin(6.1 * k + t * 15) > -0.25) {
              const groove = (p) =>
                0.038 * sin(39 * p + 17 * k) + 0.014 * sin(78 * p);
              const grain = k - 0.052;
              line(
                rib(t, grain, side, 0.234, groove(t)),
                rib(b, grain, side, 0.234, groove(b)),
                0.012 * u,
                0.74,
                wood,
              );
              line(
                rib(t, grain, side, 0.236, groove(t) + 0.032),
                rib(b, grain, side, 0.236, groove(b) + 0.032),
                0.009 * u,
                0.92,
                light,
              );
            }
            line(
              rib(t, k, side, 0.215 * d),
              rib(b, k, side, 0.215 * d),
              u * 0.029,
              0.95,
              ink,
            );
            line(
              rib(t, k, side, 0.219 * d, 0.064),
              rib(b, k, side, 0.219 * d, 0.064),
              u * 0.018,
              0.96,
              light,
            );
            if (cos(i * 0.061 + 23 * k) > -0.44)
              line(
                rib(t, k + 0.082, side, 0.202 * d, wave(t)),
                rib(b, k + 0.082, side, 0.202 * d, wave(b)),
                0.017 * u,
                0.73,
                wood,
              );
          }
        }
        for (let j = 0; j <= 6; j++) {
          const v = (j - 3) * 0.071;
          const rise = 0.118 + 0.05 * cos(v * 6);
          line(
            rib(t, 1.07, side, v, rise),
            rib(b, 1.07, side, v, rise),
            0.054 * u,
            j === 2 ? 1.17 : j === 0 || j === 6 ? 0.51 : 0.93,
            wood,
          );
        }
      }
      for (let t = -0.84; t < 0.95; t += 0.098) {
        for (let j = 0; j < 18; j++) {
          const k = 0.06 + j * 0.057;
          for (const d of [-1, 1]) {
            line(
              rib(t, k, side, d * 0.235),
              rib(t, k + 0.057, side, d * 0.235),
              0.072 * u,
              0.66,
              wood,
            );
            line(
              rib(t + 0.0026, k, side, d * 0.252),
              rib(t + 0.0026, k + 0.057, side, d * 0.252),
              0.025 * u,
              0.9,
              light,
            );
          }
        }
        for (const level of [0.36, 0.68, 0.99]) {
          // Two short straps at the hull frame, in the curved rib basis.
          for (const drift of [-0.003, 0.003]) {
            line(
              rib(t + drift, level - 0.026, side, 0.281),
              rib(t + drift, level + 0.026, side, 0.281),
              0.016 * u,
              0.86,
              ink,
            );
          }
          line(
            rib(t, level, side, 0.28),
            rib(t, level, side, 0.337),
            0.071 * u,
            1,
            ink,
          );
          line(
            rib(t, level, side, 0.337, 0.014),
            rib(t, level, side, 0.365, 0.014),
            0.034 * u,
            0.8,
            light,
          );
        }
      }
    }
    // Transverse deck boards with a recessed edge, seated on the frames.
    for (let j = 0; j < 104; j++) {
      const t = ((j - 51.5) * 1.87) / 104;
      const edgeA = rib(t, 0.47, 1, -0.02, 0.185),
        edgeB = rib(t, 0.47, -1, -0.02, 0.185);
      for (let k = 0; k < 17; k++) {
        const p = edgeA.clone().lerp(edgeB, k / 17),
          q = edgeA.clone().lerp(edgeB, (k + 1) / 17);
        line(
          p,
          q,
          0.32 * u,
          0.77 + 0.078 * cos(j * 2.81) + 0.035 * cos(k * 1.43),
          wood,
          0.29,
        );
        const move = V(ca * 0.203 * u, 0.085 * u, sa * 0.203 * u);
        line(p.add(move), q.add(move), 0.02 * u, 0.98, ink);
      }
    }
    planks = count;
  }
  // Subdivide along the encoded tangent. Thin shells meet the existing
  // core and keep the silhouette and motion of its parent, even end-on.
  const q = new Quaternion(),
    roll = new Quaternion(),
    orient = new Quaternion();
  const A = V(0, 0, 0),
    B = V(0, 0, 0),
    C = V(0, 0, 0);
  const usable = n - holes.reduce((sum, [a, b]) => sum + b - a, 0);
  const quota = (budget - count) / max(1, usable);
  // Distribute a bounded worker allocation over the entire stroke list
  // even on very large compound houses and heavily rigged boats.

  const stride = max(1, Math.ceil(5 / quota));
  const dx = origin[0] - x,
    dy = origin[1] - y,
    dz = origin[2] - z;
  for (let i = 0; i < n && count < budget; i++) {
    if (i % stride !== 0) continue;
    if (holes.some(([a, b]) => i >= a && i < b)) continue;
    const off = 16 * i;
    const length = scale[data[off + 12]],
      width = scale[data[off + 13]],
      thick = scale[data[off + 14]];
    const px = dx + value(source[i * 8 + 2]),
      py = dy + value(source[i * 8 + 3]),
      pz = dz + value(source[i * 8 + 4]);
    const r = data[off],
      g = data[off + 1],
      b = data[off + 2];
    const blade =
      tree && thick / width < 0.735 && g >= r * 0.85 && width > 0.005;
    if (width < 0.003 || length < 0.001) continue;
    if (roof && py + y > roof[1] + 0.05 && width > 0.062 && width < 0.142)
      continue;
    const u = data[off + 10] / 127.5 - 1,
      v = data[off + 11] / 127.5 - 1;
    const third = 1 - abs(u) - abs(v);
    axis
      .set(
        third < 0 ? (1 - abs(v)) * sgn(u) : u,
        third < 0 ? (1 - abs(u)) * sgn(v) : v,
        third,
      )
      .normalize();
    q.setFromAxisAngle(axis, (data[off + 15] * PI) / 255);
    A.set(1, 0, 0).applyQuaternion(q);
    B.set(0, 1, 0).applyQuaternion(q);
    C.set(0, 0, 1).applyQuaternion(q);
    const phase = 2.39 * i;
    if (blade && quota < 20) {
      // Large crowns already have thousands of short strokes. In that
      // case use a compact folded cross section for each measured blade.
      // Its two edges, central vein and reverse still have distinct depth.
      const pieces = quota >= 10 ? 2 : 1;
      rotation(q);
      for (let j = 0; j < pieces; j++) {
        const t = (j + 0.5) / pieces,
          along = length * (t - 0.5) * 1.7;
        for (const [lateral, high, sigmaY, light] of [
          [-0.73, 0.61, 0.365, 0.83],
          [0.73, 0.61, 0.365, 0.92],
          [0, 0.82, 0.42, 1.07],
          [0, 1.23, 0.135, 1.41],
          [0, -0.87, 0.716, 0.82],
        ]) {
          const across = width * lateral * (1.21 - 0.49 * t),
            up = thick * high;
          add(
            px + A.x * along + B.x * across + C.x * up,
            py + A.y * along + B.y * across + C.y * up,
            pz + A.z * along + B.z * across + C.z * up,
            (length * 1.066) / pieces,
            width * sigmaY,
            thick * 0.39,
            r * light,
            g * light,
            b * light,
            242,
          );
        }
      }
      leaves++;
      continue;
    }
    if (blade) {
      // Arched laminae with darker edges, midrib and underside. Use a
      // different taper on the narrower terminal segment of each leaf.
      const rows = quota >= 46 ? 4 : quota >= 30 ? 3 : 2;
      rotation(q);
      for (let j = 0; j < rows; j++) {
        const t = (j + 0.5) / rows,
          ax = length * (t - 0.5) * 1.9;
        const sweep = width * (1.03 - 0.53 * t + 0.078 * sin(phase));
        const ew = sweep * 0.326;
        for (const face of [-1, 1])
          for (let k = -2; k <= 2; k++) {
            const lateral = k * sweep * 0.51;
            const up =
              face * thick * (1.08 - 0.21 * abs(k)) +
              0.12 * width * sin(PI * t);
            const gain =
              (face > 0 ? 1.12 : 0.84) *
              (k === 0 ? 1.19 : abs(k) === 2 ? 0.77 : 1.03) *
              (1 + 0.057 * cos(4 * i + 2 * j + k));
            add(
              px + ax * A.x + lateral * B.x + up * C.x,
              py + ax * A.y + lateral * B.y + up * C.y,
              pz + ax * A.z + lateral * B.z + up * C.z,
              (length * 1.13) / rows,
              k === 0 ? ew * 0.66 : ew,
              thick * 0.32,
              r * gain,
              g * gain,
              b * gain,
              241,
            );
          }
      }
      if (quota >= 36) {
        // Follow the fold in the lamina. Small lateral veins turn towards
        // the tip, with a separate tapered midrib on the reverse face.
        const point = (t, k, f) =>
          V(px, py, pz)
            .addScaledVector(A, length * (t - 0.5) * 1.9)
            .addScaledVector(
              B,
              k * width * (1.03 - 0.53 * t + 0.078 * sin(phase)),
            )
            .addScaledVector(
              C,
              f * thick * (1.41 - 0.44 * abs(k)) + 0.12 * width * sin(PI * t),
            );
        const tone = [r, g, b];
        for (const f of [1, -1]) {
          line(
            point(0.045, 0, f),
            point(0.54, 0, f),
            width * 0.077,
            f > 0 ? 1.53 : 1.04,
            tone,
          );
          line(
            point(0.54, 0, f),
            point(0.98, 0, f),
            width * 0.049,
            f > 0 ? 1.35 : 0.95,
            tone,
          );
        }
        if (quota >= 38 && (rows < 4 || quota >= 48))
          for (const k of [-1, 1]) {
            for (const t of [0.19, 0.5])
              line(
                point(t, 0, 1),
                point(t + 0.24, k * 0.84, 1),
                width * 0.049,
                1.23,
                tone,
              );
          }
      }
      leaves++;
      continue;
    }
    const quality = quota >= 22 ? 10 : quota >= 10 ? 7 : 5;
    const rings = width < 0.013 ? min(5, quality) : quality;
    const runs =
      quota < 14
        ? 1
        : min(
            quota > 39 ? 4 : quota >= 30 ? 3 : 2,
            max(1, Math.ceil(length / (width * 1.97 + 0.024))),
          );
    const wide = tree ? 0.93 : hull ? 1.1 : 1.02;
    const ash = tree ? 0.156 : hull ? 0.13 : 0.11;
    const step = ((tree ? 1.56 : 1.69) * length) / runs;
    for (let k = 0; k < rings; k++) {
      const phi = (2 * PI * k) / rings;
      const cp = cos(phi),
        sp = sin(phi);
      const H = cp * width * wide,
        V = sp * thick * wide;
      const X0 = px + B.x * H + C.x * V,
        Y0 = py + B.y * H + C.y * V,
        Z0 = pz + B.z * H + C.z * V;
      const ny = B.y * cp + C.y * sp,
        nz = B.z * cp + C.z * sp;
      const gain =
        0.955 +
        0.149 * ny +
        0.082 * nz +
        ash * cos(phi * 3 + 0.5 * sin(phase)) -
        0.105 * (k === 1 || k === rings - 1);
      const breadth = hypot(width * sp, thick * cp);
      // Split bark along the original branch, leaving the ends tapered.
      if (tree && quota >= rings * runs + 6 && width > 0.016 && k % 3 === 1) {
        const wood = [r, g, b],
          a = new Vector3(X0, Y0, Z0)
            .addScaledVector(B, 0.21 * cp * width)
            .addScaledVector(C, 0.21 * sp * thick);
        const m = a.clone().addScaledVector(B, 0.085 * width * sin(phase));
        line(
          a.clone().addScaledVector(A, -length * 0.82),
          m,
          width * 0.067,
          0.53,
          wood,
        );
        line(
          m,
          a.clone().addScaledVector(A, length * 0.72),
          width * 0.053,
          0.64,
          wood,
        );
      }
      roll.setFromAxisAngle(X, phi + PI / 2);
      rotation(orient.multiplyQuaternions(q, roll));
      for (let j = 0; j < runs; j++) {
        const shift = step * (j + 0.5 - runs * 0.5);
        const ink = gain * (1 + 0.049 * sin(phase + k + j * 0.59));
        add(
          X0 + A.x * shift,
          Y0 + A.y * shift,
          Z0 + A.z * shift,
          step * 0.575,
          (breadth * 4.04) / rings,
          min(width, thick) * 0.219,
          r * ink,
          g * ink,
          b * ink,
          242,
        );
      }
    }
    strokes++;
  }
  if (!count) throw Error("Empty refinement " + id);
  return {
    id,
    actor,
    count,
    tiles,
    leaves,
    planks,
    strokes,
    buffer: out.buffer.slice(0, Math.ceil(count / 2048) * 32768),
  };
}
