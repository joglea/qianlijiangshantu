// Contact sheet of four actual azimuths from a full turn.
import fs from "node:fs";
import sharp from "sharp";
const root = "checks/v12/";
const reads = JSON.parse(fs.readFileSync(root + "turn.json"));
if (!reads.passed) throw Error("Run turn12 first");
let text =
  '<svg width="3050" height="2460" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f5efdf"/><g font-family="Microsoft YaHei, SimSun, sans-serif" fill="#244137">';
const parts = [];
const label = (x, y, string, size = 27) => {
  text +=
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '">' +
    string +
    "</text>";
};
label(25, 56, "千里江山图    /    第十二版    ·    近景环看", 36);
for (let i = 0; i < 4; i++)
  label(
    25 + i * 752,
    107,
    ["入场机位", "转过 90°", "转过 180°", "转过 270°"][i],
    28,
  );
for (const [j, id] of Object.keys(reads.turns).entries()) {
  const top = 175 + j * 579;
  label(
    25,
    top - 17,
    ["屋瓦与檐口", "松枝与叶片", "船板与肋骨", "篷面与窗格"][j] + "    " + id,
    25,
  );
  for (const i of [0, 1, 2, 3])
    parts.push({
      input: root + "after/" + id + "-turn" + 2 * i + ".jpg",
      top,
      left: 25 + i * 752,
    });
}
const layers = await sharp(Buffer.from(text + "</g></svg>"))
  .composite(parts)
  .jpeg({ quality: 96, chromaSubsampling: "4:4:4" })
  .toBuffer();
fs.writeFileSync(root + "angles.jpg", layers);
await sharp(layers)
  .resize(1220)
  .jpeg({ quality: 94 })
  .toFile(root + "angles-small.jpg");
