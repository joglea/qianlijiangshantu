// Reference crops show the actual sampling available in the project scan.
import fs from "node:fs";
import sharp from "sharp";
const part = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const keys = ["H-0704-04", "T-0302-34", "B-0503", "B-0607"];
let header =
  '<svg width="1520" height="1110" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f5efdf"/><g font-family="Microsoft YaHei, SimSun, sans-serif" fill="#244137">';
const tag = (x, y, title, size) => {
  header +=
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '">' +
    title +
    "</text>";
};
tag(25, 48, "千里江山图   /   原卷定位", 30);
tag(
  465,
  47,
  "朱框为登记范围，尺寸按工程扫描图原始像素计。局部放大供辨位。",
  22,
);
const parts = [];
for (const [i, id] of keys.entries()) {
  const o = part.find((k) => k.id === id),
    [x, y, w, h] = o.box;
  const left = 24 + (i % 2) * 746,
    top = 112 + Math.floor(i / 2) * 496;
  tag(left, top - 15, o.name + "     " + id + "     " + w + " × " + h, 22);
  const X = Math.floor(x + w / 2 - 120),
    Y = Math.floor(y + h / 2 - 72);
  const box = Buffer.from(
    '<svg width="720" height="432" xmlns="http://www.w3.org/2000/svg"><rect x="' +
      ((x - X) * 3 - 2) +
      '" y="' +
      ((y - Y) * 3 - 2) +
      '" width="' +
      (w * 3 + 4) +
      '" height="' +
      (h * 3 + 4) +
      '" fill="none" stroke="#922f1e" stroke-width="2"/></svg>',
  );
  const input = await sharp("reference/scroll.jpg")
    .extract({ left: X, top: Y, width: 240, height: 144 })
    .resize(720, 432)
    .composite([{ input: box }])
    .png()
    .toBuffer();
  parts.push({ input, left, top });
}
tag(
  25,
  1080,
  "叶脉、瓦当内纹和船板接合方式取自三维推演，原卷无法辨识这些构造的精确形状。",
  21,
);
await sharp(Buffer.from(header + "</g></svg>"))
  .composite(parts)
  .jpeg({ quality: 95 })
  .toFile("checks/v12/source.jpg");
