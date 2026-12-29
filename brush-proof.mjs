// Assemble live Spark captures. The single-peak gallery adapts the frame
// to each model. Flight poses are recorded separately for both versions.
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const dir = "checks/v10/";
const load = (path) => JSON.parse(fs.readFileSync(dir + path));
const reports = ["v9", "v10"].map((key) => load(key + "/report.json"));
assert(reports.every((x) => x.passed));
const table = {};
for (const key of Object.keys(reports[0].info)) {
  const [a, b] = reports.map((x) => x.info[key]);
  if (key.startsWith("fly-")) {
    const shift = Math.hypot(...b.eye.map((x, i) => x - a.eye[i]));
    table[key] = {
      shift,
      deltaSpan: Math.abs(a.span - b.span),
      clearance: b.clearance,
    };
    assert(shift < 0.18 && Math.abs(a.span - b.span) < 0.18 && b.clearance > 0);
  }
}
const tests = [
  ["0801-flank", "群山主峰 · 侧后方"],
  ["0301-back", "背坡 · 皴纹与坡脚"],
  ["0405-detail", "山石 · 近看笔触"],
];
const flight = [
  ["fly-0801", "群山主峰 · 近飞"],
  ["fly-1106", "低岭 · 贴近山坡"],
  ["fly-1207", "峡中青峰 · 右岸山肩"],
];
const label = (content, header = false) =>
  Buffer.from(
    '<svg width="2156" height="' +
      (header ? 90 : 58) +
      '" xmlns="http://www.w3.org/2000/svg">' +
      (header ? '<rect width="2156" height="90" fill="#163e36"/>' : "") +
      '<g font-family="Microsoft YaHei,SimSun,sans-serif" fill="' +
      (header ? "#f7ecce" : "#713d22") +
      '" font-size="' +
      (header ? 32 : 25) +
      '">' +
      content +
      "</g></svg>",
  );
for (const [name, rows] of [
  ["slope", tests],
  ["flight", flight],
]) {
  const parts = [
    {
      input: label(
        '<text x="24" y="57">千里江山图　·　第九版</text><text x="1092" y="57">千里江山图　·　第十版</text>',
        true,
      ),
      left: 0,
      top: 0,
    },
  ];
  for (let [i, [view, title]] of rows.entries()) {
    const y = 90 + i * 818;
    parts.push({
      input: label(
        '<text x="20" y="39">0' + (i + 1) + "　" + title + "</text>",
      ),
      left: 0,
      top: y,
    });
    for (let [k, v] of ["v9", "v10"].entries()) {
      const file = dir + v + "/" + view + ".png";
      assert((await sharp(file).metadata()).width === 1050);
      parts.push({ input: file, left: 20 + k * 1066, top: y + 58 });
    }
  }
  const out = dir + name + ".jpg";
  await sharp({
    create: {
      width: 2156,
      height: 90 + 3 * 818,
      channels: 3,
      background: "#f6f0e1",
    },
  })
    .composite(parts)
    .jpeg({ quality: 96 })
    .toFile(out);
  await sharp(out)
    .resize(940)
    .jpeg({ quality: 93 })
    .toFile(dir + name + "-small.jpg");
}
fs.writeFileSync(
  dir + "plates.json",
  JSON.stringify(
    {
      passed: true,
      flight: table,
      peaks: Object.keys(reports[0].info).filter((x) => !x.startsWith("fly-"))
        .length,
    },
    null,
    1,
  ),
);
