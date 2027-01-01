import * as T from "three";
import { gunzipSync } from "fflate";
import { map, sheet, sample, row, clamp } from "./survey.js";
import paint from "./paint.frag?raw";
import terrain from "./terrain.vert?raw";

// Remove the painted silhouettes of separately modelled objects from the
// registered face. The fall has extra bands of fine foliage between
// the catalogued trees. Keep the original comparison image untouched.
function occlusionMask(items) {
  const { nx, nz, left } = sheet;
  const pixels = new Uint8Array(nx * nz);
  function dab(cx, cy, rx, ry, amount) {
    const a = cx - left;
    for (
      let j = Math.max(0, Math.floor(cy - ry));
      j <= Math.min(nz - 1, cy + ry);
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor(a - rx));
        i <= Math.min(nx - 1, a + rx);
        i++
      ) {
        const t = clamp((1 - Math.hypot((i - a) / rx, (j - cy) / ry)) * 2.25);
        const k = j * nx + i;
        pixels[k] = Math.max(
          pixels[k],
          Math.round(amount * 255 * t * t * (3 - 2 * t)),
        );
      }
    }
  }
  for (const { id, x, v, w, h } of items) {
    const tree = id.startsWith("T");
    dab(x, v - 0.51 * h, 0.78 * w + 2, 0.78 * h + 2, tree ? 0.88 : 0.97);
  }
  dab(890, 465, 30, 43, 0.98);
  dab(920, 481, 27, 39, 0.98);
  dab(905, 521, 23, 30, 1);
  dab(628, 537, 20, 19, 0.93);
  const texture = new T.DataTexture(pixels, nx, nz, T.RedFormat);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export async function buildTerrain(scene, r) {
  const base = "./valley/";
  async function read(file) {
    const res = await fetch(base + file);
    if (!res.ok) throw Error(file + " · " + res.status);
    if (file.endsWith("json")) return res.json();
    const data = new Uint8Array(await res.arrayBuffer());
    // Some static servers send Content-Encoding: gzip and the browser already decoded it.
    if (data[0] !== 0x1f || data[1] !== 0x8b)
      return new Float32Array(data.buffer);
    if (!globalThis.DecompressionStream)
      return new Float32Array(gunzipSync(data).buffer);
    const decoded = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Float32Array(await new Response(decoded).arrayBuffer());
  }
  const loader = new T.TextureLoader();
  async function picture(name) {
    let t = await loader.loadAsync(base + name + ".jpg");
    t.flipY = false;
    t.anisotropy = Math.min(12, r.capabilities.getMaxAnisotropy());
    return t;
  }
  const [data, floor, front, { meta, survey }, ridge, bank, marks] =
    await Promise.all([
      read("valley.gz"),
      read("floor.gz"),
      read("registry.gz"),
      read("model.json"),
      picture("ridge"),
      picture("bank"),
      picture("marks"),
    ]);
  marks.wrapS = marks.wrapT = T.RepeatWrapping;
  const material = new T.ShaderMaterial({
    uniforms: {
      ridge: { value: ridge },
      bank: { value: bank },
      marks: { value: marks },
      exclusions: { value: occlusionMask(survey) },
    },
    vertexShader: terrain,
    fragmentShader: paint,
    side: T.DoubleSide,
  });
  const peaks = new Map();
  let offset = 0;
  for (let { id, n, m, priority } of meta) {
    const g = new T.BufferGeometry(),
      len = (n + 1) * (m + 1) * 8;
    const buffer = new T.InterleavedBuffer(
      data.subarray(offset, offset + len),
      8,
    );
    g.setAttribute("position", new T.InterleavedBufferAttribute(buffer, 3, 0));
    g.setAttribute("panel", new T.InterleavedBufferAttribute(buffer, 2, 3));
    g.setAttribute("info", new T.InterleavedBufferAttribute(buffer, 3, 5));
    const isHill = id !== "溪谷";
    const idx = new (len / 8 > 65535 ? Uint32Array : Uint16Array)(
      6 * n * m + (isHill ? 3 * (n - 2) : 0),
    );
    let j = 0;
    // Weld the crown and the meridian. The surface has no open edge.
    const at = (a, b) =>
      isHill ? (b ? b * (n + 1) + (a % n) : 0) : b * (n + 1) + a;
    for (let y = 0; y < m; y++)
      for (let x = 0; x < n; x++) {
        const a = at(x, y),
          b = at(x, y + 1),
          c = at(x + 1, y),
          d = at(x + 1, y + 1);
        if (a !== c) {
          idx[j++] = a;
          idx[j++] = b;
          idx[j++] = c;
        }
        idx[j++] = b;
        idx[j++] = d;
        idx[j++] = c;
      }
    if (isHill)
      for (let k = 1; k < n - 1; k++) {
        idx[j++] = at(0, m);
        idx[j++] = at(k + 1, m);
        idx[j++] = at(k, m);
      }
    g.setIndex(new T.BufferAttribute(idx.subarray(0, j), 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    // Transfer the visibility of the measured face into the surface
    // chart once. Feather it along the actual ring, not across the sky.
    const stride = n + 1,
      count = len / 8;
    let weight = new Float32Array(count),
      next = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const a = offset + k * 8;
      const x = data[a],
        y = data[a + 1],
        z = data[a + 2];
      const delta = sample(sheet, front, x, row(y, z)) - z;
      weight[k] = clamp((10 - delta) / 7);
    }
    for (let j = 0; j < 7; j++) {
      for (let k = 0; k < count; k++) {
        let i = k % stride;
        next[k] =
          0.4 * weight[k] +
          0.15 *
            (weight[i ? k - 1 : k] +
              weight[i < n ? k + 1 : k] +
              weight[k >= stride ? k - stride : k] +
              weight[k < count - stride ? k + stride : k]);
      }
      [weight, next] = [next, weight];
    }
    for (let k = 0; k < count; k++)
      data[offset + k * 8 + 7] = (isHill ? 1 : -1) * (1 + weight[k]);
    const obj = new T.Mesh(g, material);
    obj.name = id;
    if (priority) peaks.set(id, obj);
    scene.add(obj);
    offset += len;
  }
  if (
    offset !== data.length ||
    floor.length !== map.nx * map.nz ||
    front.length !== sheet.nx * sheet.nz
  )
    throw Error("Incomplete relief");
  const ground = (x, z) => sample(map, floor, x, z);
  // Search along the original viewing ray for the foremost accessible
  // horizontal surface. This accounts for overhanging summits and terraces.
  function plant(x, v) {
    let z = sample(sheet, front, x, v);
    let best = Infinity,
      hit;
    const pivot = z < -1100 ? (v - 480) / 0.405 : z;
    for (let delta = -25; delta <= 48; delta += 0.8) {
      const b = pivot + delta,
        y = ground(x, b);
      if (y < 0.15) continue;
      const error = Math.abs(row(y, b) - v) + 0.06 * Math.abs(delta);
      if (error < best) {
        best = error;
        hit = [x, y, b];
      }
    }
    return best < 22 ? hit : null;
  }
  return { peaks, ground, plant, survey, front, material, meta };
}
