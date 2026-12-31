import fs from "node:fs";
import assert from "node:assert/strict";
const root = process.env.QIANLI_CHECK_DIR || "checks/v30/";
const read = (path) =>
  JSON.parse(fs.readFileSync(root + path + ".json", "utf8"));
const data = {};
for (const key of ["summits", "clearance", "dolly", "flow", "transition"]) {
  const r = read(key);
  assert(r.passed, key);
  data[key] =
    key === "flow"
      ? Object.keys(r.views).length
      : key === "transition"
        ? r.results.map((t) => t.width)
        : r;
}
const solo = read("final/full");
assert(solo.passed && Object.keys(solo.records).length === 128);
data.peaks = Object.keys(solo.records).length;
data.closest = Math.min(
  ...Object.values(solo.records).flatMap((t) => [
    t[4].pair,
    t[9].pair,
    t[13].pair,
  ]),
);
const timed = read("timed/metrics");
data.rotation = Object.fromEntries(
  Object.entries(timed).map(([id, t]) => [id, t.interval.slice(0, 3)]),
);
data.routes = ["mountain", "falls"].flatMap((key) => {
  const run = (key === "mountain" && process.env.QIANLI_MOUNTAIN_RUN) || key;
  const r = read(run + "-rapid");
  assert.equal(r.errors.length, 0);
  return r.tests.map(({ stats: s }) => ({
    key,
    run,
    start: s.start,
    frames: s.draws,
    ms: s.ms,
    p95: s.drawP95,
    max: s.drawWorst,
    stalls: s.drawStalls,
    gaps: s.displayGaps,
    missing: s.missing,
  }));
});
assert.equal(data.routes.length, 4);
assert(data.routes.every((t) => !t.stalls && !t.gaps && !t.missing.length));
data.moving = ["home-1200", "home-390", "0906-1200"].map((name) => {
  const { results: r, errors } = read("final/turn-" + name);
  assert.deepEqual(errors, []);
  assert(
    r.every((t) => !t.soft && t.active && t.w === r[0].w && t.h === r[0].h),
  );
  return {
    name,
    frames: r.length,
    w: r[0].w,
    h: r[0].h,
    low: Math.min(...r.map((t) => t.low[0])),
    overall: Math.min(...r.map((t) => t.ratio)),
    weak: r.filter((t) => t.soft).length,
    loading: r.filter((t) => t.missing).length,
  };
});
for (const key of ["home", "phone"]) {
  const poses = read(key + "/poses"),
    { before, idle, path } = read(key + "/launch");
  assert.deepEqual(before.eye, idle.eye);
  const x = poses[0];
  const same = poses.filter((t) =>
    ["handoff", "zero", "restore", "back"].includes(t.step),
  );
  const ring = poses.filter((t) => t.step.startsWith("turn"));
  assert.equal(ring.length, 12);
  assert(ring.at(-1).delta.mae < 0.01);
  assert(same.every((t) => t.delta.mae < 0.01));
  data[key] = {
    count: x.count,
    w: x.w,
    h: x.h,
    fov: x.fov,
    angle: poses[2].yaw,
    core: x.core,
    clear: poses.slice(0, 8).map((t) => t.clear),
    weak: poses[2].holes,
    n: poses[2].n,
    err: Math.max(...same.map((t) => t.delta.mae)),
    steps: ring.length,
    field: [before.fov, path.at(-1).fov],
  };
}
if (fs.existsSync(root + "compare.json")) data.reference = read("compare");
if (fs.existsSync(root + "ui/results.json")) {
  const r = read("ui/results");
  assert(r.passed);
  data.play = {
    seconds: r.playSeconds,
    reverse: r.reverse.t,
    external: r.external,
    errors: r.err,
  };
}
fs.writeFileSync(root + "summary.json", JSON.stringify(data, null, 2));
console.log(JSON.stringify(data));
