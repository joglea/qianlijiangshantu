// Serve the scan only inside the reference catalogue. No scan is used by Spark.
import sharp from "sharp";
import { readFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const path = "public/register/";
const data = JSON.parse(await readFile(path + "items.json"));
const raw = await readFile("reference/scroll.jpg");
if (createHash("sha256").update(raw).digest("hex") !== data.sha256)
  throw Error("Mismatched scan");
const { data: buf, info } = await sharp(raw)
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const crop = (left, top, width, height) =>
  sharp(buf, { raw: info }).extract({ left, top, width, height });
const [start, end] = data.limits;
await mkdir(path + "tiles", { recursive: true });
await crop(start, 0, end - start, 1600)
  .resize(4600)
  .webp({ quality: 92 })
  .toFile(path + "overview.webp");
for (let x = 0; x < info.width; x += 1024) {
  await crop(x, 0, Math.min(1024, info.width - x), 1600)
    .webp({ quality: 97, effort: 3 })
    .toFile(path + "tiles/" + x / 1024 + ".webp");
}
const thumbs = [];
await mkdir(path + "peaks", { recursive: true });
for (const [i, o] of data.items.entries()) {
  const [x, y, w, h] = o.box;
  const tw = Math.min(1792, Math.ceil(Math.max(56, w * 1.42, h * 1.9) / 4) * 4),
    th = (tw * 3) / 4;
  const sx = Math.max(
      0,
      Math.min(info.width - tw, Math.floor(x + (w - tw) / 2)),
    ),
    sy = Math.max(0, Math.min(info.height - th, Math.floor(y + (h - th) / 2)));
  const input = await crop(sx, sy, tw, th).resize(112, 84).png().toBuffer();
  if (o.type === "M") {
    await crop(sx, sy, tw, th)
      .resize(400, 297, { fit: "fill" })
      .webp({ quality: 91 })
      .toFile(path + "peaks/" + o.id + "-source.webp");
  }
  thumbs.push({
    input,
    left: (i % 16) * 112,
    top: Math.floor((i % 512) / 16) * 84,
  });
}
for (let i = 0; i < thumbs.length; i += 512) {
  const page = thumbs.slice(i, i + 512);
  await sharp({
    create: {
      width: 16 * 112,
      height: Math.ceil(page.length / 16) * 84,
      channels: 3,
      background: "#ced2bc",
    },
  })
    .composite(page)
    .webp({ quality: 89 })
    .toFile(path + "thumbs" + i / 512 + ".webp");
}
console.log(
  thumbs.length,
  "thumbnails,",
  Math.ceil(info.width / 1024),
  "tiles",
);
