import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const root = "checks/v20/";
const read = (k) => JSON.parse(fs.readFileSync(root + k + ".json"));
const passed = (k) => {
  const q = read(k);
  assert(q.passed, k);
  return q;
};
const texture = passed("texture").summary,
  geometry = passed("geometry");
const shots = passed("after/slopes").items;
let matching = 0;
for (const [id, row] of Object.entries(shots))
  for (const angle of Object.keys(row)) {
    const name = "after/" + id + "-" + angle + ".jpg";
    if (
      fs.readFileSync(root + name).equals(fs.readFileSync("checks/v19/" + name))
    )
      matching++;
  }
assert.equal(texture.same, 128);
assert.equal(texture.images, 582);
const water = passed("flow").views;
const animated = passed("water/data").views;
const mobile = passed("mobile").cases;
assert.equal(mobile.length, 2);
assert(mobile.some((t) => t.quiet) && mobile.some((t) => !t.quiet));
assert.equal(Object.keys(water).length, 11);
assert.equal(Object.keys(animated).length, 11);
for (const row of Object.values(water)) {
  assert(
    row.reset.mean < 0.01 && row.replay.mean < 0.01 && row.loop.mean < 0.03,
  );
  for (const k of ["water", "spray", "mist", "waves", "advance"])
    assert(row[k].pixels > 0);
}
const test = passed("../results");
const runs = passed("runs").summary,
  sweep = read("after-sweep").summary,
  scan = read("scan").summary;
const clear = passed("clearance"),
  sky = passed("heights").views;
assert.equal(runs.direct, 104);
assert.equal(runs.risk, 133);
assert.equal(sweep.downshifts + sweep.missed + sweep.targetDrops, 0);
assert.equal(scan.below + scan.largeRatios, 0);
assert.equal(clear.ok, 26624);
assert(sky.high.all === 36 && sky.high.eye[1] > 650);
for (const q of Object.values(sky)) if (q.overview) assert.equal(q.all, 36);
assert.equal(passed("gestures").tests.length, 8);
assert.equal(passed("macro").cases.length, 3);
assert.equal(passed("models").summary.fallSplats, geometry.original);
assert.equal(passed("field").peaks, 128);
assert(passed("nibs").summary.newMax < 3.2);
passed("fallback");
const pairs = read("pairs"),
  same = read("same");
assert(pairs.complete && !pairs.errors.length && pairs.pairs.length === 7);
for (const q of pairs.pairs)
  assert(
    q.targetMotion < 1e-5 &&
      (q.id.startsWith("M")
        ? Math.abs(q.a.depth / q.c.depth - 1) < 0.03
        : q.eyeMotion < 1e-6),
  );
assert(same.eyeDifference < 1e-5 && !same.errors.length);
for (const suffix of ["", "-off"])
  for (const k of ["join", "clouds", "rock", "peaks"])
    assert.deepEqual(
      same["from-item" + suffix][k].toSorted(),
      same["from-scene" + suffix][k].toSorted(),
    );
const tests = [
  ["常规", "before", "release"],
  ["加压 1", "before-heavy", "release-heavy"],
  ["加压 2", "before2-heavy", "release2-heavy"],
  ["正对瀑布", "before-falls", "release-falls"],
  ["交替 1", "old-pair", "new-pair"],
  ["交替 2", "old2-pair", "new2-pair"],
];
const flights = {};
for (const [label, ...files] of tests) {
  for (const file of files) {
    const q = passed(file + "-rapid");
    assert(
      q.water &&
        q.tests.length === 2 &&
        q.tests.every((t) => t.stats.settled && t.stats.travel > 1100),
    );
    const times = q.tests.flatMap((t) => t.drawTimes).sort((a, b) => a - b);
    const sum = (k) => q.tests.reduce((n, t) => n + (t.stats[k] || 0), 0);
    assert(times.length === sum("draws"));
    flights[file] = {
      delay: q.delay,
      frames: sum("frames"),
      drawn: times.length,
      p95: Math.round(times[Math.floor(times.length * 0.95)]),
      worst: Math.round(times.at(-1)),
      stalls: times.filter((dt) => dt > 160).length,
      late: sum("displayGaps"),
      missing: sum("gaps"),
    };
  }
}
const summary = {
  passed: true,
  mobile,
  geometry,
  water,
  texture,
  matching,
  runs,
  sweep,
  scan,
  flights,
  seconds: test.playSeconds,
};
fs.writeFileSync(root + "inspection.json", JSON.stringify(summary, null, 1));
console.log({ matching, flights, seconds: test.playSeconds });
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const embed = (data) => "data:image/jpeg;base64," + data.toString("base64");
const gallery = [];
for (const [id, stats] of Object.entries(water)) {
  const [x, y, w, h] = items.find((x) => x.id === id).box;
  const width = Math.max(200, w + 90, Math.ceil(h * 1.28)),
    height = Math.max(162, h + 64);
  const crop = await sharp("reference/scroll.jpg")
    .extract({
      left: Math.round(x + w / 2 - width / 2),
      top: Math.min(1600 - height, Math.round(y + h / 2 - height / 2)),
      width,
      height,
    })
    .jpeg({ quality: 96 })
    .toBuffer();
  const photo = (key) =>
    embed(fs.readFileSync(root + "samples/" + id + "-" + key + ".jpg"));
  gallery.push({
    id,
    ...stats,
    crop: embed(crop),
    still: photo("still"),
    active: photo("active"),
  });
}
const table = tests
  .map(
    ([label, ...files]) =>
      "<tr><th>" +
      label +
      "</th>" +
      files
        .map((f) => {
          const r = flights[f];
          return (
            "<td>" +
            r.p95 +
            "</td><td>" +
            r.worst +
            "</td><td>" +
            r.stalls +
            "</td><td>" +
            r.late +
            " / " +
            r.frames +
            "</td>"
          );
        })
        .join("") +
      "</tr>",
  )
  .join("");
const fields = {
  gallery: JSON.stringify(gallery),
  table,
  matching,
  seconds: test.playSeconds.toFixed(1),
  samples: sweep.samples.toLocaleString("zh-CN"),
};
const html = fs
  .readFileSync(root + "gallery.html", "utf8")
  .replace(/\{\{(\w+)\}\}/g, (_, k) => {
    assert(Object.hasOwn(fields, k));
    return fields[k];
  });
fs.writeFileSync(root + "验收报告.html", html);
