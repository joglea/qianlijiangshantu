import sharp from "sharp";
import fs from "node:fs";
let items = JSON.parse(fs.readFileSync("checks/base4/items.json")).items;
const { data, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
for (let types of ["T", "HKPBQ"]) {
  let pics = [],
    x = 0,
    y = 0,
    row = 0,
    count = 0;
  async function save() {
    await sharp({
      create: {
        width: 1210,
        height: y + row,
        channels: 3,
        background: "#151515",
      },
    })
      .composite(pics)
      .jpeg({ quality: 96 })
      .toFile("checks/set" + types[0] + count++ + ".jpg");
    pics = [];
    x = y = row = 0;
  }
  for (let o of items
    .filter((o) => types.includes(o.type) && !o.model)
    .sort((a, b) => a.id.localeCompare(b.id))) {
    let [left, top, width, height] = o.box;
    if (x + width >= 1210) {
      x = 0;
      y += row;
      row = 0;
    }
    if (y + height > 1090) await save();
    let svg =
      '<svg width="' +
      width +
      '" height="24"><text x="0" y="16" font-family="Arial" font-size="13" fill="#fff">' +
      o.id +
      " " +
      width +
      "x" +
      height +
      "</text></svg>";
    pics.push(
      { input: Buffer.from(svg), left: x, top: y },
      {
        input: await sharp(data, { raw: info })
          .extract({ left, top, width, height })
          .png()
          .toBuffer(),
        left: x,
        top: y + 24,
      },
    );
    x += width + 6;
    row = Math.max(row, height + 26);
  }
  if (pics.length) await save();
}
