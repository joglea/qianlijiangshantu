// Compare only visible rock with the same camera poses. Reject blended
// silhouettes and vegetation. Chroma is the RGB range in display units.
import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const [stage = "home", reference = "old"] = process.argv.slice(2);
const root = "checks/v41/";
const read = (dir, name) =>
  sharp(root + dir + "/" + name + ".jpg")
    .removeAlpha()
    .raw()
    .toBuffer();
const results = [];
const poses = (dir) =>
  JSON.parse(fs.readFileSync(root + dir + "/poses.json")).map(
    ({ name, yaw, eye, size }) => ({ name, yaw, eye, size }),
  );
const path = poses(stage);
assert.deepEqual(path, poses(reference));
assert.deepEqual(path, poses("layers"));
for (const { name, yaw } of path) {
  const [mask, old, now] = await Promise.all(
    ["layers", reference, stage].map((d) => read(d, name)),
  );
  assert.equal(mask.length, now.length);
  assert.equal(now.length, old.length);
  function stats(maskChannel, frame) {
    let n = 0,
      l = 0,
      c = 0,
      earth = 0,
      blue = 0,
      warmth = 0,
      delta = 0;
    for (let i = 0; i < mask.length; i += 3) {
      if (
        maskChannel === -1
          ? mask[i] + mask[i + 1] + mask[i + 2] < 238
          : mask[i + maskChannel] < 240
      )
        continue;
      const r = frame[i],
        g = frame[i + 1],
        b = frame[i + 2];
      n++;
      l += 0.25 * r + 0.61 * g + 0.14 * b;
      c += Math.max(r, g, b) - Math.min(r, g, b);
      earth += r > g + 7 && g > b + 15;
      blue += b > g + 6 && b > r + 24;
      warmth += r - b;
      delta +=
        Math.abs(now[i] - old[i]) +
        Math.abs(now[i + 1] - old[i + 1]) +
        Math.abs(now[i + 2] - old[i + 2]);
    }
    return {
      n,
      c: c / n,
      l: l / n,
      earth: earth / n,
      blue: blue / n,
      warmth: warmth / n,
      mae: delta / n / 3,
    };
  }
  const pair = [old, now].map((f) => ({
    rock: stats(-1, f),
    bed: stats(0, f),
    front: stats(1, f),
    reverse: stats(2, f),
  }));
  results.push({ name, yaw, pair });
  console.log(
    name,
    ...pair.map(({ rock: r, bed: b }) =>
      [r.c, r.warmth, r.earth * 100, r.blue * 100, r.l, b.c]
        .map((v) => v.toFixed(1))
        .join("/"),
    ),
    pair[1].front.mae.toFixed(2),
  );
}
fs.writeFileSync(
  root + stage + "/pigment.json",
  JSON.stringify(results, null, 1),
);

const front = results[0].pair[1].rock;
for (const { name, pair } of results) {
  const { rock } = pair[1];
  assert(rock.n > 100000, name);
  assert(Math.abs(rock.c / front.c - 1) < 0.1, "Chroma drift at " + name);
  assert(Math.abs(rock.l / front.l - 1) < 0.06, "Lightness drift at " + name);
  assert(Math.abs(rock.warmth - front.warmth) < 10, "Warmth drift at " + name);
}
