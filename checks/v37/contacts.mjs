import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const base = process.env.QIANLI_CHECK_DIR || "checks/v37/",
  name = process.argv[2];
const data = {};
for (const id of ["ridgeA", "ridgeB", "cutA", "cutB", "cutC", "cutD"]) {
  const frame = (dir) => base + dir + "/" + id;
  const read = (dir) =>
    sharp(frame(dir) + ".png")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const [{ data: a, info }, { data: b }, { data: mask }] = await Promise.all(
    [
      process.env.CONTACT_BASE || "oldNear",
      name,
      process.env.CONTACT_MASK || "maskNear",
    ].map(read),
  );
  for (const dir of [name, process.env.CONTACT_MASK || "maskNear"])
    assert.deepEqual(
      JSON.parse(fs.readFileSync(frame(dir) + ".json")),
      JSON.parse(
        fs.readFileSync(frame(process.env.CONTACT_BASE || "oldNear") + ".json"),
      ),
      "camera " + id,
    );
  const w = info.width,
    h = info.height;
  const stats = (p) => {
    let n = 0,
      sum = 0,
      lit = 0,
      edge = 0,
      band = 0;
    const stride = w * 3;
    const tone = (i) => p[i] - 0.73 * p[i + 1] - 0.27 * p[i + 2];
    for (let y = 18; y < h - 18; y++)
      for (let x = 1; x < w; x++) {
        const i = 3 * (y * w + x);
        edge +=
          Math.abs(p[i + 1] - p[i - 2]) +
          Math.abs(p[i + 1] - p[i + 1 - stride]);
        if (mask[i] < 148 || mask[i + 1] > 123 || mask[i + 1] > mask[i] - 60)
          continue;
        const t = tone(i);
        sum += Math.max(0, t - 6);
        lit += t > 17 && p[i] > 94;
        band += Math.abs(
          t - 0.5 * (tone(i - stride * 17) + tone(i + stride * 17)),
        );
        n++;
      }
    return { n, sum: Math.round(sum), lit, edge, band: +(band / n).toFixed(3) };
  };
  const old = stats(a),
    now = stats(b);
  const ratio = +(now.edge / old.edge).toFixed(4);
  data[id] = { old, now, ratio };
  console.log(
    id,
    old.n,
    old.lit,
    now.lit,
    old.sum,
    now.sum,
    old.band,
    now.band,
    ratio,
  );
}
fs.writeFileSync(base + name + "/contacts.json", JSON.stringify(data, null, 2));
