import { packSplats } from "../../splat-pack.js";
import fs from "node:fs";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { DataUtils } from "three";
const seats = JSON.parse(fs.readFileSync("foundations.json")),
  cat = JSON.parse(fs.readFileSync("catalog.json"));
const ids = new Set();
let count = 0;
for (const [key, items] of Object.entries(seats)) {
  const [, origin, , size, draft] = cat.find((v) => v[0] === key);
  for (const k of draft ? [key, "draft" + key] : [key]) {
    const data = gunzipSync(fs.readFileSync("public/atlas/" + k + ".gsp"));
    const { bytes, total, n } = packSplats({ key: k, data, indexed: true });
    assert.equal(n, k === key ? size : draft);
    assert(total > n, "Missing supports in " + k);
    for (let i = 0; i < n; i += 73)
      for (let j = 0; j < 16; j++)
        assert.equal(
          bytes[16 * i + j],
          data[n * j + i],
          "changed registered building",
        );
    const f = DataUtils.fromHalfFloat,
      h = new Uint16Array(bytes.buffer);
    const extra = [];
    for (let i = n; i < total; i++) {
      const p = origin.map((v, j) => v + f(h[i * 8 + 2 + j]));
      assert(
        p.every(Number.isFinite) &&
          bytes[i * 16 + 3] > 0 &&
          bytes.subarray(i * 16 + 12, i * 16 + 15).every((v) => v > 0),
      );
      extra.push(p);
    }
    for (const [id, x, y, z, rx, rz, floor, dx, dz, wood] of items) {
      ids.add(id);
      const near = extra.filter(
        (p) =>
          Math.abs(p[0] - x) <= rx * 3 + Math.abs(dx) + 2 &&
          Math.abs(p[2] - z) <= rz * 3 + Math.abs(dz) + 2,
      );
      for (let v = floor; v <= y; v += 0.67) {
        let u = (y - v) / (y - floor);
        const gap = near.some(
          ([a, b, c]) =>
            Math.abs(v - b) < 0.89 &&
            Math.abs(a - x - u * dx) < rx * 1.3 + 2 &&
            Math.abs(c - z - u * dz) < rz * 1.35 + 2,
        );
        assert(gap, id + " isolated foundation at " + v);
      }
      assert(
        near.some(
          ([a, b, c]) =>
            Math.abs(b - y) < 0.48 &&
            Math.abs(a - x) < rx &&
            Math.abs(c - z) < rz,
        ),
        id + " floating sill",
      );
      assert(
        near.some(
          ([a, b, c]) =>
            Math.abs(b - floor) < 0.8 &&
            Math.abs(a - x - dx) < 1.45 &&
            Math.abs(c - z - dz) < 1.45,
        ),
        id + " missing terrain anchor",
      );
    }
    if (k === key) count += total - n;
  }
}
assert(ids.has("H-0806") && ids.has("H-0703"));
console.log({ count, houses: ids.size, groups: Object.keys(seats).length });
