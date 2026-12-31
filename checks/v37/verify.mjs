// Compare only like-for-like runs. Timing is a distribution, not a
// per-frame promise on other machines.
import { timing as combine } from "./pressure.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v37/";
const read = (file) => JSON.parse(fs.readFileSync(root + file + ".json"));
const s = read("summary"),
  old = read("../v36/final/full"),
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

const older = ["baseA", "baseB", "baseC"],
  current = ["newA", "newB", "newC"];
for (const tag of ["motionOld", "confirm", ...older, ...current]) {
  const data = read(tag + "/trace"),
    stress = !["motionOld", "confirm"].includes(tag);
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
      assert(sample.concurrent >= 12);
      assert(sample.water.length >= sample.concurrent);
      assert(sample.water.every((v, i) => !i || v > sample.water[i - 1]));
    }
    summary[id] = {
      ...sample.summary,
      concurrent: sample.concurrent,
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
const parity = read("parity");
assert(
  parity.length === 15 &&
    parity.every((x) => x.mae < 0.05 && x.max < 16 && x.hits > 0),
);
assert(visibility.every((x) => x.peak < 16 && x.masked < 0.05));
const profile = read("perf/comparison");
for (const id of ["0802", "0404", "0301"]) {
  const { metrics, timings } = profile[id];
  // Additional shelf splats can change the raw count. Compare the
  // compacted count to this build's full ordering for the same site.
  const raw = visibility.find((x) => x.id === id).counts[0];
  assert(
    timings[1][0] < raw * 0.4 && timings[1][0] < timings[0][0] * 1.02,
    "conservative clip inactive",
  );
  assert.equal(metrics.length, 3);
  assert(
    metrics.every((row) => row[3] > 0.98),
    "Loss of waterfall detail",
  );
}

const timing = (tags) => combine(tags.map((t) => read(t + "/trace")["0801"]));
const load = { old: timing(older), now: timing(current) };
const fast = Object.fromEntries(
  ["motionOld", "confirm"].map((tag) => [tag, perf[tag]["0906"]]),
);
console.log("Pressure", load);
assert(
  load.now.max < 144.8 &&
    load.now.max < load.old.max &&
    load.now.p95 < load.old.p95 &&
    load.now.median < load.old.median,
  "Pressure regression",
);
const close = read("review/contacts");
for (const [id, r] of Object.entries(close)) {
  assert(
    r.old.n > 5000 && r.now.n === r.old.n && r.ratio > 0.97 && r.ratio < 1.04,
    "Check edge coverage " + id,
  );
  assert(r.now.lit < r.old.lit && r.now.sum < r.old.sum, "Warm rim " + id);
}
const speed = (tags) => {
  const traces = tags.map((t) => read(t + "/trace")["0906"]);
  const rows = traces.flatMap((r) => r.rows);
  assert(
    traces.every(
      (t) =>
        t.rows.length === 40 &&
        t.w === 1560 &&
        t.h === 1014 &&
        t.rows.every((r) => r.active && r.patch > 0),
    ),
  );
  const stats = (key) => {
    const a = rows.map((t) => t[key]).sort((a, b) => a - b);
    return [a[60], a[113], a[119]];
  };
  return {
    dt: stats("dt"),
    rock: stats("rock"),
    cpu: stats("cpu"),
    predicted: traces.map((t) => t.rows.at(-1).predicted),
    runs: traces.map((r) => r.summary.dt),
  };
};
const spin = {
  old: speed(["spin3OldA", "spin3OldB", "spin3OldC"]),
  now: speed(["spin3A", "spin3B", "spin3C"]),
};
const pilot = {
  old: speed(["motionOld", "spinPrevB", "spinPrevC"]),
  now: speed(["confirm", "spinB", "spinC"]),
};
// Separate a deliberate pigment change from a change to projection.
const delta = read("nextFrames/delta"),
  samePaint = read("stillPaint/delta");
assert(
  delta.length === 21 && delta.every((t) => t.edge > 0.97 && t.edge < 1.04),
);
assert(
  samePaint.length === 21 &&
    samePaint.every((t) => t.mae === 0 && t.peak === 0 && t.edge === 1),
);
console.log("Fast orbit", spin);
assert(
  spin.now.dt[2] < spin.old.dt[2] &&
    spin.now.dt[1] < spin.old.dt[1] &&
    spin.now.rock[1] < spin.old.rock[1] &&
    spin.now.predicted.every((n) => n > 0),
);
const report = {
  pilot,
  samePaint,
  delta,
  spin,
  close,
  parity,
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
