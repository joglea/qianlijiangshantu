import * as T from "three";
import {
  random,
  S,
  C,
  row,
  height,
  depth,
  stream,
  waterLevel,
  channelWidth,
  clamp,
  smooth,
} from "./survey.js";

const tau = 2 * Math.PI,
  { sin, cos, abs, min, max, sqrt } = Math;
const ink = [41, 43, 32],
  wood = [76, 54, 31],
  bark = [59, 49, 31],
  lit = [162, 122, 66],
  tile = [72, 70, 49],
  ochre = [173, 137, 74],
  brick = [129, 100, 62],
  wall = [188, 155, 97],
  tea = [102, 112, 64],
  pine = [50, 82, 61];
const shift = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
const add = (p, d) => shift(p, ...d);
const tone = (a, k) => a.map((t) => k * t);
const between = (a, b, t) => a.map((s, j) => s + (b[j] - s) * t);
const at = (p, x, z) => [p[0] + x, p[1], p[2] + z];
function material(moving) {
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: `varying vec3 pigment,p;uniform float time;attribute float motion;
 void main(){
   pigment=color;p=position;
   vec3 q=position;
   ${moving ? "q.x+=motion*(sin(time*1.27+.108*p.z+.039*p.x)+.22*sin(.49*p.y+time*2.));q.z+=motion*.48*sin(time*1.16+.085*p.x);" : ""}
   gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
 }`,
    fragmentShader: `varying vec3 pigment,p;
 void main(){
   vec3 g=normalize(cross(dFdx(p),dFdy(p)));
   float shade=.86+.18*abs(g.y)+.06*abs(g.x);
   float strokes=sin(p.x*27.+p.z*16.+p.y*4.+1.7*sin(p.y*9.+p.z*4.));
   shade+=.046*strokes*(1.-smoothstep(.01,.16,length(fwidth(p))));
   gl_FragColor=vec4(pigment*shade,1.);
 }`,
  });
}
// Compact opaque triangles. Per-object ranges survive batching, including
// individual trunks, the buildings, figures, abutments and roof sections.
export class Brush {
  constructor(scene, moving = false) {
    this.scene = scene;
    this.mat = material(moving);
    this.ranges = [];
    this.reset();
  }
  reset() {
    this.xyz = [];
    this.colors = [];
    this.faces = [];
    this.wind = [];
    this.sway = 0;
    this.labels = [];
  }
  vertex(p, c) {
    if (this.pivot) {
      const [x, , z] = this.pivot,
        dx = p[0] - x,
        dz = p[2] - z;
      p = [
        x + dx * this.cos - dz * this.sin,
        p[1],
        z + dz * this.cos + dx * this.sin,
      ];
    }
    const i = this.xyz.length / 3;
    this.xyz.push(...p);
    this.colors.push(...c.map((v) => clamp(v / 255)));
    this.wind.push(this.sway);
    return i;
  }
  face(a, b, c, d, col) {
    let i = this.vertex(a, col);
    this.vertex(b, col);
    this.vertex(c, col);
    this.vertex(d, col);
    this.faces.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  beam(a, b, w, c, r = w, sides = 5) {
    let x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      l = Math.hypot(x, y, z);
    if (l < 0.0001) return;
    x /= l;
    y /= l;
    z /= l;
    const q = Math.hypot(x, z),
      u = q > 1e-5 ? [z / q, 0, -x / q] : [1, 0, 0],
      v = [y * u[2], z * u[0] - x * u[2], -y * u[0]];
    const start = this.xyz.length / 3;
    for (let i = 0; i < sides; i++) {
      let t = (i * tau) / sides,
        d = between([0, 0, 0], u, cos(t)),
        dir = add(d, tone(v, sin(t)));
      const col = tone(c, 0.92 + 0.21 * dir[1] + 0.14 * dir[0]);
      this.vertex(add(a, tone(dir, w)), col);
      this.vertex(add(b, tone(dir, r)), col);
      let j = start + 2 * i,
        k = start + 2 * ((i + 1) % sides);
      this.faces.push(j, k, k + 1, k + 1, j + 1, j);
      if (i > 0 && i < sides - 1)
        this.faces.push(start, k, j, start + 1, j + 1, k + 1);
    }
  }
  box(p, w, h, d, c) {
    const a = w / 2,
      b = d / 2,
      f = (i, j, k) => shift(p, i * a, j * h, k * b);
    for (let i of [-1, 1]) {
      this.face(
        f(-1, 0, i),
        f(1, 0, i),
        f(1, 1, i),
        f(-1, 1, i),
        tone(c, 0.98 + 0.03 * i),
      );
      this.face(
        f(i, 0, 1),
        f(i, 0, -1),
        f(i, 1, -1),
        f(i, 1, 1),
        tone(c, 0.85),
      );
    }
    for (let j of [0, 1])
      this.face(
        f(-1, j, -1),
        f(-1, j, 1),
        f(1, j, 1),
        f(1, j, -1),
        tone(c, j ? 1.05 : 0.6),
      );
  }
  stone(p, w, h, d, c, rand, detail = 6) {
    const start = this.xyz.length / 3,
      lean = rand() * 0.45 - 0.225;
    for (let k = 0; k < 4; k++) {
      const r = [0.001, 0.96, 0.77, 0.001][k],
        y = [-0.71, -0.29, 0.37, 0.74][k];
      for (let j = 0; j < detail; j++) {
        const a = (tau * j) / detail + 0.23 * k,
          s = r * (0.7 + rand() * 0.48);
        const q = shift(
          p,
          w * (s * sin(a) + y * lean),
          h * (y + r * (rand() - 0.5) * 0.29),
          d * s * cos(a),
        );
        this.vertex(q, tone(c, 0.79 + 0.18 * k + 0.2 * (rand() - 0.5)));
        if (k) {
          let a = start + k * detail + j,
            b = start + k * detail + ((j + 1) % detail);
          this.faces.push(a, b, b - detail, a, b - detail, a - detail);
        }
      }
    }
  }
  item(id, fn) {
    const first = this.faces.length;
    fn();
    const info = { id, start: first, count: this.faces.length - first };
    this.labels.push(info);
    this.ranges.push(info);
    if (this.xyz.length > 390000) this.flush();
  }
  flush() {
    if (!this.xyz.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute("motion", new T.Float32BufferAttribute(this.wind, 1));
    g.setIndex(this.faces);
    g.computeBoundingSphere();
    const body = new T.Mesh(g, this.mat);
    body.userData.items = this.labels;
    body.name = this.labels[0]?.id || "山林";
    this.scene.add(body);
    this.reset();
    return body;
  }
}
export function house(b, p, w, storeys, rng, detailed = false) {
  const h = w * 0.302,
    d = w * 0.56,
    ridge = w * 0.285,
    post = 0.015 * w;
  for (let j = 0; j < storeys; j++) {
    const y = p[1] + j * (h + ridge * 0.76),
      center = [p[0], y, p[2]];
    const k = j === 0 ? 1 : 0.76;
    b.box(center, w * k, h, d * k, wall);
    const u = w * k * 0.5,
      l = d * k * 0.5;
    for (const side of [-1, 1]) {
      const panel = (x, a, t) => shift(center, x, a, t * side);
      for (let x of [-0.98, -0.34, 0.34, 0.98]) {
        b.beam(panel(u * x, 0, l), panel(u * x, h, l), post, wood);
      }
      for (let x of [-0.66, 0, 0.66]) {
        const door = x === 0,
          v = door ? 0 : h * 0.32,
          span = u * 0.43;
        b.box(
          panel(x * u, v, l + 0.004 * w),
          span,
          h * 0.8 - v,
          0.016 * w,
          ink,
        );
        for (let i = -2; i <= 2; i++)
          b.beam(
            panel(x * u + span * i * 0.16, v, l + 0.019 * w),
            panel(x * u + span * i * 0.16, h * 0.81, l + 0.019 * w),
            0.005 * w,
            lit,
          );
        for (let a of [0.37, 0.72, 0.81])
          b.beam(
            panel(x * u - span * 0.5, h * a, l + 0.024 * w),
            panel(x * u + span * 0.5, h * a, l + 0.024 * w),
            w * 0.006,
            wood,
          );
      }
      for (let a of [0.06, 0.86, 0.97])
        b.beam(panel(-u, a * h, l), panel(u, a * h, l), 0.014 * w, wood);
      if (side === 1)
        for (const a of [-1, 1]) {
          const outer = (q, r) => shift(center, (u + post * 1.3) * a, q, r);
          const size = l * 0.43;
          b.box(
            shift(center, u * a, 0.37 * h, 0),
            0.02 * w,
            0.36 * h,
            2 * size,
            ink,
          );
          for (let n = -3; n <= 3; n++) {
            const y = (size * n) / 3;
            b.beam(outer(0.34 * h, y), outer(0.76 * h, y), 0.006 * w, lit);
          }
          for (let k of [0.32, 0.53, 0.75])
            b.beam(outer(k * h, -size), outer(k * h, size), 0.009 * w, wood);
          for (let k of [0.05, 0.98])
            b.beam(outer(k * h, -l), outer(k * h, l), post, wood);
          const wallPt = (q, r) => shift(center, u * a, q, r);
          b.beam(wallPt(0.87 * h, -l), wallPt(0.87 * h, l), post, wood);
          b.beam(wallPt(h, -l), wallPt(h + ridge, 0), post, wood);
          b.beam(wallPt(h + ridge, 0), wallPt(h, l), post, wood);
          b.face(
            wallPt(h, -l),
            wallPt(h + ridge, 0),
            wallPt(h, l),
            wallPt(0.9 * h, 0),
            tone(wall, 0.72),
          );
        }
      // Cambered eaves, separate convex tile courses, ridge and finials.
      const roof = (x, t) =>
        panel(
          (u + w * (0.035 + 0.146 * t)) * x,
          h +
            ridge * (1 - t) ** 1.73 +
            0.052 * w * Math.pow(abs(x), 5) * (0.6 + t),
          (l + 0.133 * w) * t,
        );
      let count = Math.ceil(w * 1.18);
      for (let i = 0; i < count; i++) {
        let a = (2 * i) / count - 1,
          q = (2 * (i + 1)) / count - 1;
        const roofInk = tone(tile, 0.74 + rng() * 0.4);
        for (let g = 0; g < 5; g++) {
          let m = g / 5,
            z = (g + 1) / 5;
          b.face(roof(a, m), roof(q, m), roof(q, z), roof(a, z), roofInk);
          b.beam(
            roof(a, m),
            roof(a, z),
            w * 0.006,
            tone(roofInk, 1.34),
            w * 0.006,
            4,
          );
        }
        if (detailed) {
          // Overlapping hip tiles, individual eave ends and beam brackets.
          for (let j = 1; j <= 8; j++) {
            const v = j / 8;
            b.beam(
              roof(a, v),
              roof(q, v),
              0.00285 * w,
              tone(roofInk, 0.62),
              0.003 * w,
              4,
            );
          }
          const end = roof((a + q) / 2, 1);
          b.beam(
            end,
            shift(end, 0, -0.004 * w, 0.012 * w * side),
            0.012 * w,
            tone(tile, 1.24),
            0.012 * w,
            8,
          );
          if (i % 4 === 0 && Math.abs(a) < 0.78) {
            const p = panel(u * a, h * 0.86, l);
            b.beam(
              p,
              shift(p, 0, h * 0.153, w * 0.098 * side),
              0.013 * w,
              wood,
              0.018 * w,
              6,
            );
            b.box(
              shift(p, 0, h * 0.09, 0.071 * w * side),
              0.05 * w,
              0.015 * w,
              0.095 * w,
              lit,
            );
          }
        }
        b.beam(roof(a, 1), roof(q, 1), w * 0.015, wood);
        b.beam(roof(a, 0), roof(q, 0), w * 0.019, tile);
      }
      for (let a of [-1, 1])
        b.beam(
          roof(a, 0),
          shift(roof(a, 0), a * 0.03 * w, 0.044 * w, 0),
          0.018 * w,
          ink,
          0.007 * w,
        );
    }
  }
}
export function figure(b, p, h, c) {
  const rng = random(31);
  const a = shift(p, 0, h * 0.21, 0),
    q = shift(p, 0, h * 0.74, 0);
  b.beam(p, q, 0.092 * h, ink, 0.09 * h);
  b.beam(a, q, 0.195 * h, c, 0.106 * h, 9);
  b.stone(
    shift(q, 0, 0.115 * h, 0),
    0.109 * h,
    0.182 * h,
    0.106 * h,
    ochre,
    rng,
  );
  b.stone(shift(q, 0, 0.196 * h, 0), 0.139 * h, 0.108 * h, 0.128 * h, ink, rng);
  for (let i of [-1, 1])
    b.beam(
      shift(q, i * 0.09 * h, -0.04 * h, 0),
      shift(q, i * 0.21 * h, -0.29 * h, -0.1 * h),
      0.066 * h,
      c,
      0.092 * h,
    );
}
export function tree(b, p, h, rng) {
  let a = rng() * tau,
    lean = rng() * 0.26 - 0.13;
  const shape = rng();
  const trunk = (t) =>
    shift(
      p,
      h * (lean * t + 0.022 * sin(t * 8 + a)),
      h * t,
      h * (0.04 * sin(t * 4 + a)),
    );
  const root = trunk(0);
  b.beam(
    shift(root, 0, -Math.max(4, h * 0.46), 0),
    trunk(0.115),
    h * 0.039,
    bark,
    h * 0.022,
    6,
  );
  for (let i = 0; i < 4; i++) {
    const d = a + (i * tau) / 4;
    b.beam(
      trunk(0.136),
      shift(root, 0.082 * h * cos(d), -0.12 * h, 0.082 * h * sin(d)),
      h * 0.018,
      bark,
      h * 0.008,
      4,
    );
  }
  let c = between([43, 61, 39], [84, 103, 56], rng());
  if (shape < 0.16) c = [142, 107, 47];
  const n = shape > 0.7 ? 11 : 8;
  for (let j = 0; j < 6; j++) {
    b.sway = (0.007 * h * j) / 6;
    b.beam(
      trunk(j / 6),
      trunk((j + 1) / 6),
      h * (0.024 - 0.0032 * j),
      bark,
      h * (0.021 - 0.0032 * j),
      6,
    );
  }
  for (let j = 0; j < n; j++) {
    let t = 0.24 + 0.68 * (j / n),
      angle = a + j * 2.38;
    let len = h * (0.21 + 0.21 * rng()) * (1 - t * (shape > 0.7 ? 0.4 : 0.75));
    let tip = shift(
      trunk(t),
      len * cos(angle),
      len * (shape > 0.7 ? 0.74 : 1.12),
      len * sin(angle),
    );
    let mid = shift(between(trunk(t), tip, 0.59), 0, -len * 0.19, 0);
    b.sway = h * t * 0.012;
    b.beam(trunk(t), mid, h * 0.013, bark, h * 0.008, 4);
    b.beam(mid, tip, h * 0.009, bark, h * 0.004, 4);
    for (let i = 0; i < 4; i++) {
      let branch = angle + i * 1.65;
      let r = h * (0.065 + 0.048 * rng());
      let tuft = shift(
        tip,
        1.2 * r * cos(branch),
        0.66 * r * sin(i * 4.5),
        1.16 * r * sin(branch),
      );
      b.beam(mid, tuft, 0.005 * h, bark, 0.002 * h, 3);
      b.stone(
        tuft,
        r,
        r * 0.87,
        r * 0.84,
        tone(c, 0.74 + rng() * 0.44),
        rng,
        5,
      );
      // Separate leaf fans in several planes. Keep the leaf tips pointed.
      for (let k = 0; k < 8; k++) {
        let a = branch + k * 2.4,
          base = shift(
            tuft,
            r * cos(a) * 0.5,
            r * (rng() - 0.29),
            r * sin(a) * 0.5,
          );
        let top = shift(
          base,
          r * cos(a) * 0.91,
          r * (rng() - 0.32),
          r * sin(a) * 0.91,
        );
        let half = between(base, top, 0.5);
        b.face(
          base,
          shift(half, -0.19 * r * sin(a), 0.136 * r, 0.21 * r * cos(a)),
          top,
          shift(half, 0.21 * r * sin(a), -0.09 * r, -0.21 * r * cos(a)),
          tone(c, 0.87 + rng() * 0.76),
        );
      }
    }
  }
  b.sway = 0;
}
// Crags form the abutments and cataract shoulders. Continuous rings are
// closed at both ends, and carry the same pigment channels as the mountains.
export function outcrops(scene, material, full = false) {
  const points = [],
    index = [],
    info = [],
    panel = [];
  const rng = random(5522);
  function crag(x, y, z, rx, h, rz, lean = 0, skew = 0) {
    const start = points.length / 3,
      n = full ? 15 : 24,
      m = full ? 17 : 24,
      seed = rng() * tau;
    for (let j = 0; j <= m; j++) {
      const t = j / m,
        r = (1 - smooth(0.72, 1, t) * 0.36) * (0.98 - 0.21 * t);
      for (let i = 0; i < n; i++) {
        const a = (tau * i) / n;
        const groove =
          0.38 * sin(5 * a + seed + t * 3) +
          0.21 * sin(8 * a - seed + t * 5) +
          0.24 * cos(3 * a + 3 * seed - t * 8) +
          0.21 * sin(t * 21 + 2 * a);
        const k = r * (1 + groove * 0.27 + 0.09 * (rng() - 0.5));
        const u = cos(a) * k,
          v = sin(a) * k;
        const Y =
          t *
            (1 -
              0.095 * smooth(0.8, 1, t) * (1 + sin(a + seed) + 0.52 * groove)) +
          0.018 * (rng() - 0.5);
        points.push(x + u * rx + lean * t, y + h * Y, z + v * rz + skew * t);
        info.push(groove, 0.85 - 0.48 * t, full ? 0 : 1);
        panel.push(
          1017 + seed * 6 + 22 * (u + 0.5 * v),
          144 + seed * 9 + 52 * (1 - t) + 11 * v,
        );
        const p = start + j * n + i,
          q = start + j * n + ((i + 1) % n);
        if (j < m) index.push(p, p + n, q, q, p + n, q + n);
        if (i > 0 && i < n - 1) {
          if (j === 0) index.push(start, p, q);
          if (j === m) index.push(start + j * n, q, p);
        }
      }
    }
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setAttribute("info", new T.Float32BufferAttribute(info, 3));
    g.setAttribute(
      full ? "verso" : "panel",
      new T.Float32BufferAttribute(panel, 2),
    );
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.name = "瀑壁与屋基岩台";
    scene.add(mesh);
  }
  return { crag, finish };
}
export function populate(scene, land) {
  const b = new Brush(scene),
    leaf = new Brush(scene, true),
    rng = random(4603);
  const { plant, ground, survey } = land;
  const { crag, finish } = outcrops(scene, land.material);
  const ledge = random(261);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      let z = 139 + i * 3.2,
        drop = smooth(155, 184, z);
      let x = stream(z) + side * (14 + ledge() * 5);
      crag(
        x,
        31,
        z,
        8 + ledge() * 4,
        92 - drop * 72 + ledge() * 14,
        8 + ledge() * 3,
        side * 2,
        -6,
      );
    }
    for (let j = 0; j < 9; j++) {
      const z = 184 + ledge() * 7;
      crag(
        stream(z) + side * (6 + ledge() * 8),
        40,
        z,
        2 + ledge() * 3,
        5 + ledge() * 4,
        2 + ledge() * 3,
      );
    }
  }
  crag(850.3, 39, 174, 2.27, 75, 6, 0.17, -12);
  const houses = [];
  const spots = {};
  for (const h of survey.filter((o) => o.id[0] === "H")) {
    const center = plant(h.x, h.v) || [h.x, 4, depth(h.v, 4)];
    let w = clamp(h.w * 0.79, 8, 36),
      score = 1e8,
      base;
    if (h.id === "H-0801") w = 39;
    for (let dz = -26; dz <= 32; dz += 3) {
      const z = center[2] + dz;
      const a = [];
      for (let i of [-0.45, 0, 0.45])
        for (let j of [-0.26, 0, 0.26]) a.push(ground(h.x + w * i, z + w * j));
      let y = max(1, ...a),
        range = max(...a) - min(...a);
      let e =
        abs(row(y, z) - h.v) + 0.095 * abs(dz) + 0.49 * range + (y < 2 ? 6 : 0);
      if (e < score) {
        score = e;
        base = [h.x, y + 0.34, z];
      }
    }
    if (h.id === "H-0801") base = [516, 10, 307];
    if (
      houses.some(
        (o) =>
          Math.hypot(o.base[0] - base[0], o.base[2] - base[2]) <
          0.33 * (w + o.w),
      )
    )
      continue;
    houses.push({ base, w });
    spots[h.id] = base;
    b.item(h.id, () => {
      let depthBase = max(6, base[1] + 3);
      b.pivot = base;
      let angle = h.id === "H-0801" ? 0 : 0.36 * sin(h.x * 0.29);
      b.cos = cos(angle);
      b.sin = sin(angle);
      b.box(shift(base, 0, -1.18, 0), w * 1.15, 1.22, w * 0.66, brick);
      if (h.id === "H-0806") {
        for (let i = 0; i < 39; i++) {
          const a = (i - 19) * 0.034 * w;
          b.box(
            shift(base, a, -0.35, 0),
            w * 0.033,
            0.45,
            w * 0.89,
            tone(lit, 0.72 + 0.16 * sin(i * 63)),
          );
        }
        for (let side of [-1, 1]) {
          for (let j = 0; j < 12; j++) {
            const a = j / 12;
            const edge = (t, h) =>
              shift(base, side * 0.633 * w, h * w, (t - 0.5) * w * 0.853);
            const rail = (t, h) =>
              shift(base, (t - 0.5) * 1.26 * w, h * w, side * 0.425 * w);
            for (const v of [edge, rail]) {
              if (v === rail && j >= 5 && j <= 6) continue;
              b.beam(v(a, 0), v(a, 0.12), w * 0.01, wood);
              for (const ht of [0.04, 0.105])
                b.beam(v(a, ht), v(a + 1 / 12, ht), w * 0.008, wood);
            }
          }
        }
      }
      // Stone courses run down into the slope, with a timber landing on top.
      for (let i = -3; i <= 3; i++)
        for (let k of [-1, 0, 1]) {
          const px = i * w * 0.151,
            pz = k * w * 0.248;
          const gx = h.x + px * b.cos - pz * b.sin,
            gz = base[2] + pz * b.cos + px * b.sin;
          const drop = base[1] - ground(gx, gz);
          if (drop < 1) continue;
          // Timber spans the exposed upper portion of a tall terrace.
          const dim = Math.min(4.1, drop + 2);
          const step = 0.86;
          for (let j = 0; j < dim - 1; j += step) {
            const scale = 1 + (0.26 * j) / dim;
            const p = shift(base, px * scale, -1.02 - j - step, pz * scale);
            b.box(
              p,
              w * 0.165 * scale,
              step * 1.025,
              w * 0.265 * scale,
              tone(
                between(tea, brick, 0.4 + rng() * 0.36),
                0.88 + 0.19 * rng(),
              ),
            );
          }
        }
      b.box(shift(base, 0, -1.5, 0), w * 1.06, 1.1, w * 0.63, ink);
      for (let i = -2; i <= 2; i++)
        for (let j of [-1, 1]) {
          let foot = shift(base, i * w * 0.226, -1.1, j * w * 0.254);
          let px = i * w * 0.226,
            pz = j * w * 0.254;
          const gx = base[0] + px * b.cos - pz * b.sin,
            gz = base[2] + pz * b.cos + px * b.sin;
          const root = shift(
            foot,
            0,
            -min(depthBase, max(3, foot[1] - ground(gx, gz) + 4)),
            0,
          );
          b.beam(foot, root, w * 0.068, wood, w * 0.078, 6);
          let dif = foot[1] - root[1];
          if (dif > 4) {
            const depth = dif + max(3, w * 0.36);
            crag(
              gx,
              foot[1] - depth,
              gz,
              w * 0.27,
              depth - 2.6,
              w * 0.24,
              -px * 0.13,
              -pz * 0.09,
            );
          }
        }
      house(b, base, w, h.id === "H-0806" || h.id === "H-0807-07" ? 2 : 1, rng);
      b.pivot = null;
    });
  }
  // Arched timber footbridge spanning the stream, with driven posts
  // extending into the bed. The walking surface and railings share one arc.
  const deck = (x) => [
    x,
    49 - 13 * ((x - 913) / 50) ** 2,
    332 + (x - 913) * 0.27,
  ];
  spots["Q-0801"] = deck(913);
  b.item("Q-0801", () => {
    for (let i = 0; i < 62; i++) {
      let x = 865 + i * 1.55,
        p = deck(x),
        q = deck(x + 1.56);
      b.face(
        shift(p, 0, 0, -3.45),
        shift(q, 0, 0, -3.45),
        shift(q, 0, 0, 3.45),
        shift(p, 0, 0, 3.45),
        tone(ochre, 0.8 + 0.34 * rng()),
      );
      for (let k of [-1, 1]) {
        const a = shift(p, 0, 0, k * 3.1),
          d = shift(q, 0, 0, k * 3.1);
        b.beam(a, d, 0.71, wood);
        if (i % 3 === 0) b.beam(a, shift(a, 0, 3.2, 0), 0.235, wood);
        for (let h of [1.37, 2.99])
          b.beam(shift(a, 0, h, 0), shift(d, 0, h, 0), 0.18, lit);
        if (i % 9 === 0) {
          b.beam(
            a,
            [a[0], min(16, ground(a[0], a[2])) - 4, a[2]],
            0.61,
            wood,
            0.74,
            8,
          );
          b.beam(shift(a, -5, -1, -1), shift(a, 0, -6, 0), 0.35, wood);
          b.beam(shift(a, 5, -1, 1), shift(a, 0, -6, 0), 0.35, wood);
        }
      }
    }
  });
  b.item("P-0803", () => figure(b, deck(886), 6.2, [137, 82, 45]));
  for (let [id, x, z] of [
    ["P-0801", 831, 191],
    ["P-0802", 837, 203],
    ["P-0804", 493, 326],
    ["P-0805", 532, 334],
  ])
    b.item(id, () =>
      figure(b, [x, x < 600 ? 7.35 : ground(x, z), z], 6.9, [117, 112, 79]),
    );
  for (let i = 0; i < 20; i++) {
    const p = shift([510, 6.94, 326], i * 1.65, 0, i * 0.61);
    b.box(p, 1.59, 0.41, 5.6, tone(lit, 0.68 + 0.13 * sin(i)));
    if (i % 3 === 0)
      for (const side of [-1, 1])
        b.beam(
          shift(p, 0, -9, side * 2.3),
          shift(p, 0, 1.1, side * 2.3),
          0.38,
          wood,
        );
  }
  b.box([490, 6.94, 326], 10, 0.41, 6, wood);
  const wheel = new Brush(scene);
  wheel.item("L-0801", () => {
    const spoke = (i, t, z) => [
      t * cos((i * tau) / 30),
      t * sin((i * tau) / 30),
      z,
    ];
    for (let j = 0; j < 30; j++) {
      for (let h of [-1.4, 1.4]) {
        wheel.beam([0, 0, h], spoke(j, 9.4, h), 0.13, wood);
        wheel.beam(spoke(j, 9.2, h), spoke(j + 1, 9.2, h), 0.32, lit);
      }
      wheel.beam(spoke(j, 9.4, -1.5), spoke(j, 9.4, 1.5), 0.65, brick, 0.65, 4);
    }
    wheel.beam([0, 0, -23], [0, 0, 2], 0.72, wood);
  });
  const mill = wheel.flush();
  mill.position.set(503, 10, 332);
  spots["L-0801"] = mill.position.toArray();
  // Loose rocks masked by bank height. The pads under the cataract split
  // one broad surface into individual water threads.
  for (let j = 0; j < 250; j++) {
    let z = 187 + 263 * rng(),
      x =
        stream(z) +
        (rng() > 0.5 ? 1 : -1) * (channelWidth(z) + rng() * 9 - 3.8);
    let y = max(ground(x, z), waterLevel(z) - 0.6);
    let w = 1.17 + 4.8 * rng();
    b.stone(
      [x, y, z],
      w,
      1.35 * w,
      w * 0.74,
      between(tea, brick, rng()),
      rng,
      7,
    );
  }
  for (const [z0, z1, id] of [
    [156, 180, "V-0801"],
    [355, 386, "V-0802"],
    [416, 450, "V-0803"],
  ]) {
    spots[id] = [
      stream((z0 + z1) / 2),
      waterLevel((z0 + z1) / 2),
      (z0 + z1) / 2,
    ];
    b.item(id, () => {
      for (let i = 0; i < 34; i++) {
        const z = z1 + rng() * 11 - 5,
          w = channelWidth(z),
          x = stream(z) + w * (rng() > 0.5 ? 1 : -1) * (0.67 + rng() * 0.49),
          y = waterLevel(z);
        const v = 0.85 + 3.7 * rng();
        b.stone(
          [x, y - 0.91, z],
          v * 1.56,
          v * 1.75,
          v * 0.89,
          between(ink, brick, 0.41 + rng() * 0.59),
          rng,
          8,
        );
      }
    });
  }
  b.flush();
  finish();
  const roots = [];
  function place(id, p, h) {
    if (!p || p[1] < 0.2 || p[1] > 273) return;
    const [x, y, z] = p;
    if (
      x > 780 &&
      x < 1035 &&
      z > 120 &&
      z < 470 &&
      abs(x - stream(z)) < channelWidth(z) + 1
    )
      return;
    if (
      houses.some(
        (o) =>
          abs(o.base[0] - x) < 0.62 * o.w && abs(o.base[2] - z) < 0.5 * o.w,
      )
    )
      return;
    if (roots.some((o) => (o[0] - x) ** 2 + (o[2] - z) ** 2 < (h * 0.24) ** 2))
      return;
    roots.push(p);
    leaf.item(id, () => tree(leaf, shift(p, 0, -0.65, 0), h, rng));
  }
  for (let item of survey.filter((o) => o.id[0] === "T")) {
    place(item.id, plant(item.x, item.v), clamp(item.h * 0.91, 5.5, 28));
  }
  for (let i = 0; i < 204; i++) {
    const x = 80 + 1440 * rng(),
      z = rng() * 1024 - 530,
      y = ground(x, z);
    if (
      y < 3 ||
      y > 195 ||
      abs(y - ground(x + 4, z)) + abs(y - ground(x, z - 4)) > 8
    )
      continue;
    for (let j = 0; j < 11; j++) {
      const u = x + (rng() - 0.5) * 54,
        v = z + (rng() - 0.5) * 31,
        h = ground(u, v);
      if (abs(h - y) > 14) continue;
      place("坡林-" + i + "-" + j, [u, h, v], 5 + 13 * rng());
    }
  }
  leaf.flush();
  return {
    roots,
    houses,
    spots,
    animate(t) {
      mill.rotation.z = -t * 0.24;
      leaf.mat.uniforms.time.value = t;
    },
  };
}
