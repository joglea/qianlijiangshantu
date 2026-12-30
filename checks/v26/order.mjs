// Exercise the small Spark build transform against row boundaries and
// transferable worker results. No WebGL readbacks in the timed run.
import assert from "node:assert/strict";
import fs from "node:fs";
import config from "../../vite.config.js";
const plugin = config.plugins.find((p) => p.name === "spark-active-order");
const id = "/node_modules/@sparkjsdev/spark/dist/spark.module.js";
const shaderPath = import.meta.resolve("@sparkjsdev/spark");
const input = fs.readFileSync(new URL(shaderPath), "utf8");
assert(plugin.transform(input, id).code.includes("const usedRows"));
assert.equal(plugin.transform(input, "/another-module.js"), undefined);
const transformed = plugin.transform(
  `
 const ordering = new Uint32Array(this.maxSplats);
 const result=sort(ordering), rows=this.maxSplats/16384,renderer={};
 if (!this.orderingTexture) this.orderingTexture={image:{data:result.ordering}};
 else {
   if (!renderer) throw Error("renderer");
   else uploadU32DataTextureRows(renderer, this.orderingTexture, 4096, rows, result.ordering);
 }
`,
  id,
);
const exchange = new Function(
  "sort",
  "uploadU32DataTextureRows",
  transformed.code,
);
const state = { maxSplats: 16384 * 3 };
let previous,
  seen = 0,
  reused = 0;
for (const count of [
  8,
  100,
  0,
  1,
  16383,
  16384,
  16385,
  16384 * 3,
  0,
  40100,
  93300,
  1,
]) {
  if (count > state.maxSplats) state.maxSplats = 16384 * 6;
  state.activeSplats = count;
  let rows = 0;
  const expect = count + seen++;
  const old = state.orderingTexture?.image.data;
  exchange.call(
    state,
    (ordering) => {
      if (previous?.length === state.maxSplats) {
        assert.equal(ordering, previous);
        reused++;
      }
      assert.notEqual(ordering, old);
      const copy = structuredClone(ordering, { transfer: [ordering.buffer] });
      copy.fill(expect, 0, count);
      return { ordering: copy };
    },
    (renderer, texture, width, uploaded, data) => {
      assert.equal(width, 4096);
      assert(data.length >= uploaded * width * 4);
      assert(uploaded > 0);
      assert.equal(data[count - 1], expect);
      rows = uploaded;
    },
  );
  previous = old;
  assert.equal(rows, old ? Math.ceil(count / 16384) : 0);
  if (count) assert.equal(state.orderingTexture.image.data[count - 1], expect);
  if (old) assert(old.byteLength);
}
assert(reused >= 7);
console.log(
  "Verified active rows, worker transfers and spare reuse",
  seen,
  reused,
);
