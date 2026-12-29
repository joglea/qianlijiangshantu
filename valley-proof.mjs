// Two static site builds captured through the real viewer at the same poses.
import sharp from "sharp";
import fs from "node:fs";
import assert from "node:assert/strict";
const dir = "checks/v9/";
const read = (k) => JSON.parse(fs.readFileSync(dir + k + "-poses.json"));
const after = read("v9"),
  before = read("v8");
assert.deepEqual(after, before);
const parts = [];
const shots = ["side", "peak", "rock"];
const names = ["群山侧望", "主峰背坡", "峭壁近观"];
const header = Buffer.from(
  `<svg width="2328" height="96" xmlns="http://www.w3.org/2000/svg"><rect width="2328" height="96" fill="#113d35"/><g fill="#f9edcf" font-family="Microsoft YaHei,SimSun,sans-serif" font-size="32"><text x="32" y="60">千里江山图　／　第八版</text><text x="1182" y="60">千里江山图　／　第九版</text></g></svg>`,
);
parts.push({ input: header, left: 0, top: 0 });
for (let [i, q] of shots.entries()) {
  const y = 96 + i * 854;
  parts.push({
    input: Buffer.from(
      `<svg width="2328" height="60" xmlns="http://www.w3.org/2000/svg"><text x="25" y="42" font-family="Microsoft YaHei,SimSun,sans-serif" font-size="26" fill="#6b492c">0${i + 1}　${names[i]}　·　同机位网页实拍</text></svg>`,
    ),
    top: y,
    left: 0,
  });
  for (let [col, name] of ["v8", "v9"].entries()) {
    const input = dir + "wide-" + name + "-" + q + ".jpg";
    const { width, height } = await sharp(input).metadata();
    assert(width === 1140 && height === 778);
    parts.push({ input, top: y + 60, left: 16 + 1156 * col });
  }
}
const out = dir + "wide-valleys.jpg";
await sharp({
  create: {
    width: 2328,
    height: 96 + 3 * 854,
    channels: 3,
    background: "#f2eddc",
  },
})
  .composite(parts)
  .jpeg({ quality: 96 })
  .toFile(out);
await sharp(out)
  .resize(980)
  .jpeg({ quality: 94 })
  .toFile(dir + "wide-comparison.jpg");
fs.writeFileSync(
  dir + "valleys.json",
  JSON.stringify({ passed: true, poses: after }, null, 1),
);
