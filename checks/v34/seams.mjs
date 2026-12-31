import assert from "node:assert/strict";
import sharp from "sharp";
import fs from "node:fs";
const root = "checks/v34/",
  tag = process.argv[2];
async function read(t, k) {
  const { data, info } = await sharp(
    root + t + "/" + k + (k === "start-0" ? ".png" : ".jpg"),
  )
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 1430);
  return data;
}
const results = {};
for (const frame of [
  "start-0",
  "back-180",
  "slant-138",
  "crest-166",
  "back2-193",
  "west-90",
  "east--70",
  "tilt-35",
]) {
  const [a, b] = await Promise.all([read("old", frame), read(tag, frame)]);
  const diff = {};
  let e0 = 0,
    e1 = 0,
    sum = 0,
    large = 0;
  for (let j = 3; j < a.length; j++) {
    e0 += Math.abs(a[j] - a[j - 3]);
    e1 += Math.abs(b[j] - b[j - 3]);
    sum += Math.abs(a[j] - b[j]);
    large += Math.abs(a[j] - b[j]) > 16;
  }
  diff.mae = +(sum / a.length).toFixed(4);
  diff.edge = +(e1 / e0).toFixed(4);
  diff.changed = +(large / a.length).toFixed(5);
  if (frame === "back-180") {
    const mask = await read("masks", frame);
    const groups = {
      // Horizontal ochre rims crossing the foot of the foreground hills.
      cuts: [
        [128, 710, 349, 781],
        [677, 635, 892, 716],
        [892, 630, 1327, 721],
        [726, 498, 943, 563],
      ],
      // Alternating light and dark stripes on a fixed-width shoulder.
      distant: [
        [1264, 269, 1316, 357],
        [1364, 293, 1404, 361],
      ],
      ribs: [
        [392, 224, 462, 355],
        [1264, 269, 1316, 357],
        [1364, 293, 1404, 361],
        [804, 704, 843, 783],
      ],
    };
    for (const [key, boxes] of Object.entries(groups)) {
      const stats = (p) => {
        let n = 0,
          warm = 0,
          band = 0,
          contrast = 0,
          field = 0,
          weight = 0;
        for (const [x, y, l, r] of boxes)
          for (let row = y; row < r; row++)
            for (let col = x; col < l; col++) {
              const j = 3 * (row * 1430 + col);
              if (
                mask[j] + mask[j + 1] < 165 ||
                (mask[j + 1] > 180 && mask[j] > 180)
              )
                continue;
              const cut = mask[j] > mask[j + 1] + 65 && mask[j] > 150;
              if (key === "cuts" && !cut) continue;
              const tone = (i) => p[i] - 0.73 * p[i + 1] - 0.27 * p[i + 2];
              const t = tone(j);
              warm += t > 24 && p[j] > 112;
              field += t;
              weight += Math.max(0, t - 9);
              const gap = 3 * 1430 * 5;
              const light = (i) => 0.3 * p[i] + 0.6 * p[i + 1] + 0.1 * p[i + 2];
              contrast += Math.abs(
                light(j) - 0.5 * (light(j - gap) + light(j + gap)),
              );
              band += Math.abs(t - 0.5 * (tone(j - gap) + tone(j + gap)));
              n++;
            }
        return {
          n,
          warm,
          contrast: +(contrast / n).toFixed(3),
          band: +(band / n).toFixed(3),
          tint: +(field / n).toFixed(2),
          excess: +(weight / n).toFixed(2),
        };
      };
      diff[key] = [stats(a), stats(b)];
    }
  }
  results[frame] = diff;
  console.log(frame, JSON.stringify(diff));
}
fs.writeFileSync(root + tag + "/survey.json", JSON.stringify(results, null, 2));
const { cuts, ribs, distant } = results["back-180"];
assert(
  results["start-0"].mae < 0.58 && results["start-0"].changed < 0.006,
  "front drift",
);
for (const [name, result] of Object.entries(results)) {
  assert(
    result.edge > 0.95 && result.edge < 1.05,
    "loss of contours at " + name,
  );
}
assert(distant[1].contrast < 0.75 * distant[0].contrast, "far diagonal bands");
assert(cuts[1].warm < cuts[0].warm * 0.5, "light rock rim");
assert(ribs[1].band < ribs[0].band * 0.92, "visible stripe contrast");
