import sharp from "sharp";
import assert from "node:assert/strict";
import fs from "node:fs";
const root = "checks/v32/",
  stage = process.argv[2];
const rows = [];
for (const [frame, x0, y0, x1, y1] of [
  ["back-180", 0.09, 0.65, 0.95, 0.89],
  ["slant-138", 0.32, 0.58, 0.89, 0.91],
  ["crest-166", 0.08, 0.6, 0.89, 0.92],
  ["back2-193", 0.08, 0.6, 0.89, 0.92],
  ["start-0", 0, 0, 1, 1],
]) {
  const read = (tag) =>
    sharp(root + tag + "/" + frame + (frame === "start-0" ? ".png" : ".jpg"))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const [
    {
      data: base,
      info: { width: w, height: h },
    },
    { data: p },
    mask,
  ] = await Promise.all([
    read("old-scene"),
    read(stage),
    frame === "start-0" ? null : read("masks"),
  ]);
  const id = mask?.data;
  if (id) assert.equal(id.length, base.length);
  assert.equal(base.length, p.length);
  let old = 0,
    now = 0,
    edge0 = 0,
    edge = 0,
    diff = 0,
    n = 0,
    region = 0;
  for (let y = Math.ceil(h * y0); y < h * y1; y++)
    for (let x = Math.max(1, Math.ceil(w * x0)); x < w * x1; x++) {
      const j = (y * w + x) * 3;
      const warm = (a) => Number(a[j] - a[j + 1] > 14 && a[j] - a[j + 2] > 42);
      n++;
      diff +=
        Math.abs(p[j] - base[j]) +
        Math.abs(p[j + 1] - base[j + 1]) +
        Math.abs(p[j + 2] - base[j + 2]);
      edge0 += Math.abs(base[j + 1] - base[j - 2]);
      edge += Math.abs(p[j + 1] - p[j - 2]);
      // Fixed V31 semantic mask. Measure just the exposed registered bank,
      // excluding the bare parchment, footpaths and independent peak models.
      if (id && id[j] - id[j + 1] > 104 && id[j] - id[j + 2] > 80) {
        region++;
        old += warm(base);
        now += warm(p);
      }
    }
  rows.push({
    frame,
    region,
    old,
    now,
    mae: +(diff / (3 * n)).toFixed(3),
    edges: +(edge / edge0).toFixed(4),
  });
}
console.table(rows);
fs.writeFileSync(root + stage + "/seams.json", JSON.stringify(rows));
const front = rows.pop();
assert(
  front.mae < 0.7 && front.edges > 0.985 && front.edges < 1.015,
  "Frontal image changed",
);
assert(
  rows.every((r) => r.region > 500 && r.edges > 0.95 && r.now < r.old * 0.7),
  "The exposed ochre cut still dominates these shoulders",
);
