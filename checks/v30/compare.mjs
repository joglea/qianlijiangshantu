// Read the same local survey grid as bake.py. No scan is shipped or
// used by the viewer. Low-frequency RGB error includes the sky but
// excludes the blank 56-unit margin above the painting.
import sharp from "sharp";
import fs from "node:fs";
const numpy = fs.readFileSync("reference/colors.npy");
if (!numpy.subarray(0, 128).toString().includes("1600, 39974, 3"))
  throw Error("Unexpected survey dimensions");
let w = 1560,
  h = 1014,
  a = 1200 / 780,
  m = 5810 - 103 * a,
  H = 582,
  s = H / h;
let raw = numpy.subarray(128);
let width = Math.round((H * a) / 0.3625),
  height = Math.round((235 + H * 0.5) / 0.3625),
  top = Math.round((H * 0.5 - 235) / s);
await sharp(raw, { raw: { width: 39974, height: 1600, channels: 3 } })
  .extract({
    left: Math.round((m - H * a * 0.5) / 0.3625),
    top: 0,
    width,
    height,
  })
  .resize(w, h - top, { fit: "fill" })
  .extend({ top, bottom: 0, left: 0, right: 0, background: "#e1c487" })
  .jpeg({ quality: 96 })
  .toFile("checks/v30/ref.jpg");
const load = async (name) =>
  await sharp("checks/" + name + ".jpg")
    .resize(780, 507)
    .blur(2)
    .removeAlpha()
    .raw()
    .toBuffer();
const ref = await load("v30/ref");
let result = {};
for (const scene of [
  "v29/start/first",
  "v29/start/zero",
  "v30/home/first",
  "v30/home/zero",
]) {
  const current = await load(scene);
  let mae = 0,
    n = 0,
    body = 0,
    m = 0;
  for (let y = 49; y < 507; y++)
    for (let x = 0; x < 780; x++)
      for (let k = 0; k < 3; k++) {
        const i = 3 * (y * 780 + x) + k,
          d = Math.abs(ref[i] - current[i]);
        mae += d;
        n++;
        if (x > 300 && x < 600 && y < 362 && y > 92) {
          body += d;
          m++;
        }
      }
  result[scene] = { mae: mae / n, body: body / m };
}
console.log(result);
fs.writeFileSync("checks/v30/compare.json", JSON.stringify(result));
