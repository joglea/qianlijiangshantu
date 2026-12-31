import sharp from "sharp";
import assert from "node:assert/strict";
import fs from "node:fs";
const reference = "rim-old",
  stage = process.argv[2];
async function line(tag) {
  const { data, info } = await sharp("checks/v31/" + tag + "/0801-side.jpg")
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 569);
  // Two stretches of the observed hairline on the left shoulder.
  const rows = [];
  for (const [x0, x1, y0, y1] of [
    [151, 168, 220, 288],
    [174, 214, 95, 151],
  ]) {
    for (let y = y0; y < y1; y++) {
      let drop = 0;
      for (let x = x0; x < x1; x++) {
        let i = y * info.width + x;
        drop = Math.max(drop, Math.min(data[i - 2], data[i + 2]) - data[i]);
      }
      rows.push(drop);
    }
  }
  return {
    contrast: rows.reduce((a, b) => a + b) / rows.length,
    deep: rows.filter((x) => x > 40).length,
  };
}
const old = await line(reference),
  now = await line(stage);
console.log({ old, now });
for (const id of ["0801", "0803", "0906", "0507", "0101"]) {
  const read = (t) =>
    fs.readFileSync("checks/v31/" + t + "/" + id + "-front.jpg");
  assert(read(stage).equals(read(reference)), id + " front changed");
}
assert(
  now.deep < old.deep * 0.68 && now.contrast < old.contrast * 0.87,
  "Unbroken dark shoulder seam",
);
