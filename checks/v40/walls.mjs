import sharp from "sharp";
import fs from "node:fs";
const check = async (path) =>
  sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const root = "checks/v40/";
const out = {};
for (const [name, rects] of Object.entries({
  first: [[400, 184, 975, 720]],
  turn60: [
    [63, 331, 301, 465],
    [189, 265, 312, 365],
    [853, 245, 952, 434],
  ],
  turn180: [
    [456, 215, 510, 360],
    [725, 282, 913, 410],
    [1220, 260, 1370, 341],
  ],
  turn90: [
    [218, 282, 447, 497],
    [808, 508, 977, 623],
  ],
  turn120: [
    [220, 280, 496, 478],
    [810, 490, 1201, 720],
  ],
  turn270: [
    [198, 346, 410, 597],
    [732, 415, 920, 688],
  ],
})) {
  const frames = [];
  for (const folder of ["../v39/home", "home"]) {
    const {
      data: a,
      info: { width },
    } = await check(root + folder + "/" + name + ".jpg");
    let n = 0,
      low = 0,
      high = 0,
      mid = 0,
      edge = 0;
    const light = (x, y) => {
      const j = (x + y * width) * 3;
      return 0.27 * a[j] + 0.6 * a[j + 1] + 0.13 * a[j + 2];
    };
    for (let [l, t, r, b] of rects)
      for (let y = t; y < b; y++)
        for (let x = l; x < r; x++) {
          const m = light(x, y);
          low += m;
          n++;
          for (let d of [1, 3, 6]) {
            const u =
              (light(x + d, y) +
                light(x - d, y) +
                light(x, y - d) +
                light(x, y + d)) *
              0.25;
            if (d === 1) high += Math.abs(m - u);
            if (d === 3) mid += Math.abs(m - u);
            if (d === 6) edge += Math.abs(m - u);
          }
        }
    frames.push(
      [low / n, high / n, mid / n, edge / n].map((v) => +v.toFixed(3)),
    );
  }
  out[name] = frames;
  console.log(name, frames.map((r) => r.join("/")).join("  "));
}
fs.writeFileSync(root + "wall.json", JSON.stringify(out, null, 2));
