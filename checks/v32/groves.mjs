import assert from "node:assert/strict";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { packSplats } from "../../splat-pack.js";
import { half } from "../../order-grid.js";
const plan = JSON.parse(fs.readFileSync("groves32.json"));
const read = (f) => gunzipSync(fs.readFileSync("public/" + f));
let trees = 0,
  total = 0,
  maxOffset = 0;
for (const [tile, { roots, perTree }] of Object.entries(plan)) {
  const wood = read("relief/grove-" + tile + ".gsz");
  assert.equal(wood.length, roots.length * perTree * 16);
  assert.equal(new Set(roots).size, roots.length);
  for (const stem of ["distant", "rock"]) {
    const key = stem + tile;
    const data = read("atlas/" + key + ".gsp");
    const {
      bytes,
      trees: count,
      total: size,
      baseEnd,
    } = packSplats({ key, data, wood });
    assert.equal(size, baseEnd + count);
    assert(Buffer.from(bytes.subarray(baseEnd * 16, size * 16)).equals(wood));
    if (stem !== "rock") continue;
    const h = new Uint16Array(bytes.buffer);
    for (const [i, id] of roots.entries()) {
      let d = Infinity;
      for (let j = 0; j < perTree; j++) {
        const a = baseEnd + i * perTree + j;
        const v = [2, 3, 4].map(
          (k) => half[h[a * 8 + k]] - half[h[id * 8 + k]],
        );
        const dist = Math.hypot(...v);
        assert(Number.isFinite(dist) && dist < 19);
        d = Math.min(d, dist);
        assert(
          bytes[a * 16 + 3] > 0 &&
            Math.min(...bytes.subarray(a * 16 + 12, a * 16 + 15)) > 0,
        );
      }
      maxOffset = Math.max(d, maxOffset);
      assert(d < 0.9, "Unsupported stem on " + key);
    }
    trees += roots.length;
    total += count;
  }
}
assert(trees > 0);
console.log({ trees, total, maxOffset });
