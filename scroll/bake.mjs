// Turn the survey into static geometry instructions. No Python libraries
// are needed beyond the standard library to read the existing shore survey.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import sharp from "sharp";
import { makeBrush } from "../valley/marks.mjs";
const dir = "public/scroll/";
fs.mkdirSync(dir, { recursive: true });
const json = (f) => JSON.parse(fs.readFileSync(f + ".json", "utf8"));
const { items, limits, width, height } = json("public/register/items");
const pigments = json("pigments31");
const shelves = JSON.parse(
  execFileSync(
    process.platform === "win32" ? "python" : "python3",
    [
      "-c",
      "import json; from ridges import SHELVES; print(json.dumps(SHELVES))",
    ],
    { encoding: "utf8" },
  ),
);
const profiles = fs
  .readFileSync("summits.py", "utf8")
  .split('PROFILES="""')[1]
  .split('"""')[0]
  .trim()
  .split(/\r?\n/);
const peaks = profiles.map((line) => {
  const [code, b, k, l, ...controls] = line.trim().split(/\s+/);
  const { id, box, name, panel } = items.find(
    (item) => item.id === "M-" + code,
  );
  const [x, y, w, h] = box;
  const readings = new Map(
    controls.slice(0, 11).map((q, i) => [10 * i, Number(q)]),
  );
  for (const t of controls.slice(11)) {
    const [x, y] = t.split(":").map(Number);
    readings.set(x, y);
  }
  const linework = Array.from(readings, ([u, v]) => [
    (x + (u * w) / 100) * 0.435 - 6000,
    (y + (v * h) / 100) * 0.435,
  ]).sort((a, b) => a[0] - b[0]);
  return {
    id,
    panel,
    name,
    top: linework,
    box: [x * 0.435 - 6000, y * 0.435, w * 0.435, h * 0.435],
    base: Number(b) * 1.2,
    k: +k / 100,
    run: +l / 100,
    palette: pigments[code],
  };
});
assert.equal(new Set(peaks.map((p) => p.id)).size, 128);
const transform = (curve) => curve.map(([x, y]) => [x * 1.2 - 6000, y * 1.2]);
const shores = shelves.map(([t, b, k], i) => ({
  id: "岸" + i,
  top: transform(t),
  foot: transform(b),
  k,
  run: 1.19,
  base: 0,
}));
const objects = items
  .filter(
    (o) =>
      "THKBPQVIL".includes(o.type) &&
      (!"THP".includes(o.type) || o.scope === "单件"),
  )
  .map((o) => {
    const [x, y, w, h] = o.box.map((q, i) => q * 0.435 - (i === 0 ? 6000 : 0));
    return {
      id: o.id,
      name: o.name,
      type: o.type,
      x: x + w / 2,
      v: y + h,
      w,
      h,
    };
  });
// Split the full-resolution pigment into overlapping windows. The shader
// samples in physical coordinates, independently of panel boundaries.
const step = 3792,
  pad = 66;
const pages = [];
for (let i = 0; i < 10; i++) {
  const left = limits[0] + step * i - pad;
  const w = Math.min(width - left, step + 2 * pad);
  pages.push({ left, w });
}
const model = { peaks, shores, objects, pages, step, limits, width, height };
fs.writeFileSync(
  dir + "model.json",
  JSON.stringify(model, (k, x) => (typeof x === "number" ? +x.toFixed(5) : x)),
);
console.log(peaks.length, shores.length, objects.length, pages);
if (!process.argv.includes("--survey-only")) {
  const src = "reference/scroll.jpg";
  await sharp(src)
    .extract({ left: 1880, top: 0, width: 37414, height: 1600 })
    .resize(1450, 75, { fit: "fill" })
    .jpeg({ quality: 95 })
    .toFile(dir + "ribbon.jpg");
  const meta = await sharp(src).metadata();
  assert.equal(meta.width, width);
  assert.equal(meta.height, height);
  for (const [i, { left, w }] of pages.entries())
    await sharp(src)
      .extract({ left, top: 0, width: w, height })
      .jpeg({ quality: 98, chromaSubsampling: "4:4:4" })
      .toFile(dir + i + ".jpg");
  if (fs.existsSync("public/valley/marks.jpg"))
    fs.copyFileSync("public/valley/marks.jpg", dir + "marks.jpg");
  else await makeBrush(dir);
}
