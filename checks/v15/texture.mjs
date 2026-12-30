import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const root = process.env.QIANLI_CHECK_DIR || "checks/v15/",
  old = process.env.QIANLI_BASELINE || "checks/v14/after/";
const scan = JSON.parse(fs.readFileSync(root + "after/slopes.json"));
const ids = Object.keys(scan.items);
const rows = {};
async function measure(file) {
  // Local structure tensor of the same 32 px patches in both captures.
  // Low coherence alone can also reflect noise, so retain gradient energy
  // and the actual images, and never describe this as a fidelity score.
  const {
    data,
    info: { width: w, height: h },
  } = await sharp(file)
    .greyscale()
    .blur(1.15)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(w, 480);
  assert.equal(h, 320);
  let count = 0,
    coherence = 0,
    energy = 0;
  const maxX = 448,
    maxY = 288;
  for (let y = 32; y < maxY; y += 32)
    for (let x = 32; x < maxX; x += 32) {
      let a = 0,
        b = 0,
        c = 0;
      for (let j = y; j < y + 32; j++)
        for (let i = x; i < x + 32; i++) {
          const k = i + j * w,
            dx = data[k + 1] - data[k - 1],
            dy = data[k + w] - data[k - w];
          a += dx * dx;
          b += dy * dy;
          c += dx * dy;
        }
      if (a + b > 0) {
        coherence += Math.hypot(a - b, 2 * c) / (a + b);
        energy += Math.sqrt((a + b) / 1024);
        count++;
      }
    }
  return {
    coherence: coherence / count,
    energy: energy / count,
    patches: count,
  };
}
let same = 0,
  count = 0;
for (const id of ids) {
  const dest = root + "after/" + id,
    previous = old + id;
  const read = (p) => fs.readFileSync(p + "-front.jpg");
  if (read(dest).equals(read(previous))) same++;
  const row = (rows[id] = {});
  for (const angle of ["brush", "macro"]) {
    const path = "-" + angle + ".jpg";
    const ref =
      (angle === "macro" && !process.env.QIANLI_BASELINE
        ? root + "before/" + id
        : previous) + path;
    const now = await measure(dest + path);
    if (now.patches !== 104 || now.energy < 1)
      console.warn("Check framing", id, angle, now);
    const before = fs.existsSync(ref) ? await measure(ref) : null;
    row[angle] = { before, now };
  }
  count += Object.keys(scan.items[id]).length;
}
const summary = { peaks: ids.length, same, images: count };
for (const angle of ["brush", "macro"]) {
  const samples = Object.values(rows)
    .map((o) => o[angle])
    .filter((q) => q.before);
  const mean = (k, stat) =>
    +(samples.reduce((s, q) => s + q[k][stat], 0) / samples.length).toFixed(4);
  summary[angle] = {
    pairs: samples.length,
    before: mean("before", "coherence"),
    after: mean("now", "coherence"),
    lower: samples.filter((q) => q.before.coherence > q.now.coherence).length,
    energyBefore: mean("before", "energy"),
    energyAfter: mean("now", "energy"),
  };
}
console.log(summary);
if (!process.argv.includes("--preview")) {
  assert(scan.passed && !scan.errors.length);
  assert.equal(ids.length, 128);
  assert.equal(same, 128);
  assert.equal(summary.images, /^checks\/v(1[789]|2[0123456])\/$/.test(root) ? 582 : 544);
  assert.equal(summary.macro.pairs, process.env.QIANLI_BASELINE ? 128 : 8);
  assert.equal(summary.brush.pairs, 128);
  fs.writeFileSync(
    root + "texture.json",
    JSON.stringify({ summary, rows, passed: true }, null, 1),
  );
}
