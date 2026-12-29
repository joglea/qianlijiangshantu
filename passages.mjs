import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const read = (name) => JSON.parse(fs.readFileSync(name));
const old = read("v7-blocked.json"),
  now = read("checks/v8/sight.json"),
  earth = read("checks/v8/earth.json");
const items = read("public/register/items.json").items;
const ids = Object.keys(old),
  base = "checks/v8/",
  dest = "public/register/passes/";
const partial = process.argv.includes("--partial");
fs.mkdirSync(dest, { recursive: true });
const { data, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
const rows = [];
let tiles = [];
for (let [i, id] of ids.entries()) {
  const o = items.find((o) => o.id === id);
  const [x, y, w, h] = o.box,
    width = Math.round(Math.max(148, 2.3 * w, 2.4 * h)),
    height = Math.round(width * 0.68);
  const left = Math.max(
    0,
    Math.min(info.width - width, Math.round(x + w / 2 - width * 0.5)),
  );
  const top = Math.max(
    0,
    Math.min(info.height - height, Math.round(y + h / 2 - height * 0.5)),
  );
  const layers = Object.keys(earth[id]);
  const notes = [];
  if (layers.some((k) => k.startsWith("peak"))) notes.push("山体坡面");
  if (layers.some((k) => k.startsWith("shore"))) notes.push("岸坡");
  if (layers.some((k) => k.startsWith("rock"))) notes.push("山石地表");
  const angle = read("sightlines.json")[id];
  const label = { T: "树根", K: "石脚", H: "屋基" }[id[0]];
  const view = angle
    ? angle.every(Boolean)
      ? "横竖屏"
      : angle[0]
        ? "横屏"
        : "竖屏"
    : "";
  rows.push({
    id,
    title: o.name,
    score: [0, 1].map(
      (i) => old[id][i][1].toFixed(3) + " → " + now[id][i][1].toFixed(3),
    ),
    box: [
      ((x - left) * 100) / width,
      ((y - top) * 100) / height,
      (w * 100) / width,
      (h * 100) / height,
    ],
    uncertain: o.confidence === "待辨",
    change:
      "以" +
      label +
      "为基准，修整附近的" +
      notes.join("、") +
      "。" +
      (view ? "重新选择了" + view + "近飞角度。" : "") +
      (o.confidence === "待辨"
        ? "仅在直接查看时显示，尚不能确认是独立的一株。"
        : ""),
  });
  if (!fs.existsSync(base + "after/" + id + ".jpg") && partial) break;
  const crop = sharp(data, { raw: info }).extract({ left, top, width, height });
  await crop
    .resize({ width: 510 })
    .webp({ quality: 95 })
    .toFile(dest + id + "-ink.webp");
  const outputs = [];
  for (const [stage, n] of [
    ["before", 7],
    ["after", 8],
  ]) {
    const f = base + stage + "/" + id + ".jpg";
    const image = sharp(f);
    await image.webp({ quality: 92 }).toFile(dest + id + "-" + n + ".webp");
    outputs.push(await image.resize(222, 139).png().toBuffer());
  }
  const slot = i % 20,
    px = (slot % 4) * 450,
    py = Math.floor(slot / 4) * 160;
  const title = Buffer.from(
    '<svg width="446" height="20"><text fill="#17382f" font-size="15" font-family="Arial" x="3" y="16">' +
      id +
      "   /   " +
      rows.at(-1).score[0] +
      "</text></svg>",
  );
  tiles.push(
    { left: px, top: py, input: title },
    { left: px, top: py + 20, input: outputs[0] },
    { left: px + 224, top: py + 20, input: outputs[1] },
  );
  if (slot === 19 || i === ids.length - 1) {
    await sharp({
      create: {
        width: 1800,
        height: (Math.floor(slot / 4) + 1) * 160,
        channels: 3,
        background: "#f1ecde",
      },
    })
      .composite(tiles)
      .jpeg({ quality: 94 })
      .toFile(base + "panel" + Math.floor(i / 20) + ".jpg");
    tiles = [];
  }
}
if (!partial) {
  for (let stage of ["before", "after"]) {
    const report = read(base + stage + "/record.json");
    assert(report.passed);
    for (const id of ids) assert(report.shots[id].clearance > 0);
  }
  assert.equal(rows.length, 104);
  fs.writeFileSync(dest + "data.json", JSON.stringify(rows));
  console.log(rows.length);
}
