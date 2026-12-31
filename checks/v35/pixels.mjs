// Full images, no JPEG compression. Reject visible holes and edge loss,
// allowing for equal-depth GPU lanes to be exchanged as groups shrink.
import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const [a, b] = process.argv.slice(2);
const names = fs
  .readdirSync("checks/v35/" + b)
  .filter((n) => n.endsWith("-0.png"));
assert(names.length >= 8 && names.length % 8 === 0);
for (const name of names) {
  const frame = (dir) =>
    sharp("checks/v35/" + dir + "/" + name)
      .removeAlpha()
      .raw()
      .toBuffer();
  const [p, q] = await Promise.all([frame(a), frame(b)]);
  assert.equal(p.length, q.length);
  let sum = 0,
    large = 0,
    ref = 0,
    edge = 0;
  for (let i = 3; i < p.length; i++) {
    let d = Math.abs(p[i] - q[i]);
    sum += d;
    if (d > 20) large++;
    ref += Math.abs(p[i] - p[i - 3]);
    edge += Math.abs(q[i] - q[i - 3]);
  }
  console.log(name, (sum / p.length).toFixed(5), large, edge / ref);
  assert(
    sum / p.length < 0.15 &&
      large / p.length < 0.0001 &&
      edge / ref > 0.997 &&
      edge / ref < 1.003,
  );
}
