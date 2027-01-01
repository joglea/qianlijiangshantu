import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import {
  map,
  sheet,
  stream,
  waterLevel,
  row,
  sample,
} from "../../valley/survey.js";
import { profiles } from "../../valley/profiles.js";
const path = "public/valley/";
const read = (name) =>
  new Float32Array(gunzipSync(fs.readFileSync(path + name + ".gz")).buffer);
const mesh = read("valley"),
  floor = read("floor"),
  depth = read("registry");
const { meta, survey } = JSON.parse(
  fs.readFileSync(path + "model.json", "utf8"),
);
assert.equal(floor.length, map.nx * map.nz);
assert.equal(depth.length, sheet.nx * sheet.nz);
assert.equal(meta.length, profiles.length + 1);
assert.equal(new Set(meta.map((x) => x.id)).size, meta.length);
const catalog = meta.filter((p) => p.priority);
assert.equal(catalog.length, 18);
assert(survey.find((o) => o.id === "H-0806"));
let off = 0,
  maxGap = 0,
  maxDrift = 0;
for (const { id, n, m } of meta) {
  const size = (n + 1) * (m + 1) * 8;
  if (id !== "溪谷") {
    const [x, y, z] = mesh.subarray(off, off + 3);
    let [v0, x0] = profiles.find((a) => a[0] === id)[3][0];
    if (Math.abs(row(y, z) - v0) > 0.001) console.log(id, x, v0, z, row(y, z));
    maxDrift = Math.max(maxDrift, Math.abs(row(y, z) - v0), Math.abs(x - x0));
    for (let k = 0; k <= m; k++) {
      let j = off + 8 * k * (n + 1);
      for (let i = 0; i < 3; i++)
        maxGap = Math.max(maxGap, Math.abs(mesh[j + i] - mesh[j + n * 8 + i]));
      if (!k)
        for (let a = j; a < j + 8 * n; a += 8)
          assert.deepEqual(mesh.subarray(a, a + 3), mesh.subarray(j, j + 3));
    }
    for (let i = off + size - (n + 1) * 8; i < off + size; i += 8)
      assert(mesh[i + 1] < -1);
  }
  off += size;
}
assert.equal(off, mesh.length);
console.log({ maxGap, maxDrift });
assert(maxGap < 0.001 && maxDrift < 0.001);
let free = 0;
for (let z = 158; z <= 441; z += 1)
  if (sample(map, floor, stream(z), z) < waterLevel(z)) free++;
console.log({
  vertices: off / 8,
  registered: catalog.length,
  maxGap,
  maxDrift,
  streamClear: free,
});
assert(free > 275);
