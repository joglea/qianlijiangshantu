// Assemble same-camera screen grabs. No magnification, sharpening or repaint.
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const root = "checks/v12/";
const read = (name) => JSON.parse(fs.readFileSync(root + name + ".json"));
const a = read("before/record"),
  b = read("after/record"),
  matched = [],
  visible = {};
assert(a.passed && b.passed);
for (const [id, v] of Object.entries(a.views)) {
  const w = b.views[id];
  for (const key of ["eye", "target", "span", "mode"])
    assert.deepEqual(v[key], w[key], id + " " + key);
  matched.push(id);
  const subject = id.split("-")[0];
  if (
    [
      "roof",
      "crown",
      "twig",
      "skiff",
      "awning",
      "leaves",
      "stern",
      "gable",
    ].includes(subject)
  ) {
    assert(w.detail > 0 && w.sets.length, id);
    visible[id] = w.sets;
  }
}
assert.equal(matched.length, 19);
const text = (x, y, label, size, color = "#244136") =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  color +
  '" font-size="' +
  size +
  '">' +
  label +
  "</text>";
const font = "Microsoft YaHei, SimSun, sans-serif";
async function make(name, title, rows, width = 1024, height = 704) {
  const gutter = 16,
    pad = 24,
    gap = 65,
    W = width * 2 + pad * 2 + gutter,
    H = 84 + rows.length * (gap + height) + pad;
  let info =
    text(pad, 46, title, 30) +
    text(pad, 93, "第十一版", 22, "#7a4e31") +
    text(pad + width + gutter, 93, "第十二版", 22, "#7a4e31");
  const parts = [];
  for (const [index, [id, label, left = 0, top = 0]] of rows.entries()) {
    const y = 84 + gap + index * (height + gap);
    info += text(pad, y - 13, label, 20);
    for (const [j, ver] of ["before", "after"].entries()) {
      const input = await sharp(root + ver + "/" + id + ".jpg")
        .extract({ left, top, width, height })
        .png()
        .toBuffer();
      parts.push({ left: pad + j * (width + gutter), top: y, input });
    }
  }
  const svg = Buffer.from(
    '<svg width="' +
      W +
      '" height="' +
      H +
      '" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f6efde"/><g font-family="' +
      font +
      '">' +
      info +
      "</g></svg>",
  );
  const jpeg = await sharp(svg)
    .composite(parts)
    .jpeg({ quality: 97, chromaSubsampling: "4:4:4" })
    .toBuffer();
  fs.writeFileSync(root + name + ".jpg", jpeg);
  if (W > 1200)
    await sharp(jpeg)
      .resize(1100)
      .jpeg({ quality: 94 })
      .toFile(root + name + "-small.jpg");
}
await make(
  "close",
  "千里江山图   /   同机位近观",
  [
    ["roof", "檐下   ·   H-0704-04", 238, 37],
    ["crown", "枝叶   ·   T-0302-34", 465, 192],
    ["skiff", "舟舷   ·   B-0503", 230, 312],
  ],
  510,
  326,
);
await make("timber", "屋瓦与舟船   /   环绕放大", [
  ["roof", "瓦垄、檐口和瓦当    H-0704-04"],
  ["roof-x", "檐口再放大三档    H-0704-04"],
  ["skiff", "舷板、横肋和舱底    B-0503"],
  ["awning", "船篷和窗格    B-0607"],
]);
await make("leaf", "松枝与树冠   /   环绕放大", [
  ["twig", "主干与分枝    T-0302-34"],
  ["crown", "树冠    T-0302-34"],
  ["crown-x", "树冠再放大三档    T-0302-34"],
  ["leaves", "侧后方    T-0302-62"],
]);
await make("slopes", "山脚设色   /   相邻岩面与山体衔接", [
  ["peak", "背坡与远山"],
  ["side", "侧面坡脚的赭石与石绿"],
  ["toe", "两面山石相接的位置"],
  ["sole", "近看交界处"],
]);
console.log(
  "Same camera",
  matched.length,
  "enhanced",
  Object.keys(visible).length,
);
fs.writeFileSync(
  root + "proof.json",
  JSON.stringify({ matched, visible, passed: true }, null, 2),
);
