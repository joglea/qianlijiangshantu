import assert from "node:assert/strict";
import sharp from "sharp";
import fs from "node:fs";
const [base, tag, ...ids] = process.argv.slice(2);
const path = (f) => "checks/v37/" + f + "/";
const data = (f) => JSON.parse(fs.readFileSync(path(f) + "profile.json"));
const before = data(base),
  after = data(tag);
const output = {};
function median(a) {
  return a.slice().sort((a, b) => a - b)[Math.floor(a.length * 0.5)];
}
for (const id of ids.length ? ids : Object.keys(after)) {
  const metrics = [];
  for (let i = 0; i < 3; i++) {
    const read = async (k) =>
      sharp(path(k) + id + "-" + i + ".png")
        .removeAlpha()
        .raw()
        .toBuffer();
    const [a, b] = await Promise.all([read(base), read(tag)]);
    assert.equal(a.length, b.length);
    let large = 0,
      total = 0,
      max = 0,
      prev = 0,
      next = 0;
    for (let j = 3; j < a.length; j++) {
      const d = Math.abs(a[j] - b[j]);
      max = Math.max(d, max);
      total += d;
      large += d > 12;
      prev += Math.abs(a[j] - a[j - 3]);
      next += Math.abs(b[j] - b[j - 3]);
    }
    metrics.push([
      +(total / b.length).toFixed(4),
      max,
      +(large / b.length).toFixed(5),
      +(next / prev).toFixed(4),
    ]);
  }
  const timings = [before[id], after[id]].map((s) => [
    s.vals.at(-1)?.[0],
    median(
      Object.values(
        s.vals.reduce((sums, [, ms, frame]) => {
          sums[frame] = (sums[frame] || 0) + ms;
          return sums;
        }, {}),
      ).slice(-12),
    ),
    median(s.dt),
  ]);
  output[id] = { metrics, timings };
  console.log(id, JSON.stringify(output[id]));
}
fs.writeFileSync(
  path(tag) + "comparison.json",
  JSON.stringify(output, null, 2),
);
