import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const [tag, ref = "poseOld", id = "0906"] = process.argv.slice(2);
const root = "checks/v37/";
const poses = (t) => JSON.parse(fs.readFileSync(root + t + "/poses.json"));
const samples = [];
for (let i = 0; i <= 20; i++) {
  const a = poses(tag)[i],
    b = poses(ref)[i];
  assert.deepEqual(a.eye, b.eye);
  assert.deepEqual(a.rocks, b.rocks);
  const raw = (t) =>
    sharp(root + t + "/" + id + "-" + i + ".png")
      .removeAlpha()
      .raw()
      .toBuffer();
  const [x, y] = await Promise.all([raw(ref), raw(tag)]);
  assert.equal(x.length, y.length);
  let total = 0,
    m = 0,
    tail = 0,
    l = 0,
    r = 0;
  for (let k = 3; k < x.length; k++) {
    let d = Math.abs(x[k] - y[k]);
    total += d;
    if (d > m) m = d;
    tail += d > 6;
    l += Math.abs(x[k] - x[k - 3]);
    r += Math.abs(y[k] - y[k - 3]);
  }
  samples.push({
    i,
    mae: total / y.length,
    peak: m,
    strong: tail / y.length,
    edge: r / l,
  });
}
fs.writeFileSync(root + tag + "/delta.json", JSON.stringify(samples, null, 2));
console.log(
  tag,
  "largest change",
  samples.toSorted((a, b) => b.mae - a.mae)[0],
  "min edge",
  Math.min(...samples.map((t) => t.edge)),
  "peak",
  Math.max(...samples.map((t) => t.peak)),
);
