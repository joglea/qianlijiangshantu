// Compare only like-for-like runs. Timing is a distribution, not a
// per-frame promise on other machines.
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v33/";
const read = (file) => JSON.parse(fs.readFileSync(root + file + ".json"));
const s = read("summary"),
  old = read("../v32/final/full"),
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
const { cuts, ribs } = survey["back-180"];
const gains = {
  rim: 1 - cuts[1].warm / cuts[0].warm,
  stripe: 1 - ribs[1].band / ribs[0].band,
};
assert(gains.rim > 0.3 && gains.stripe > 0.2 && survey["start-0"].mae < 0.58);
const perf = {};
for (const tag of ["base", "confirm", "start", "pair1", "pair2", "playing"]) {
  const data = read(tag + "/trace"),
    stress = tag !== "base" && tag !== "confirm";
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
      assert.equal(!!sample.continuousWater, tag === "playing");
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
const report = { detail, gains, perf, ui: s.play, rolling: s.moving };
fs.writeFileSync(root + "verified.json", JSON.stringify(report, null, 2));
console.log(gains, detail);
for (const [k, v] of Object.entries(perf))
  console.log(
    k,
    Object.fromEntries(Object.entries(v).map(([id, row]) => [id, row.dt])),
  );
