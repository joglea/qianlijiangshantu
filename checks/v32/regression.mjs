// After checks/v30/summary.mjs. Keep angular comparisons and concurrent
// readback stress separate. Never pool different camera paths into one FPS.
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v32/";
const read = (path) => JSON.parse(fs.readFileSync(root + path + ".json"));
const old = read("../v31/final/full"),
  current = read("final/full");
assert(old.passed && current.passed);
const checks = {};
for (const view of ["front", "back", "side", "brush", 4, 9, 13]) {
  const ratios = [];
  for (const [key, row] of Object.entries(current.records)) {
    const a = old.records[key][view],
      b = row[view];
    if (view === "front") assert.deepEqual(b, a, key);
    assert.equal(a.w, b.w);
    assert.equal(a.h, b.h);
    ratios.push(b.edge / a.edge);
    assert(Math.abs(a.mean - b.mean) < 0.3, key + " tone");
  }
  assert.equal(ratios.length, 128);
  const min = Math.min(...ratios),
    max = Math.max(...ratios);
  assert(min > 0.995 && max < 1.005, view + " edge");
  checks[view] = { min, max };
}
const summary = read("summary");
assert.equal(summary.flow, 11);
assert.equal(summary.play.errors.length, 0);
assert(summary.moving.every((r) => r.low > 0.98 && r.weak === 0));
const runs = {};
for (const tag of [
  "original",
  "timed",
  "clean",
  "v32test",
  "control",
  "repeat",
]) {
  const m = read(tag + "/metrics");
  runs[tag] = {};
  for (const id of ["0801", "0803", "0906"]) {
    const a = m[id];
    assert.deepEqual([a.w, a.h, a.dt.length], [1560, 1014, 40]);
    runs[tag][id] = {
      dt: a.interval.slice(0, 3),
      order: a.order[0],
      count: a.count[0],
    };
  }
}
for (const [a, b] of [
  ["original", "timed"],
  ["clean", "v32test"],
]) {
  for (const id of Object.keys(runs[b]))
    assert(runs[b][id].count < runs[a][id].count * 0.7, id + " sorting budget");
}
const marks = read("review/seams");
const sum = (k) => marks.slice(0, 4).reduce((n, t) => n + t[k], 0);
const area = 1 - sum("now") / sum("old");
console.log({ checks, runs, area });
fs.writeFileSync(
  root + "regression.json",
  JSON.stringify({ checks, runs, area }, null, 2),
);
