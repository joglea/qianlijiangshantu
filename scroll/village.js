import * as T from "three";
import { Brush, house, figure, tree, outcrops } from "../valley/village.js";
import {
  random,
  clamp,
  row,
  channelWidth,
  stream,
  waterLevel,
  S,
  C,
} from "../valley/survey.js";
import { left, right } from "./relief.js";
const { min, max, abs, sin, cos, PI, hypot } = Math;
const at = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z];
const wood = [86, 60, 35],
  light = [167, 129, 76],
  stone = [112, 106, 67],
  ink = [47, 42, 32],
  gold = [190, 158, 96];
const wall = [130, 113, 73];
function pier(b, p, w, h, col = wood) {
  b.beam(p, at(p, 0, -h, 0), w, col, w * 1.09, 7);
}
function flat(b, p, w, l, h, c) {
  b.box(at(p, 0, -h, 0), w, h, l, c);
}
function buildHomes(b, land, spots, houses, rng) {
  const { objects, ground, plant } = land;
  for (const h of objects.filter((o) => o.type === "H")) {
    const tower = /楼|高阁|塔|殿/.test(h.name) || h.id === "H-0806";
    const w = clamp(min(h.w * 0.84, h.h * (tower ? 1.13 : 1.89)), 5.5, 44),
      d = w * 0.59;
    const angle = 0.38 * sin(h.x * 0.223);
    const ideal = plant(h.x, h.v),
      pivot = ideal?.[2] ?? (h.v - 480) / S;
    let best,
      rank = Infinity;
    const c = cos(angle),
      s = sin(angle);
    const world = (p, x, z) => at(p, c * x - s * z, 0, s * x + c * z);
    // Fit the nine bearing points together rather than dropping a house on its centre.
    for (const delta of [0, 0.29, -0.29, 0.63, -0.63]) {
      for (let k = -44; k <= 45; k += 2) {
        const p = [h.x + w * delta, 0, pivot + k];
        let lo = 1e4,
          hi = 0;
        for (const dx of [-0.47, 0, 0.47])
          for (const dz of [-0.47, 0, 0.47]) {
            const [x, , z] = world(p, dx * w, dz * d),
              y = ground(x, z);
            lo = min(y, lo);
            hi = max(hi, y);
          }
        p[1] = max(1.65, hi + 0.32);
        const conflict = houses.some(
          (o) =>
            abs(o.base[0] - p[0]) < 0.55 * (w + o.w) &&
            abs(o.base[2] - p[2]) < 0.354 * (w + o.w),
        );
        let score =
          abs(row(p[1], p[2]) - h.v) +
          0.51 * (hi - lo) +
          abs(delta) * w +
          0.088 * abs(k) +
          (hi < 1 ? 9 : 0) +
          (conflict ? 120 : 0);
        if (score < rank) {
          best = p;
          rank = score;
        }
      }
    }
    const p = best;
    spots[h.id] = p;
    houses.push({ base: p, w, id: h.id });
    b.item(h.id, () => {
      b.pivot = p;
      b.cos = c;
      b.sin = s;
      flat(b, p, w * 1.2, d * 1.45, 0.82, stone);
      flat(b, at(p, 0, -0.82, 0), 1.14 * w, 1.37 * d, 0.59, wood);
      // Mortised gallery, through-posts and diagonal braces under the threshold.
      for (const z of [-0.55, 0.55]) {
        for (let j = -2; j <= 2; j++) {
          const dx = j * 0.248 * w,
            dz = z * d;
          const foot = at(p, dx, -0.46, dz);
          const [x, , zz] = world(p, dx, dz),
            drop = max(1.8, p[1] - ground(x, zz) + 1.3);
          pier(b, foot, w * 0.035, drop);
          if (j < 2)
            b.beam(
              at(foot, 0, -min(drop * 0.78, w * 0.24), 0),
              at(foot, w * 0.251, -0.55, 0),
              w * 0.016,
              wood,
            );
          if (drop > 2.7) {
            const low = land.ground(x, zz) - 0.44 * w;
            land.crag(
              x,
              low,
              zz,
              w * (0.235 + rng() * 0.135),
              max(3, p[1] - low - 1.7),
              w * 0.31,
              -dx * 0.11,
              -dz * 0.06,
            );
          }
        }
        if (tower || w > 15) {
          const rail = (i, a) => at(p, w * i * 0.096, w * a, z * d * 1.22);
          for (let i = -6; i <= 6; i++) {
            b.beam(rail(i, 0), rail(i, 0.116), w * 0.008, wood);
            if (i < 6 && abs(i + 0.5) > 0.6)
              for (const v of [0.039, 0.098])
                b.beam(rail(i, v), rail(i + 1, v), w * 0.006, wood);
          }
        }
      }
      house(b, p, w, tower ? 2 : 1, rng, true);
      b.pivot = null;
    });
  }
}
// Trees retain independent transforms and roots. The wind field evaluates in
// world space, so even two trees grown from the same branch layout move separately.
function forest(scene, land, houses, rng) {
  const roots = [],
    groups = new Map(),
    cells = new Map(),
    types = 24;
  function place(id, p, h, exact = false) {
    if (!p || p[1] < 0.2) return false;
    const [x, y, z] = p;
    if (
      x < left ||
      x > right ||
      (x > 760 &&
        x < 1040 &&
        z > 110 &&
        z < 470 &&
        abs(x - stream(z)) < channelWidth(z) + 2)
    )
      return false;
    if (
      houses.some(
        (o) =>
          abs(o.base[0] - x) < 0.69 * o.w && abs(o.base[2] - z) < 0.48 * o.w,
      )
    )
      return false;
    const gx = Math.floor(x / 12),
      gz = Math.floor(z / 12);
    const key = (a, b) => a * 4000 + b;
    for (let a = gx - 1; a <= gx + 1; a++)
      for (let b = gz - 1; b <= gz + 1; b++) {
        const near = cells.get(key(a, b));
        if (
          near?.some(
            (o) =>
              (o[0] - x) ** 2 + (o[2] - z) ** 2 <
              (h * (exact ? 0.126 : 0.29)) ** 2,
          )
        )
          return false;
      }
    const k = key(gx, gz);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
    const type = Math.floor(types * rng()),
      batch = type + types * Math.floor((x - left) / 1200);
    if (!groups.has(batch)) groups.set(batch, []);
    groups.get(batch).push({ id, p, h });
    roots.push(p);
    return true;
  }
  for (const o of land.objects.filter((o) => o.type === "T")) {
    const h = clamp(o.h * 0.98, 4.6, 41);
    for (const dx of [0, 0.18, -0.18, 0.43, -0.43, 0.81, -0.81]) {
      if (
        place(o.id, land.plant(o.x + h * dx, o.v + abs(dx) * 0.16 * h), h, true)
      )
        break;
    }
  }
  // On concealed slopes group small stands around contour terraces, leaving
  // exposed cliffs and the painted skyline open.
  for (const obj of land.peaks.values()) {
    const {
      box,
      crest: [x, y, z],
    } = obj.userData;
    const scale = clamp(box[2] / 155, 0.64, 1.26);
    for (let g = 0; g < 23; g++) {
      const cx = x + (rng() - 0.5) * box[2] * 1.34,
        cz = z - y * (0.18 + rng() * 1.13);
      for (let i = 0; i < 7; i++) {
        const a = cx + (rng() - 0.5) * 55 * scale,
          b = cz + (rng() - 0.5) * 45 * scale,
          v = land.ground(a, b);
        if (v < 0.71 || v > min(221, y * 0.83)) continue;
        const projection = row(v, b);
        if (
          projection < 277 ||
          (land.front(a, projection) < b + 8 && rng() > 0.13)
        )
          continue;
        const slope = hypot(
          land.ground(a - 2, b) - land.ground(a + 2, b),
          land.ground(a, b - 2) - land.ground(a, b + 2),
        );
        if (slope > 5.6) continue;
        place("林-" + roots.length, [a, v, b], (8 + rng() * 16) * scale);
      }
    }
  }
  const grove = new Brush(scene, true);
  const templates = [];
  for (let i = 0; i < types; i++) {
    tree(grove, [0, -0.046, 0], 1, random(3491 + i * 13307));
    const mesh = grove.flush();
    scene.remove(mesh);
    templates.push(mesh.geometry);
  }
  const mat = grove.mat;
  mat.vertexShader = mat.vertexShader
    .replace(
      "pigment=color;p=position;",
      `pigment=color*instanceColor; p=(instanceMatrix*vec4(position,1.)).xyz;
   float scale=length(instanceMatrix[1].xyz);`,
    )
    .replace("vec3 q=position;", "vec3 q=p;")
    .replaceAll("motion*", "motion*scale*");
  const dummy = new T.Object3D();
  for (const [key, set] of groups) {
    const mesh = new T.InstancedMesh(templates[key % types], mat, set.length);
    mesh.userData.items = set.map((t) => t.id);
    mesh.name = "山林" + key;
    for (const [i, { p, h }] of set.entries()) {
      dummy.position.set(...p);
      dummy.rotation.y = 2 * PI * rng();
      const k = 0.79 + 0.46 * rng();
      dummy.scale.set(h * k, h, h * (0.76 + 0.32 * rng()));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const t = 0.82 + 0.4 * rng();
      mesh.setColorAt(
        i,
        new T.Color(t * (0.87 + 0.37 * rng()), t, t * (0.86 + 0.34 * rng())),
      );
    }
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  return { roots, material: mat };
}
// Railings, plank surfaces and struts follow the same arch. The end piers
// extend into the surveyed bank even where the water level drops away.
function bridges(b, land, spots, rng) {
  for (const o of land.objects.filter((o) => o.type === "Q")) {
    const w = o.w;
    const large = o.id === "Q-0401",
      mill = o.id === "Q-0801";
    const start = land.plant(o.x, o.v);
    const z = mill ? 331 : large ? 254 : (start?.[2] ?? (o.v - 480) / S);
    const zSlope = mill ? 0.224 : large ? 0.13 : -0.14;
    const y = mill
      ? 45
      : large
        ? 13
        : max(land.ground(o.x, z) + 4, (start?.[1] || 0) + 4, 9);
    const rise = mill ? 6 : large ? 6 : o.h * 0.34;
    const deck = (t) => [
      o.x + t * w,
      y + rise * (1 - 4 * t * t),
      z + w * t * zSlope,
    ];
    spots[o.id] = deck(0);
    const n = Math.ceil(w / 1.47),
      d = large ? 6 : clamp(w * 0.046, 2, 4.4);
    b.item(o.id, () => {
      for (let j = 0; j < n; j++) {
        const a = deck(j / n - 0.5),
          p = deck((j + 1) / n - 0.5);
        b.face(
          at(a, 0, 0, -d),
          at(p, 0, 0, -d),
          at(p, 0, 0, d),
          at(a, 0, 0, d),
          j % 3 ? light : wall,
        );
        b.beam(at(a, 0, -0.16, -d), at(a, 0, -0.16, d), 0.17, wood, 0.17, 4);
        for (let side of [-1, 1]) {
          const edge = side * d;
          for (const ht of [-0.53, 1.38, 2.75])
            b.beam(
              at(a, 0, ht, edge),
              at(p, 0, ht, edge),
              ht < 0 ? 0.43 : 0.119,
              ht < 0 ? ink : wood,
            );
          if (j % 3 === 0)
            b.beam(at(a, 0, -0.81, edge), at(a, 0, 3.2, edge), 0.192, wood);
          if (j % 9 === 0 || j === n - 1) {
            let base = at(a, 0, -0.46, edge * 0.83);
            const drop = max(1, base[1] - land.ground(base[0], base[2]) + 2);
            pier(b, base, large ? 0.91 : 0.59, drop);
            for (let side of [-1, 1])
              b.beam(
                at(base, 0, -min(4, drop * 0.75), 0),
                at(base, 4.1 * side, 0, 0),
                0.33,
                wood,
              );
          }
        }
      }
      if (large || o.name.includes("廊桥")) {
        flat(b, deck(0), 19, 14, 1.35, wood);
        house(b, deck(0), 17, 1, rng);
      }
      for (const t of [-0.5, 0.5]) {
        const foot = deck(t);
        const drop = max(4, foot[1] + 3 - land.ground(foot[0], foot[2]));
        for (let j = -2; j <= 2; j++)
          b.stone(
            at(foot, t * 4, -drop * 0.59, d * j * 0.48),
            3.8,
            drop * 0.83,
            3.2,
            stone,
            rng,
            8,
          );
      }
    });
  }
}
function craft(b, land, spots) {
  for (const o of land.boats) {
    const p = [o.x, 0.61, o.z],
      w = clamp(o.w, 6, 68);
    spots[o.id] = p;
    b.item(o.id, () => {
      const bow = (t, i) =>
        at(
          p,
          w * t,
          1.6 * (t * 2) ** 4,
          i * 0.111 * w * (1 - 0.95 * (2 * t) ** 2),
        );
      for (let i = 0; i < 22; i++) {
        let a = i / 22 - 0.5,
          c = (i + 1) / 22 - 0.5;
        b.face(bow(a, -1), bow(a, 1), bow(c, 1), bow(c, -1), light);
        for (const s of [-1, 1]) {
          const x = bow(a, s),
            y = bow(c, s);
          b.beam(x, y, 0.35, ink);
          b.face(x, y, at(y, 0, -2.65, 0), at(x, 0, -2.65, 0), wood);
        }
      }
      if (w > 11) {
        for (let j = 0; j < 8; j++) {
          const section = (i, q) =>
            at(
              p,
              w * q,
              0.24 + w * 0.105 * sin((i * PI) / 8),
              w * 0.098 * cos((i * PI) / 8),
            );
          b.face(
            section(j, -0.21),
            section(j + 1, -0.21),
            section(j + 1, 0.071),
            section(j, 0.071),
            j % 2 ? gold : light,
          );
          for (const end of [-0.21, 0.071])
            b.beam(section(j, end), section(j + 1, end), 0.116, wood);
        }
      }
      if (/帆|桅/.test(o.name) || o.h > 0.63 * o.w) {
        const h = clamp(o.h, 9, w * 0.95);
        b.beam(p, at(p, 0, h, 0), 0.19, ink);
        for (let i = 0; i < 7; i++) {
          const sail = (k, t) =>
            at(
              p,
              w * (t - 0.56) * 0.34 * (1 - (0.37 * k) / 7),
              h * (0.23 + (0.71 * k) / 7),
              1.42 * sin((k * PI) / 7),
            );
          b.face(
            sail(i, 0),
            sail(i, 1),
            sail(i + 1, 1),
            sail(i + 1, 0),
            [196, 177, 127],
          );
          b.beam(sail(i, 0), sail(i, 1), 0.105, wood);
        }
      }
      if (w > 18) figure(b, at(p, 0.268 * w, 0.16, 0), 4.9, stone);
    });
  }
}
function cataracts(scene, land, spots, b, rng) {
  for (const v of land.objects.filter((o) => o.type === "V")) {
    if (v.id.startsWith("V-08")) {
      let z = [0, 168, 370, 431][+v.id.at(-1)];
      spots[v.id] = [stream(z), waterLevel(z), z];
      continue;
    }
    const start = land.plant(v.x, v.v - v.h),
      end = land.plant(v.x, v.v);
    const z = Math.max(start?.[2] ?? -900, end?.[2] ?? -900, (v.v - 480) / S);
    const x = v.x;
    const dz = Math.min(9, v.h * 0.2);
    const base = max(land.ground(x, z + dz), 0.16);
    const h = max(v.h * 0.95, (start?.[1] ?? 0) - base);
    const w = clamp(v.w * 0.43, 2, 16);
    spots[v.id] = [x, base + h * 0.5, z];
    b.item(v.id, () => {
      for (const s of [-1, 1])
        for (let j = 0; j < 7; j++) {
          const R = 0.6 + rng() * 0.5;
          land.crag(
            x + s * w * (1.25 + 0.66 * rng()),
            base + h * (j / 7 - 0.36),
            z - 2.52 + w * (rng() - 0.67),
            w * 1.05 * R,
            h * 0.49,
            w * R,
          );
        }
    });
    const g = new T.PlaneGeometry(1, 1, 18, 75),
      pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) * 2,
        t = 0.5 - pos.getY(i);
      const xx = x + w * (u * (0.72 + 0.25 * t) + 0.071 * sin(t * 8 + v.x));
      const zz = z + dz * (2 * t - 1) + 1.4 * cos(u * 3);
      pos.setXYZ(i, xx, base + h * (1 - t ** 1.44), zz);
    }
    const mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { clock: land.clock },
        vertexShader:
          "varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec2 q;uniform float clock;
      void main(){
        float a=q.x+.018*sin(12.*q.y);
        float b=.08*sin(43.*a+1.9*q.y)+.07*cos(79.*a+4.*q.y+clock);
        float s=sin(7.3*(a-.04))+.45*b;
        if(abs(s)<.3||a<.05||a>.93)discard;
        float u=sin(a*93.+clock*.7)+.8*sin(a*48.+q.y*17.+clock*7.);
        gl_FragColor=vec4(vec3(.87,.765,.51)+b+.041*u,1.);
      }`,
      }),
    );
    mesh.name = v.id;
    scene.add(mesh);
  }
}
function watermill(scene, b, land, spots) {
  const q = land.plant(506, 618);
  const p = q || [506, 0, 342];
  const mill = new Brush(scene),
    pt = (i, s) => [9 * cos((i * PI) / 14), 9 * sin((i * PI) / 14), s];
  for (let j = 0; j < 28; j++) {
    for (const z of [-1.6, 1.6]) {
      mill.beam([0, 0, z], pt(j, z), 0.17, wood);
      mill.beam(pt(j, z), pt(j + 1, z), 0.31, light);
    }
    mill.beam(pt(j, -1.75), pt(j, 1.75), 0.65, wood, 0.65, 4);
  }
  mill.beam([0, 0, -9], [0, 0, 2], 0.68, wood);
  const wheel = mill.flush();
  const origin = at(p, 0, 9.25, 0);
  wheel.position.set(...origin);
  spots["L-0801"] = origin;
  const axis = at(origin, 0, 0, -4);
  pier(b, axis, 0.78, 14);
  for (const s of [-1, 1]) b.beam(axis, at(axis, s * 6, -12, 0), 0.38, wood);
  return wheel;
}
export function populate(scene, land) {
  const b = new Brush(scene),
    rng = random(445163),
    spots = {},
    houses = [];
  const rock = outcrops(scene, land.mats.get("M-0805"), true);
  land.crag = rock.crag;
  const bank = random(992);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const z = 145 + i * 3.42;
      const adj = clamp((z - 160) / 23);
      rock.crag(
        stream(z) + side * (14 + bank() * 4),
        32,
        z,
        9 + bank() * 3,
        85 - 68 * adj + bank() * 10,
        9 + bank() * 2,
        1.7 * side,
        -6,
      );
    }
  }
  rock.crag(850.3, 39, 174, 2.2, 74, 6, 0.17, -12);
  buildHomes(b, land, spots, houses, rng);
  bridges(b, land, spots, rng);
  craft(b, land, spots);
  for (const o of land.objects.filter((o) => "KP".includes(o.type))) {
    const p = land.plant(o.x, o.v);
    if (!p) continue;
    b.item(o.id, () => {
      if (o.type === "P") figure(b, p, clamp(o.h, 3, 8), wall);
      else
        b.stone(
          at(p, 0, -0.35, 0),
          min(14, o.w * 0.42),
          min(17, o.h * 0.68),
          min(12, o.w * 0.4),
          [103, 102, 69],
          rng,
          10,
        );
    });
  }
  cataracts(scene, land, spots, b, rng);
  rock.finish();
  const mill = watermill(scene, b, land, spots);
  b.flush();
  const { roots, material } = forest(scene, land, houses, rng);
  land.features.push({ houses, spots, rootCount: roots.length });
  return {
    houses,
    roots,
    spots,
    animate(t) {
      mill.rotation.z = -t * 0.28;
      material.uniforms.time.value = t;
    },
  };
}
