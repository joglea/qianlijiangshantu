import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v22/";
const read = (k) => JSON.parse(fs.readFileSync(root + k + ".json"));
const passed = (k) => {
  const r = read(k);
  assert(r.passed, k);
  return r;
};
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const names = Object.fromEntries(
  items
    .filter((o) => o.type === "M" && o.model)
    .map((o) => [o.id.slice(2), o.name]),
);
const ids = Object.keys(names).sort();
assert.equal(ids.length, 128);
const prior = (phase) => ({
  solo: passed(phase + "-solo/data").rows,
  orbit: passed(phase + "-orbit/data").rows,
});
const before = prior("before"),
  after = prior("after");
const steps = [4, 6, 9, 11, 13];
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const levels = steps.map((step) => {
  const a = ids.map((k) => before.solo[k][step]),
    b = ids.map((k) => after.solo[k][step]);
  const x = mean(a.map((t) => t.edge)),
    y = mean(b.map((t) => t.edge));
  const exceptions = ids.filter((k, i) => b[i].edge <= a[i].edge);
  assert(b.every((v) => v.edge > 0 && v.detail >= 0 && v.detail <= 65536));
  return {
    step,
    before: x,
    after: y,
    delta: 100 * (y / x - 1),
    better: ids.length - exceptions.length,
    exceptions,
    detail: b.filter((v) => v.detail > 0).length,
    contrast: [mean(a.map((t) => t.contrast)), mean(b.map((t) => t.contrast))],
    grain: [mean(a.map((t) => t.grain)), mean(b.map((t) => t.grain))],
  };
});
const example = Object.values(after.orbit["0803"]);
assert.equal(example.length, 15);
assert(example.every((v) => v.full && !v.speed && v.clearance > 3.6));
const end = example.at(-1),
  old = before.orbit["0803"][14];
assert(end.radius < old.radius && end.edge > old.edge && end.detail > 0);
const texture = passed("texture").summary;
assert.equal(texture.same, 128);
assert.equal(texture.images, 582);
const cells = passed("cells"),
  dolly = passed("dolly");
assert(cells.active === 128 && dolly.minimum >= 3.6 && dolly.samples === 39936);
const scan = read("scan").summary,
  zoom = read("after-sweep").summary;
assert.equal(
  scan.largeRatios +
    scan.below +
    zoom.downshifts +
    zoom.missed +
    zoom.targetDrops,
  0,
);
assert.equal(passed("clearance").ok, 26624);
const runs = passed("runs").summary;
assert(
  runs.risk === 133 &&
    runs.direct === 104 &&
    runs.worst < 0.0001 &&
    runs.drift < 0.0001,
);
assert(
  passed("gestures").tests.length === 8 && passed("macro").cases.length === 3,
);
assert.equal(passed("field").peaks, 128);
assert.equal(passed("models").summary.fallSplats, 93720);
assert(passed("heights").views.high.all === 36);
passed("fallback");
passed("nibs");
const pairs = read("pairs"),
  same = read("same");
assert(
  pairs.complete &&
    pairs.pairs.length === 7 &&
    !pairs.errors.length &&
    same.eyeDifference < 1e-5 &&
    !same.errors.length,
);
for (const suffix of ["", "-off"])
  for (const key of ["join", "clouds", "rock", "peaks"])
    assert.deepEqual(
      same["from-item" + suffix][key].toSorted(),
      same["from-scene" + suffix][key].toSorted(),
    );
const groups = [
  ["上版加压", "old-pair", "old2-pair"],
  ["本版加压", "new-pair", "new2-pair"],
  ["本版常规", "release"],
  ["瀑布首轮", "release-falls"],
  ["瀑布上版", "reference-falls"],
  ["瀑布复跑", "repeat-falls"],
];
const flights = groups.map(([label, ...files]) => {
  const t = files.flatMap((k) => {
    const q = passed(k + "-rapid");
    assert(
      q.water &&
        q.tests.length === 2 &&
        q.tests.every((t) => t.stats.settled && t.stats.travel > 1100),
    );
    return q.tests;
  });
  const times = t.flatMap((q) => q.drawTimes).sort((a, b) => a - b);
  const sum = (k) => t.reduce((s, q) => s + q.stats[k], 0);
  assert.equal(times.length, sum("draws"));
  return {
    label,
    frames: times.length,
    p95: Math.round(times[Math.floor(0.95 * times.length)]),
    worst: Math.round(times.at(-1)),
    stalls: times.filter((t) => t > 160).length,
    late: sum("displayGaps"),
    missing: sum("gaps"),
  };
});
const seconds = passed("../results").playSeconds;
const report = {
  passed: true,
  levels,
  steps,
  texture,
  flights,
  seconds,
  dolly,
  cells,
  recovery: passed("recovery").cases,
  scan,
  zoom,
  runs,
  example: { before: old, after: end },
};
fs.writeFileSync(root + "inspection.json", JSON.stringify(report, null, 2));
const html = fs
  .readFileSync(root + "gallery.html", "utf8")
  .replace("__DATA__", () =>
    JSON.stringify({ ...report, before, after, names }).replaceAll(
      "<",
      "\\u003c",
    ),
  );
fs.writeFileSync(root + "验收报告.html", html);
console.table(
  levels.map(({ step, before, after, better, delta, detail }) => ({
    step,
    before,
    after,
    better,
    delta,
    detail,
  })),
);
console.table(flights);
console.log(seconds, levels.at(-1).exceptions);
