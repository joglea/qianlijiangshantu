import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = process.env.QIANLI_CHECK_DIR || "checks/v37/",
  base = root + "final/",
  pairs = [];
for (const id of ["home-390", "home-1200", "0906-1200"]) {
  const sample = JSON.parse(fs.readFileSync(base + "turn-" + id + ".json"));
  for (const i of [3, 10, 13, 18, 20, 24, 28, 30, 32, 36, 38, 43, 50]) {
    if (i >= sample.results.length) continue;
    const name = "turn-" + id + "-" + i;
    const [a, b] = await Promise.all(
      [0, 1].map((n) =>
        sharp(base + name + "-" + n + ".jpg")
          .removeAlpha()
          .raw()
          .toBuffer(),
      ),
    );
    assert.equal(a.length, b.length);
    const delta = [0, 0, 0];
    let total = 0,
      large = 0;
    for (let j = 0; j < a.length; j++) {
      const d = a[j] - b[j];
      delta[j % 3] += d;
      total += Math.abs(d);
      large += Math.abs(d) > 16;
    }
    const shift = delta.map((v) => (v * 3) / a.length);
    pairs.push({ name, mae: total / a.length, shift, large: large / a.length });
  }
}
const result = {
  n: pairs.length,
  worst: pairs.toSorted((a, b) => b.mae - a.mae)[0],
  maxShift: Math.max(...pairs.flatMap((t) => t.shift.map(Math.abs))),
  pairs,
};
console.log(result.n, result.worst, result.maxShift);
fs.writeFileSync(root + "colours.json", JSON.stringify(result, null, 2));
assert.equal(result.n, 35);
assert(
  result.maxShift < 1 && result.worst.mae < 2,
  "Check paired camera colours",
);
