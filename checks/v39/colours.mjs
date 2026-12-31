import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = "checks/v39/";
const [tag] = process.argv.slice(2);
const json = (base, file) => JSON.parse(fs.readFileSync(base + file + ".json"));
const base = "checks/v38/review/",
  now = root + tag + "/";
const path = (n) => (n === "start-0" ? n + ".png" : n + ".jpg");
const read = async (d, file) =>
  sharp(d + file)
    .removeAlpha()
    .raw()
    .toBuffer();
const data = {};
const old = json(base, "survey")["back-180"],
  next = json(now, "survey")["back-180"];
const seams = json(now, "contacts");
const mask = await read("checks/v37/masks/", "back-180.jpg");
function directional(img) {
  // Average along both slopes before measuring the contrast across a stripe.
  // Fixed elevated cap only. Exclude the sky and separately painted faces.
  const w = 1430,
    slopes = [-0.5, 0.5, -1, 1],
    result = [];
  for (let dy of slopes) {
    let sum = 0,
      n = 0;
    for (let y = 264; y < 370; y++)
      for (let x = 1236; x < 1417; x++) {
        let signal = 0,
          valid = true;
        for (let k = -5; k <= 5 && valid; k++) {
          const centre = 3 * (x + k + w * (y + Math.round(k * dy)));
          for (let r of [-5, 0, 5]) {
            const i = centre + 3 * w * r;
            if (mask[i] < 148 || mask[i + 2] < 125 || mask[i + 1] > 125) {
              valid = false;
              break;
            }
            signal +=
              (r ? -0.5 : 1) *
              (0.25 * img[i] + 0.6 * img[i + 1] + 0.15 * img[i + 2]);
          }
        }
        if (valid) {
          sum += Math.abs(signal) / 11;
          n++;
        }
      }
    assert(n > 250);
    result.push([n, +(sum / n).toFixed(4)]);
  }
  return result;
}
data.diagonal = await Promise.all(
  [base, now].map(async (d) => directional(await read(d, path("back-180")))),
);
data.joint = [old.joint[1], next.joint[1]];
data.distant = [old.distant[1], next.distant[1]];
data.close = seams;
const fronts = await Promise.all(
  [base, now].map((d) => read(d, path("start-0"))),
);
let sum = 0;
assert(fronts[0].length === fronts[1].length);
for (let i = 0; i < fronts[0].length; i++)
  sum += Math.abs(fronts[0][i] - fronts[1][i]);
data.front = sum / fronts[0].length;
fs.writeFileSync(now + "report.json", JSON.stringify(data, null, 2));
console.log(data.diagonal, data.joint, data.distant, data.front);
console.log(
  Object.entries(seams).map(([k, v]) => [k, v.old.lit, v.now.lit, v.ratio]),
);
const total = (t) => t.reduce((r, v) => r + v[1], 0);
assert(
  total(data.diagonal[1]) < 0.975 * total(data.diagonal[0]),
  "diagonal stripe",
);
assert(data.joint[1].mean < data.joint[0].mean * 0.96, "visible seams");
assert(data.front < 0.45, "front colour shift");
for (let k of ["cutA", "cutB", "cutC", "cutD"]) {
  const { old, now, ratio } = seams[k];
  assert(ratio > 0.98 && ratio < 1.04, "lost contours " + k);
  // Four pixels remain at cutA. Also measure their excess colour plus
  // the lower-contrast rim, so an unchanged count alone cannot pass.
  assert(now.lit <= old.lit && now.sum < old.sum, "warm seam " + k);
  assert(now.band < old.band, "bright contour " + k);
}
