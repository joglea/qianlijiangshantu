// Compare only like-for-like runs. Timing is a distribution, not a
// per-frame promise on other machines.
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v35/";
const read = (file) => JSON.parse(fs.readFileSync(root + file + ".json"));
const s = read("summary"),
  old = read("../v34/final/full"),
  now = read("final/full");
assert(old.passed && now.passed && s.peaks === 128 && s.flow === 11);
assert.deepEqual(s.play.errors, []);
assert.deepEqual(s.play.external, []);
assert.equal(
  s.moving.reduce((n, r) => n + r.frames, 0),
  137,
);
assert(s.moving.every((r) => r.low > 0.98 && !r.weak));
assert(
  s.routes.every((t) => t.stalls === 0 && t.gaps === 0 && !t.missing.length),
);
const detail = {};
for (const mode of ["front", "side", "back", "brush", 4, 9, 13]) {
  const changes = [];
  for (const [id, row] of Object.entries(now.records)) {
    const a = old.records[id][mode],
      b = row[mode];
    assert.equal(b.w, a.w);
    assert.equal(b.h, a.h);
    if (mode === "front") assert.deepEqual(a, b, id);
    changes.push(b.edge / a.edge);
  }
  assert.equal(changes.length, 128);
  const min = Math.min(...changes),
    max = Math.max(...changes);
  assert(min > 0.995 && max < 1.005, "Edge change at " + mode);
  detail[mode] = { min, max };
}
const survey = read("review/survey");
const { cuts, ribs, distant, joint } = survey["back-180"];
const gains = {
  joint: 1 - joint[1].mean / joint[0].mean,
  strong: 1 - joint[1].high / joint[0].high,
  colour: 1 - distant[1].band / distant[0].band,
  diagonal: 1 - distant[1].contrast / distant[0].contrast,
  rim: 1 - cuts[1].warm / cuts[0].warm,
  stripe: 1 - ribs[1].band / ribs[0].band,
};
assert(
  gains.diagonal > 0.05 &&
    gains.colour > 0.14 &&
    gains.joint > 0.1 &&
    gains.strong > 0.15 &&
    gains.rim > 0.15 &&
    gains.stripe > 0.04 &&
    survey["start-0"].mae < 0.58,
);
const perf = {};
for (const tag of [
  "base",
  "confirm",
  "ordered",
  "rapidOld",
  "smooth1",
  "smooth2",
  "smooth3",
  "baseLoad",
  "oldLoad",
  "steady1",
  "steady2",
  "steady3",
]) {
  const data = read(tag + "/trace"),
    stress = !["base", "confirm", "ordered"].includes(tag);
  const summary = (perf[tag] = {});
  for (const id of stress ? ["0801"] : ["0801", "0803", "0906"]) {
    const sample = data[id];
    assert.deepEqual(
      [sample.w, sample.h, sample.rows.length],
      [1560, 1014, stress ? 60 : 40],
    );
    assert(sample.rows.every((t) => t.active && t.dt > 0));
    if (stress) {
      assert.equal(sample.load.length, 9);
      assert(
        sample.rows.some(
          (t) => t.at >= sample.load[1][1] && t.at <= sample.load.at(-1)[1],
        ),
      );
      assert.equal(!!sample.continuousWater, true);
    }
    summary[id] = {
      ...sample.summary,
      slowerThan160: sample.rows.filter((t) => t.dt > 160).length,
      overlap: stress
        ? sample.rows.filter(
            (t) => t.at >= sample.load[1][1] && t.at <= sample.load.at(-1)[1],
          ).length
        : null,
    };
  }
}
// Compare native and compact draws in the very same tab with identical
// shaders and animation time. Changes to the art between builds do not
// count as culling errors.
const visibility = read("visibility");
assert.equal(visibility.length, 9);
assert.deepEqual(
  new Set(visibility.map((x) => x.id)),
  new Set(["0802", "0404", "0301"]),
);
for (const check of visibility) {
  assert(check.counts[1] > 0 && check.counts[0] > check.counts[1]);
  assert(
    // Match the per-pair quantization bound in visibility.mjs, and
    // preserve the observed deltas in the output even when they pass.
    check.max <= 1 && check.mae < 0.001,
    "Waterfall changed after compaction",
  );
}
const colours = read("colours");
assert(colours.n === 35 && colours.maxShift < 1 && colours.worst.mae < 2);
const coverage = {};
for (const label of ["home", "phone"]) {
  const views = read(label + "/poses");
  assert.equal(views.length, 20);
  for (const v of views) {
    assert(v.w === views[0].w && v.h === views[0].h && v.order);
    assert(v.n > 1000 && v.holes / v.n < 0.005, label + " " + v.step);
    if (!v.step.startsWith("turn")) assert.equal(v.clear, 0, v.step);
  }
  coverage[label] = Object.fromEntries(
    views.map((v) => [v.step, v.holes / v.n]),
  );
}
const profile = read("pacedWater/comparison");
for (const id of ["0802", "0404", "0301"]) {
  const { metrics, timings } = profile[id];
  // Version 34 already compacts waterfall ranks. Check the new count
  // against both native Spark and the previous compact ordering.
  const raw = visibility.find((x) => x.id === id).counts[0];
  assert(
    timings[1][0] < raw * 0.4 && timings[1][0] < timings[0][0],
    "conservative clip inactive",
  );
  assert.equal(metrics.length, 3);
  assert(
    metrics.every((row) => row[3] > 0.98),
    "Loss of waterfall detail",
  );
}
const series = ["smooth1", "smooth2", "smooth3"].map(
  (name) => perf[name]["0801"],
);
const load = {
  max: Math.max(...series.map((r) => r.dt[2])),
  p95: series.map((r) => r.dt[1]),
  over160: series.reduce((n, r) => n + r.slowerThan160, 0),
  worstBaseline: Math.max(
    ...[perf.baseLoad, perf.oldLoad, perf.rapidOld].map((o) => o["0801"].dt[2]),
  ),
  rejectedTrial: Math.max(
    ...[perf.steady1, perf.steady2, perf.steady3].map((o) => o["0801"].dt[2]),
  ),
};
const fast = Object.fromEntries(
  [
    "base",
    "confirm",
    "oldA",
    "oldB",
    "newB",
    "newA",
    "ordered",
    "active",
    "liveRef",
  ].map((tag) => [tag, read(tag + "/trace")["0906"].summary]),
);
load.exceededPreviousPeak = series.some((r) => r.dt[2] >= 144.8);
assert(
  fast.confirm.dt[0] < fast.base.dt[0] &&
    fast.confirm.sort[0] < fast.base.sort[0],
);
console.log("Waterfall stress", load);
assert(!load.exceededPreviousPeak, "High load over 144.8ms");
assert(fast.ordered.dt[0] <= 34.4 && fast.ordered.sort[0] < fast.base.sort[0]);
const report = {
  detail,
  gains,
  perf,
  fast,
  visibility,
  colours,
  coverage,
  profile,
  load,
  ui: s.play,
  rolling: s.moving,
};
fs.writeFileSync(root + "verified.json", JSON.stringify(report, null, 2));
console.log(gains, detail);
for (const [k, v] of Object.entries(perf))
  console.log(
    k,
    Object.fromEntries(Object.entries(v).map(([id, row]) => [id, row.dt])),
  );
