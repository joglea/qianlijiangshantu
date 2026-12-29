import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const root = "checks/v13/",
  read = (k) => JSON.parse(fs.readFileSync(root + k + ".json"));
const pair = read("pairs"),
  same = read("same"),
  scan = read("scan"),
  old = read("../accept12/scan"),
  runs = read("runs");
const summary = {};
assert.equal(old.summary.largeRatios, 51);
assert.equal(scan.biggest.length, 128);
assert.equal(scan.observed.length, 2511);
summary.highestRatio = Math.max(...scan.biggest.map((p) => p.maxRatio));
assert(summary.highestRatio < 1.03);
assert.equal(scan.summary.below, 0);
assert.equal(scan.summary.largeRatios, 0);
assert.equal(scan.summary.largeChanges, 0);
assert(pair.complete && pair.pairs.length === 7 && !pair.errors.length);
for (const { id, a, c, eyeMotion, targetMotion } of pair.pairs) {
  assert(a.span === c.span && a.span > 0 && targetMotion < 1e-6);
  assert(!a.failed.length && !c.failed.length);
  if (id.startsWith("M")) {
    assert(Math.abs(c.yaw - a.yaw - 1) < 0.01);
    assert(Math.abs(a.depth / c.depth - 1) < 0.03);
    assert.deepEqual(a.fine, c.fine);
  } else {
    assert(a.mode === "orbit" && c.mode === "fly" && eyeMotion < 0.0001);
    assert(a.sets.includes(id) && c.sets.includes(id));
  }
}
assert(!same.errors.length && same.distance > 180 && same.eyeDifference < 1e-5);
for (const off of ["", "-off"]) {
  const a = same["from-item" + off],
    b = same["from-scene" + off];
  for (const key of ["join", "clouds", "peaks", "rock"]) {
    assert.deepEqual(a[key].toSorted(), b[key].toSorted());
  }
  assert.equal(a.count, b.count);
  assert(
    a.join.length > 0 && (off ? a.clouds.length === 0 : a.clouds.length > 0),
  );
  assert(
    Math.abs(a.radius - b.radius) < 1e-6 &&
      Math.abs(a.span - b.span) < 1e-6 &&
      Math.abs(a.yaw - b.yaw) < 1e-6,
  );
  assert(Math.hypot(...a.target.map((x, i) => x - b.target[i])) < 1e-5);
}
assert(runs.passed);
assert.deepEqual(
  Object.keys(runs.transitions).sort(),
  old.observed
    .filter((x) => x.jump > 0.01)
    .map((x) => x.id)
    .sort(),
);
assert.deepEqual(
  Object.keys(runs.direct).sort(),
  Object.keys(JSON.parse(fs.readFileSync("v7-blocked.json"))).sort(),
);
const audit = read("audit");
assert(
  audit.passed &&
    !audit.summary.capped.length &&
    Object.keys(audit.records).length === 2511,
);
for (const [id, r] of Object.entries(runs.transitions)) {
  assert(
    r.movement < 0.0001 &&
      r.drift < 0.0001 &&
      r.a.span === r.c.span &&
      r.a.yaw === r.c.yaw &&
      r.a.sets.includes(id) &&
      r.c.sets.includes(id),
  );
}
for (const row of [
  ...Object.values(runs.direct),
  ...Object.values(runs.transitions).flatMap((q) => [q.a, q.c]),
]) {
  assert(row.clearance > 0 && !row.failed.length);
  assert.equal(
    row.detail,
    row.sets.reduce((n, k) => n + audit.records[k].count, 0),
  );
}
summary.largestLumaChange = Math.max(
  ...Object.values(runs.transitions).map((q) => q.mad),
);
summary.samples = Object.keys(runs.transitions).length;
summary.direct = Object.keys(runs.direct).length;
assert(read("relief").summary.peak.withTips === 128);
assert(
  read("clearance").ok === 26624 &&
    read("after-sweep").summary.downshifts === 0,
);
for (const k of [
  "gestures",
  "turn",
  "after/record",
  "motion-test",
  "../results",
])
  assert(read(k).passed, k);
const details = read("after/record").views;
assert.equal(Object.keys(details).length, 19);
for (const v of Object.values(details))
  assert.equal(
    v.detail,
    v.sets.reduce((n, k) => n + audit.records[k].count, 0),
  );
const real = read("../results");
assert(real.reverse.t < 30 && real.reverse.dir === -1);
const all = [
  ...Object.keys(runs.transitions).map((k) => k + "-fly"),
  ...Object.keys(runs.direct).map((k) => k + "-direct"),
];
for (let n = 0; n < all.length; n += 60) {
  const tiles = [];
  for (const [i, k] of all.slice(n, n + 60).entries()) {
    const img = await sharp(root + "runs/" + k + ".jpg")
      .resize(216, 135)
      .png()
      .toBuffer();
    const name = Buffer.from(
      '<svg width="216" height="22"><text x="5" y="16" font-size="14" font-family="Arial" fill="#19463e">' +
        k +
        "</text></svg>",
    );
    const left = (i % 6) * 220,
      top = Math.floor(i / 6) * 162;
    tiles.push(
      { input: img, left, top },
      { input: name, left, top: top + 135 },
    );
  }
  await sharp({
    create: {
      width: 1320,
      height: Math.ceil(tiles.length / 12) * 162,
      channels: 3,
      background: "#f6f2e5",
    },
  })
    .composite(tiles)
    .jpeg({ quality: 93 })
    .toFile(root + "proof-" + (n / 60 + 1) + ".jpg");
}
console.log(summary);
fs.writeFileSync(
  root + "inspection.json",
  JSON.stringify({ summary, passed: true }, null, 1),
);
