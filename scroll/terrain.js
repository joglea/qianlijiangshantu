import * as T from "three";
import { relief, left, right, isolatedGround } from "./relief.js";
import { clamp } from "../valley/survey.js";
import brush from "../valley/paint.frag?raw";
import paint from "./cliff.frag?raw";
import lake from "./lake.frag?raw";
const vertex = `
varying vec3 p,N,bands,localRock;
uniform vec3 datum;
attribute vec2 verso;varying vec2 uvRock;
attribute vec3 info;
void main(){
  p=position;
  N=normal;uvRock=verso;localRock=position-datum;
  bands=info;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`;
const chart = `
vec2 chart(vec3 p){return vec2(p.x+6000.,480.+.405*p.z-.91431613*p.y)/.435;}
`;
function samples({ pages, step, limits }) {
  return (
    chart +
    pages.map((o, i) => "uniform sampler2D sheet" + i + ";").join("\n") +
    `vec3 sampleInk(vec2 xy){
   vec2 scale=vec2(${pages[0].w}.,1600.);
   vec2 dx=dFdx(xy)/scale,dy=dFdy(xy)/scale;
   xy=clamp(xy,vec2(1881.,1.),vec2(39293.,1599.));
   vec3 c=vec3(0.);` +
    pages
      .map(
        ({ left }, i) =>
          (i ? "else " : "") +
          (i === pages.length - 1
            ? ""
            : "if(xy.x<" + (limits[0] + (i + 1) * step) + ".) ") +
          "c=textureGrad(sheet" +
          i +
          ",(xy-vec2(" +
          left +
          ".,0.))/scale,dx,dy).rgb;",
      )
      .join("\n") +
    "return c;}"
  );
}
// The exclusion plate only masks ink under modeled dwellings and tree crowns.
// No changes are made to the comparison image.
function exclusions(objects) {
  const w = 8192,
    h = 420,
    pixels = new Uint8Array(w * h);
  for (const o of objects) {
    if (!"THQBPV".includes(o.type)) continue;
    const x = ((o.x - left) / (right - left)) * w,
      y = ((o.v - 0.5 * o.h) / 696) * h;
    const rx = Math.max(3, (o.w * 0.76 * w) / (right - left)),
      ry = Math.max(3, (o.h * 0.77 * h) / 696);
    for (let j = Math.max(0, Math.floor(y - ry)); j < Math.min(h, y + ry); j++)
      for (
        let i = Math.max(0, Math.floor(x - rx));
        i < Math.min(w, x + rx);
        i++
      ) {
        const k = j * w + i,
          t = clamp(2.7 * (1 - Math.hypot((j - y) / ry, (i - x) / rx)));
        pixels[k] = Math.max(
          pixels[k],
          (o.type === "T" ? 183 : 232) * t * t * (3 - 2 * t),
        );
      }
  }
  const mask = new T.DataTexture(pixels, w, h, T.RedFormat);
  mask.minFilter = mask.magFilter = T.LinearFilter;
  mask.needsUpdate = true;
  return mask;
}
export async function buildTerrain(scene, r) {
  const root = "./scroll/";
  const response = await fetch(root + "model.json");
  if (!response.ok) throw Error("无法读取地形索引");
  const model = await response.json();
  const uniforms = { exclusions: { value: exclusions(model.objects) } };
  const loader = new T.TextureLoader();
  let count = 0;
  const pages = await Promise.all(
    [...model.pages.map((_, i) => String(i)), "marks"].map(async (id, i) => {
      const t = await loader.loadAsync(root + id + ".jpg");
      t.flipY = false;
      t.anisotropy = r.capabilities.getMaxAnisotropy();
      if (id === "marks") t.wrapS = t.wrapT = T.RepeatWrapping;
      uniforms[id === "marks" ? id : "sheet" + i] = { value: t };
      document.getElementById("message").textContent =
        "铺设青绿矿色　" + ++count + " / 11";
      return t;
    }),
  );
  document.getElementById("message").textContent = "合拢一百二十八峰";
  await new Promise(requestAnimationFrame);
  const { parts, ground, plant, front, objects, boats } = relief(model);
  const peaks = new Map(),
    terrain = [],
    mats = new Map(),
    features = [];
  const shared = samples(model);
  const grain = brush.slice(
    brush.indexOf("float hash"),
    brush.indexOf("void main"),
  );
  const frag = paint
    .replace("#include_scan", shared)
    .replace("#include_marks", grain);
  for (let part of parts) {
    const { id, p, info, indices, main, box, peak, palette } = part;
    const g = new T.BufferGeometry();
    g.setIndex(new T.BufferAttribute(indices, 1));
    g.setAttribute("position", new T.BufferAttribute(p, 3));
    g.setAttribute("info", new T.BufferAttribute(info, 3));
    g.setAttribute("verso", new T.BufferAttribute(part.verso, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const [x, y, z] = p.subarray(3 * peak, 3 * peak + 3);
    let base = palette || [
      [77, 112, 111],
      [119, 128, 86],
      [109, 133, 107],
      [147, 117, 73],
      [56, 67, 54],
    ];
    const channels = ["lapis", "green", "verdigris", "ochre", "inkstone"];
    const u = {
      ...uniforms,
      datum: { value: new T.Vector3(x, y, z) },
      ridgeScale: { value: Math.max(y, 10) },
      farHill: { value: clamp((-z - 210) / 410) },
    };
    base.forEach(
      (c, i) =>
        (u[channels[i]] = {
          value: new T.Vector3(...c).multiplyScalar(1 / 255),
        }),
    );
    const mat = new T.ShaderMaterial({
      defines: { FULL_SCROLL: 1 },
      vertexShader: vertex,
      fragmentShader: frag,
      uniforms: u,
      side: T.DoubleSide,
    });
    const obj = new T.Mesh(g, mat);
    obj.name = id;
    obj.userData.crest = [x, y, z];
    obj.userData.box = box;
    obj.userData.owner = part.owner;
    if (main) peaks.set(id, obj);
    terrain.push(obj);
    mats.set(id, mat);
    scene.add(obj);
  }
  const clock = { value: 0 };
  const w = 6400,
    h = 400,
    a = new Uint8Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = left + ((i + 0.5) * (right - left)) / w,
        v = ((j + 0.5) * 696) / h;
      const z = front(x, v);
      if (z > -1510 && 480 + 0.405 * z > v) a[j * w + i] = 255;
    }
  const painted = new T.DataTexture(a, w, h, T.RedFormat);
  painted.magFilter = painted.minFilter = T.LinearFilter;
  painted.needsUpdate = true;
  const water = new T.PlaneGeometry(right - left, 1440, 310, 92);
  water.rotateX(-Math.PI / 2);
  water.translate((left + right) / 2, 0, -89);
  const river = new T.Mesh(
    water,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { ...uniforms, clock, painted: { value: painted } },
      vertexShader: `varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: lake.replace("#include_scan", shared),
    }),
  );
  river.name = "江河湖泊";
  scene.add(river);
  let only = null,
    floor = null,
    cached = null;
  function isolate(key) {
    if (only === key) return;
    only = key;
    const peak = peaks.get(key);
    if (peak && cached !== key) {
      const top = isolatedGround(peak),
        foot = isolatedGround(terrain.find((o) => o.userData.owner === key));
      floor = (x, z) => Math.max(top(x, z), foot(x, z));
      cached = key;
    }
    for (const m of scene.children)
      m.visible = !peak || m === peak || m.userData.owner === key;
  }
  return {
    terrain,
    peaks,
    isolate,
    get only() {
      return only;
    },
    ground: (x, z) => (only ? floor(x, z) : ground(x, z)),
    plant,
    front,
    objects,
    boats,
    model,
    clock,
    pages,
    features,
    mats,
  };
}
