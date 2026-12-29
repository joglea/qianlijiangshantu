import fs from "node:fs";
import sharp from "sharp";
const { data: img, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const list = JSON.parse(
  fs.readFileSync("public/register/review.json"),
).rows.filter((o) => o.status === "待辨");
const byId = new Map(items.map((o) => [o.id, o]));
const ids = process.argv.slice(2);
let pick = ids.length ? ids : list.map((o) => o.id);
for (let from = 0; from < pick.length; from += 30) {
  const composite = [];
  for (const [i, id] of pick.slice(from, from + 30).entries()) {
    const o = byId.get(id),
      [x, y, l] = o.stem,
      h = o.box[3];
    const width = Math.max(68, Math.ceil(1.38 * h)),
      left = x - (width >> 1),
      top = Math.min(1600 - width, Math.max(0, Math.round(y - width * 0.76)));
    const patch = await sharp(img, { raw: info })
      .extract({ left, top, width, height: width })
      .resize(182, 182)
      .linear(1.45, -19)
      .png()
      .toBuffer();
    const cx = ((x - left) * 182) / width,
      cy = ((y - top) * 182) / width;
    let tx = 192 * (i % 6),
      ty = Math.floor(i / 6) * 207;
    const svg = Buffer.from(
      `<svg width="182" height="206"><circle cx="${cx}" cy="${cy + 21}" r="5" fill="none" stroke="#ffdd75" stroke-width="1.8"/><path d="M${cx - 4} ${cy + 21 - (h * 182) / width}h8" stroke="cyan" stroke-width="1.5"/><text x="6" y="16" fill="white" font-family="Arial" font-size="14">${id}  ·  ${h}px</text></svg>`,
    );
    composite.push(
      { input: patch, left: tx, top: ty + 21 },
      { input: svg, left: tx, top: ty },
    );
  }
  await sharp({
    create: { width: 1152, height: 1035, channels: 3, background: "#14221f" },
  })
    .composite(composite)
    .jpeg({ quality: 96 })
    .toFile("checks/v6/weak" + from + ".jpg");
}
