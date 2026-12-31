import { packSplats } from "../../splat-pack.js";
import { gunzipSync } from "node:zlib";
import fs from "node:fs";
import assert from "node:assert/strict";
import { half } from "../../order-grid.js";
const totals = { near: 0, shore: 0, far: 0 },
  read = (f) => gunzipSync(fs.readFileSync("public/atlas/" + f));
for (let i = 0; i < 36; i++) {
  const id = String(i).padStart(2, "0");
  for (const layer of Object.keys(totals)) {
    const key = layer + id,
      data = read((layer === "shore" ? "near" : layer) + id + ".gsp");
    const shore = layer === "shore" ? read(key + ".gsz") : null;
    const ledge = key === "shore34" ? read("ledge34.gsz") : null;
    const { n, bytes, total, fill } = packSplats({ key, data, shore, ledge });
    assert.equal(total, n + fill);
    totals[layer] += fill;
    if (!shore)
      for (let j = 0; j < 16; j++)
        for (let k = 0; k < n; k++)
          if (bytes[k * 16 + j] !== data[k + j * n])
            assert.fail("registered colour or position changed: " + key);
    const h = new Uint16Array(bytes.buffer);
    for (let j = n; j < total; j++) {
      const y = 100 + half[h[j * 8 + 3]],
        z = half[h[j * 8 + 4]];
      assert(y > 2 && z > -469 && Number.isFinite(y + z));
      assert(
        bytes[j * 16 + 3] > 230 &&
          Math.min(...bytes.subarray(j * 16 + 12, j * 16 + 15)) > 0,
      );
    }
  }
}
console.log(totals);
assert(totals.near > 0 && totals.shore > 0 && totals.far > 0);
