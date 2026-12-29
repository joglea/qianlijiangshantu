// Compare colour distributions, not registration. Measure each mountain
// separately and matte the silk with two row-edge background samples.
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const root = "checks/v16/";
const ids = Object.keys(
  JSON.parse(fs.readFileSync(root + "after/slopes.json")).items,
);
const norm = () => new Float64Array(256);
async function bins(file) {
  const {
    data: p,
    info: { width: w, height: h },
  } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const hist = [norm(), norm(), norm()];
  let count = 0;
  for (let y = 0; y < h; y++) {
    const start = y * w * 3;
    const bg = [0, 1, 2].map((c) => {
      let sum = 0;
      for (let x = 0; x < 9; x++)
        sum += p[start + 3 * x + c] + p[start + 3 * (w - x - 1) + c];
      return sum / 18;
    });
    for (let i = start; i < start + 3 * w; i += 3) {
      const r = p[i],
        g = p[i + 1],
        b = p[i + 2];
      if ((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2 < 36 ** 2)
        continue;
      hist[0][Math.round(0.26 * r + 0.6 * g + 0.14 * b)]++;
      hist[1][Math.round((b - r + 255) * 0.5)]++;
      hist[2][Math.round((g - (b + r) / 2 + 255) * 0.5)]++;
      count++;
    }
  }
  assert(count > 300, file);
  for (const arr of hist) {
    let sum = 0;
    for (let i = 0; i < arr.length; i++) arr[i] = (sum += arr[i]) / count;
  }
  return hist;
}
function distance(a, b) {
  return (
    a.reduce(
      (s, t, i) => s + t.reduce((m, x, j) => m + Math.abs(x - b[i][j]), 0),
      0,
    ) / 3
  );
}
const rows = {};
for (const id of ids) {
  const [front, old, now] = await Promise.all(
    [
      root + "after/" + id + "-front.jpg",
      "checks/v15/after/" + id + "-back.jpg",
      root + "after/" + id + "-back.jpg",
    ].map(bins),
  );
  rows[id] = { before: distance(front, old), after: distance(front, now) };
}
const mean = (k) =>
  +(ids.reduce((s, id) => s + rows[id][k], 0) / ids.length).toFixed(3);
const summary = {
  peaks: ids.length,
  closer: ids.filter((id) => rows[id].after < rows[id].before).length,
  before: mean("before"),
  after: mean("after"),
};
console.log(summary);
console.log(
  "Review",
  ids
    .sort(
      (x, y) =>
        rows[y].after - rows[y].before - (rows[x].after - rows[x].before),
    )
    .slice(0, 9),
);
if (!process.argv.includes("--preview")) {
  assert.equal(summary.peaks, 128);
  assert(summary.after < summary.before);
  fs.writeFileSync(
    root + "palette.json",
    JSON.stringify({ summary, rows, passed: true }, null, 1),
  );
}
