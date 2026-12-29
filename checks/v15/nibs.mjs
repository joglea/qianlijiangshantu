import { ends } from "../../rock-grain.js";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

const rows = {},
  histogram = new Uint32Array(256),
  after = new Uint32Array(256);
const summary = { peaks: 0, beds: 0, marks: 0, base: 0, added: 0 };
for (const name of fs
  .readdirSync("public/atlas")
  .filter((s) => /^(peak|rock)\d+\.gsp$/.test(s))) {
  const src = gunzipSync(fs.readFileSync("public/atlas/" + name));
  const n = src.length / 16,
    raw = new Uint8Array(src.length);
  for (let k = 0; k < 16; k++)
    for (let i = 0; i < n; i++) raw[i * 16 + k] = src[k * n + i];
  const { bytes, total } = ends(raw, n);
  assert.deepEqual(bytes.subarray(0, raw.length), raw);
  let added = 0,
    marks = 0;
  for (let i = 0; i < n; i++) {
    const j = 16 * i,
      gap = raw[j + 12] - raw[j + 13];
    if (raw[j + 12] < 126 || gap < 13 || raw[j + 3] < 24) continue;
    marks++;
    added += gap >= 26 ? 6 : gap >= 20 ? 4 : 2;
    histogram[gap]++;
  }
  assert.equal(added, total - n);
  for (let i = n; i < total; i++) {
    const j = i * 16,
      gap = bytes[j + 12] - bytes[j + 13];
    assert(bytes[j + 3] && bytes[j + 12] && bytes[j + 13] && bytes[j + 14]);
    for (const k of [5, 7, 9]) assert.notEqual(bytes[j + k] & 124, 124);
    assert(gap <= 14 && gap >= 0);
    after[gap]++;
  }
  rows[name] = { n, marks, added };
  if (name.startsWith("peak")) {
    summary.peaks++;
    assert(marks > 0);
  } else summary.beds++;
  summary.marks += marks;
  summary.base += n;
  summary.added += added;
}
function ratio(h, level) {
  let k = h.reduce((s, n) => s + n, 0) * level;
  for (let i = 0; i < 256; i++)
    if ((k -= h[i]) <= 0) return +Math.exp((i * 21) / 254).toFixed(3);
}
assert.equal(summary.peaks, 128);
summary.inputP90 = ratio(histogram, 0.9);
summary.newP90 = ratio(after, 0.9);
summary.newMax = ratio(after, 1);
assert(summary.newMax < 3.2);
console.log(summary);
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v15/") + "nibs.json",
  JSON.stringify({ summary, rows, passed: true }, null, 1),
);
