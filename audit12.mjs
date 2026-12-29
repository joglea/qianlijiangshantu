// Repeat the worker algorithm over every registered single tree, hall and boat.
import { refine } from "./filaments.js";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const json = (path) => JSON.parse(fs.readFileSync(path));
const objects = Object.fromEntries(
  json("public/register/items.json").items.map((o) => [o.id, o]),
);
const book = json("close-index.json"),
  motion = json("motion.json");
const records = {},
  summary = {
    H: 0,
    T: 0,
    B: 0,
    capped: [],
    hull: 0,
    roof: 0,
    leaves: 0,
    largest: 0,
    animated: 0,
  };
for (const [key, rows] of Object.entries(book)) {
  const tile = gunzipSync(fs.readFileSync("public/atlas/" + key + ".gsp"));
  const total = tile.length / 16;
  for (const entry of rows) {
    const [id, start, n] = entry,
      model = objects[id].model;
    assert(
      key === model.key &&
        start === model.offset &&
        n === model.count &&
        start + n <= total,
    );
    const data = new Uint8Array(n * 16);
    for (let k = 0; k < 16; k++)
      for (let i = 0; i < n; i++)
        data[i * 16 + k] = tile[k * total + start + i];
    const budget = id[0] === "T" ? 208000 : 310000;
    const { count, actor, tiles, leaves, strokes, planks, buffer } = refine({
      entry,
      data,
      origin: model.origin,
      budget,
    });
    if (id[0] !== "H") {
      assert(
        actor > 1 &&
          motion.ranges[key].some(
            ([lo, hi, a]) => lo <= start && hi >= start + n && actor === a,
          ),
      );
      summary.animated++;
    }
    if (count === budget) summary.capped.push(id);
    assert(count > 0 && count <= budget && buffer.byteLength >= count * 16);
    const a = new Uint8Array(buffer);
    for (let j = 0; j < 16 * count; j += 16) {
      if (
        !a[j + 3] ||
        !a[j + 12] ||
        !a[j + 13] ||
        !a[j + 14] ||
        (a[j + 5] & 124) === 124 ||
        (a[j + 7] & 124) === 124 ||
        (a[j + 9] & 124) === 124
      )
        throw Error(id + " invalid " + j);
    }
    records[id] = { count, tiles, leaves, strokes, planks, actor };
    summary[id[0]]++;
    if (tiles) summary.roof++;
    if (planks) summary.hull++;
    if (leaves) summary.leaves++;
    summary.largest = Math.max(summary.largest, count);
    if (Object.keys(records).length % 250 === 0)
      console.log(Object.keys(records).length);
  }
}
assert.equal(summary.animated, 2339);
assert.equal(summary.H, 172);
assert.equal(summary.T, 2281);
assert.equal(summary.B, 58);
assert.equal(summary.hull, 58);
fs.writeFileSync(
  "checks/v13/audit.json",
  JSON.stringify({ summary, records, passed: true }, null, 1),
);
console.log({ ...summary, capped: summary.capped.length });
