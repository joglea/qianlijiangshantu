import { ends } from "../../rock-grain.js";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
const rows = {};
const atlas = "public/atlas/";
for (const file of fs
  .readdirSync(atlas)
  .filter((s) => /^(peak|rock)\d+\.gsp$/.test(s))) {
  const src = gunzipSync(fs.readFileSync(atlas + file));
  const n = src.length / 16;
  const raw = new Uint8Array(n * 16);
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < n; i++) raw[i * 16 + j] = src[i + n * j];
  const { bytes, total } = ends(raw, n);
  assert.equal((total - n) % 2, 0);
  assert.deepEqual(bytes.subarray(0, n * 16), raw);
  for (let i = n * 16; i < total * 16; i += 16) {
    assert(bytes[i + 3] > 0 && bytes[i + 12] && bytes[i + 13] && bytes[i + 14]);
    for (const j of [5, 7, 9]) assert.notEqual(bytes[i + j] & 124, 124);
  }
  rows[file] = { base: n, tips: total - n };
}
const group = (k) => Object.keys(rows).filter((s) => s.startsWith(k));
const summary = Object.fromEntries(
  ["peak", "rock"].map((k) => [
    k,
    {
      count: group(k).length,
      withTips: group(k).filter((s) => rows[s].tips > 0).length,
      added: group(k).reduce((s, t) => s + rows[t].tips, 0),
    },
  ]),
);
assert.equal(summary.peak.count, 128);
console.log(summary);
fs.writeFileSync(
  "checks/v13/relief.json",
  JSON.stringify({ summary, rows, passed: true }, null, 1),
);
