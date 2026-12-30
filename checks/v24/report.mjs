import fs from "node:fs";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = "checks/v24/";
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
const before = prior("../v23/after"),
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
assert(
  Math.abs(end.radius - old.radius) < 1e-4 &&
    end.edge > old.edge &&
    end.detail > 0,
);
passed("flight");
const texture = passed("texture").summary;
assert.equal(texture.same, 128);
assert.equal(texture.images, 582);
const angles = Object.fromEntries(
  Object.entries(passed("after/slopes").items).map(([id, views]) => [
    id.slice(2),
    Object.keys(views).filter((a) => !["front", "brush", "macro"].includes(a)),
  ]),
);
assert(ids.every((id) => angles[id].includes("back")));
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
  ["上版瀑布", "old-falls", "reference-falls"],
  ["本版瀑布", "release-falls", "repeat-falls"],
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
  const routes = t.map(({ stats, rows, drawTimes }) => {
    const drawn = rows.filter((r, i) => !i || r.frames !== rows[i - 1].frames);
    // The first sample may precede the first submitted frame.
    if (drawn.length === stats.draws + 1) drawn.shift();
    assert.equal(drawn.length, stats.draws);
    const timeline = drawn.map((r, i) => [
      Math.round(r.t - (drawn[i - 1]?.t || 0)),
      Math.round(Math.abs(r.eye[0] - stats.start)),
    ]);
    assert.deepEqual(
      timeline.map((q) => q[0]).sort((a, b) => a - b),
      drawTimes.map(Math.round),
    );
    const late = drawn.filter((r) =>
      r.request.some((k) => k.startsWith("peak") && !r.display.includes(k)),
    ).length;
    return {
      start: stats.start,
      timeline,
      ms: stats.ms,
      draws: stats.draws,
      p95: stats.drawP95,
      worst: stats.drawWorst,
      stalls: stats.drawStalls,
      late,
      relief: stats.reliefFrames,
    };
  });
  return {
    label,
    routes,
    frames: times.length,
    p95: Math.round(times[Math.floor(0.95 * times.length)]),
    worst: Math.round(times.at(-1)),
    stalls: times.filter((t) => t > 160).length,
    late: routes.reduce((n, t) => n + t.late, 0),
    lateSamples: sum("displayGaps"),
    missing: sum("gaps"),
  };
});
const seconds = passed("../results").playSeconds;
const falls = Object.keys(passed("flow").views).length;
assert.equal(falls, 11);
assert(levels.every((s) => s.delta > 0 && s.contrast[1] > s.contrast[0]));
const recovery = passed("recovery").cases;
assert(recovery.length === 2 && recovery.every((r) => r.colourDelta < 10));
// Select the light green sample on the reference before using any new pixels.
const colour = async (path) => {
  const data = await sharp(path)
    .extract({ left: 120, top: 40, width: 240, height: 240 })
    .resize(1, 1)
    .raw()
    .toBuffer();
  return Array.from(data);
};
const pale = [];
for (const id of ids) {
  const prev = await colour(root + "../v23/after-solo/" + id + "-13.jpg");
  const [r, g, b] = prev;
  if (g < 142 || g - r < 15 || g - b < -5) continue;
  const current = await colour(root + "after-solo/" + id + "-13.jpg");
  pale.push({
    id,
    prev,
    current,
    old: before.solo[id][13].edge,
    edge: after.solo[id][13].edge,
    contrast: [before.solo[id][13].contrast, after.solo[id][13].contrast],
  });
}
const greens = {
  pale,
  better: pale.filter((q) => q.edge > q.old).length,
  before: mean(pale.map((q) => q.old)),
  after: mean(pale.map((q) => q.edge)),
  contrast: [0, 1].map((i) => mean(pale.map((q) => q.contrast[i]))),
  shift: Math.max(
    ...pale.flatMap((q) => q.current.map((v, i) => Math.abs(v - q.prev[i]))),
  ),
};
assert(
  pale.length >= 2 &&
    greens.after > greens.before &&
    greens.contrast[1] > greens.contrast[0],
);
const motion = ["before", "after"].map((k) => passed(k + "-motion/data").cases);
assert(motion.every((q) => q.length === 8));
assert(
  motion[1].every(
    (row) =>
      row.full &&
      row.drift < 1e-4 &&
      Math.min(...row.local) > 0.85 &&
      row.absent.every(
        ({ total, overlap, minGap }) =>
          total > 0 && overlap === 0 && minGap > 0,
      ),
  ),
);
assert(
  flights
    .filter((f) => f.label.startsWith("本版"))
    .every((f) => f.routes.every((r) => r.relief === 0)),
);
const burst = passed("burst").cases;
assert(
  burst.length === 2 &&
    burst.every((c) => c.rows.length === 16 && c.low > 0.85),
);
const report = {
  passed: true,
  levels,
  burst,
  greens,
  motion,
  angles,
  falls,
  steps,
  texture,
  flights,
  seconds,
  dolly,
  cells,
  recovery,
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
