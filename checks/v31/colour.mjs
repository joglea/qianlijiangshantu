import assert from "node:assert/strict";
import fs from "node:fs";
const load = (name) =>
  JSON.parse(fs.readFileSync("checks/v31/" + name + "/full.json"));
const base = load("pigment-base"),
  trial = load(process.argv[2]);
assert(base.passed && trial.passed);
const ids = Object.keys(base.records);
assert.equal(ids.length, 128);
let fixed = 0;
const ratios = ids.map((k) => {
  const a = base.records[k],
    b = trial.records[k];
  if (a.front.mean === b.front.mean && a.front.edge === b.front.edge) fixed++;
  const range = (r) => r.rb + 0.7 * r.green;
  return {
    id: k,
    old: range(a.back),
    now: range(b.back),
    front: range(a.front),
    edge: b.back.edge / a.back.edge,
  };
});
const mean = (k) => ratios.reduce((s, r) => s + r[k], 0) / ids.length;
const report = {
  fixed,
  old: mean("old"),
  now: mean("now"),
  front: mean("front"),
  better: ratios.filter((r) => r.now > r.old).length,
  edge: mean("edge"),
};
console.log(report);
fs.writeFileSync(
  "checks/v31/" + process.argv[2] + "/colour.json",
  JSON.stringify({ report, ratios }, null, 1),
);
assert.equal(fixed, 128, "Registered front changed");
assert(report.now > 1.13 * report.old, "Back slopes remain muted");
assert(
  report.better >= 95 && report.edge > 0.96,
  "Detail or chroma regression",
);
