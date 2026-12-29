// Acceptance summary and portable two-view gallery. All previews come from
// the finished renderer or the registered source crops.
import fs from "node:fs";
import assert from "node:assert/strict";
const v19 = process.env.QIANLI_CHECK_DIR === "checks/v19/";
const root = v19 ? "checks/v19/" : "checks/v18/";
const reference = v19 ? "checks/v18/" : "checks/v17/";
const read = (k) => JSON.parse(fs.readFileSync(root + k + ".json"));
function pass(k) {
  const q = read(k);
  assert(q.passed, k);
  return q;
}
const records = pass(v19 ? "../v18/records" : "records").cases,
  recovery = pass("fallback").result;
assert.equal(records, 656);
assert.equal(recovery.failed.requests, 2);
const texture = pass("texture").summary,
  models = pass("models").summary;
const runs = pass("runs").summary,
  sweep = read("after-sweep").summary;
const scan = read("scan").summary,
  clearance = pass("clearance");
const shots = pass("after/slopes").items,
  falls = pass("water/data").views;
const app = pass("../results"),
  pairs = read("pairs"),
  same = read("same");
assert.equal(pass("field").dabs, pass("../v16/strata").summary.nibs);
assert(pass("nibs").summary.newMax < 3.2);
assert.equal(pass("gestures").tests.length, 8);
assert.equal(pass("macro").cases.length, 3);
assert.equal(Object.keys(falls).length, 11);
assert.equal(runs.risk, 133);
assert.equal(runs.direct, 104);
assert.equal(sweep.downshifts + sweep.missed + sweep.targetDrops, 0);
assert.equal(scan.largeRatios + scan.below, 0);
assert.equal(clearance.ok, 26624);
assert(pairs.complete && !pairs.errors.length && pairs.pairs.length === 7);
for (const q of pairs.pairs) {
  assert(q.targetMotion < 1e-5);
  assert(
    q.id.startsWith("M")
      ? Math.abs(q.a.depth / q.c.depth - 1) < 0.03
      : q.eyeMotion < 1e-6,
  );
}
assert(!same.errors.length && same.eyeDifference < 1e-5);
for (const suffix of ["", "-off"])
  for (const key of ["join", "clouds", "rock", "peaks"])
    assert.deepEqual(
      same["from-item" + suffix][key].toSorted(),
      same["from-scene" + suffix][key].toSorted(),
    );
const sky = pass("heights").views;
for (const q of Object.values(sky)) if (q.overview) assert.equal(q.all, 36);
assert(sky.high.eye[1] > 650 && sky.high.all === 36);
assert.equal(texture.same, 128);
assert.equal(texture.images, 582);
const targets = Object.keys(shots)
  .filter((k) => shots[k].foot)
  .sort();
assert.equal(targets.length, 10);
const changed = [];
const embed = (mime, bytes) =>
  "data:image/" + mime + ";base64," + bytes.toString("base64");
const images = {};
for (const id of Object.keys(shots).sort()) {
  const row = (images[id] = {
    source: embed(
      "webp",
      fs.readFileSync("public/register/peaks/" + id + "-source.webp"),
    ),
  });
  for (const angle of Object.keys(shots[id])) {
    const path = "after/" + id + "-" + angle + ".jpg";
    const data = fs.readFileSync(root + path);
    const prior = fs.readFileSync(reference + path);
    if (!data.equals(prior)) changed.push(path);
    if (v19 && (angle === "brush" || angle === "macro"))
      row["old" + angle] = embed("jpeg", prior);
    row[angle] = embed("jpeg", data);
  }
  if (v19 && id === "M-0511") {
    row.oldturn = embed("jpeg", fs.readFileSync(reference + id + "-a.jpg"));
    row.turn = embed("jpeg", fs.readFileSync(root + id + "-a.jpg"));
  }
}
const lines = v19 ? pass("lines") : null;
const trials = (suffix) =>
  v19
    ? ["before", ...(suffix ? ["before2"] : []), "after", "repeat"]
    : ["base", "after", "repeat"];
const flights = {};
for (const suffix of ["", "-heavy"])
  for (const label of trials(suffix)) {
    const key = label + suffix;
    const q = pass(key + "-rapid");
    assert.equal(q.tests.length, 2);
    assert.equal(q.delay, suffix ? 350 : 200);
    const stats = q.tests.map((t) => t.stats);
    assert(stats.every((t) => t.travel > 1100 && t.settled && !t.gaps));
    const sum = (k) => stats.reduce((n, s) => n + s[k], 0);
    const times = q.tests
      .flatMap((t) =>
        v19 ? t.drawTimes : t.rows.map((r, i) => r.t - (t.rows[i - 1]?.t ?? 0)),
      )
      .sort((a, b) => a - b);
    if (v19)
      assert(times.length === sum("draws") && times.every(Number.isFinite));
    flights[key] = {
      samples: sum("frames"),
      draws: times.length,
      late: sum("displayGaps"),
      stalls: sum(v19 ? "drawStalls" : "stalls"),
      p95: Math.round(times[Math.floor(times.length * 0.95)]),
      worst: Math.round(times.at(-1)),
      jobs: stats.reduce((n, t) => n + (t.packing?.finished ?? 0), 0),
    };
  }
const result = {
  passed: true,
  records,
  recovery,
  models,
  texture,
  changed,
  lines:
    lines &&
    Object.fromEntries(
      ["macro", "brush", "turn"].map((k) => {
        const { rows, ...stats } = lines[k];
        return [k, stats];
      }),
    ),
  runs,
  sweep,
  scan,
  flights,
  playbackSeconds: app.playSeconds,
};
fs.writeFileSync(root + "inspection.json", JSON.stringify(result, null, 1));
console.log({ changed: changed.length, flights, play: result.playbackSeconds });
const table = ["", "-heavy"]
  .flatMap((suf) =>
    trials(suf).map((k, i) => {
      const f = flights[k + suf];
      return (
        (v19 && k.startsWith("before")
          ? '<tr class="baseline"><th>'
          : "<tr><th>") +
        (v19
          ? {
              before: "十八",
              before2: "十八复测",
              after: "十九",
              repeat: "十九复测",
            }[k]
          : ["十七", "十八", "十八复测"][i]) +
        "</th><td>" +
        (suf ? 350 : 200) +
        "</td><td>" +
        f.p95 +
        "</td><td>" +
        f.worst +
        "</td><td>" +
        f.stalls +
        (v19 ? "</td><td>" + (f.samples - f.draws) : "") +
        "</td><td>" +
        f.late +
        " / " +
        f.samples +
        "</td></tr>"
      );
    }),
  )
  .join("");
const layout = fs.readFileSync(root + "gallery.html", "utf8");
const fields = {
  images: JSON.stringify(images),
  targets: JSON.stringify(targets),
  table,
  matching: texture.images - changed.length,
  seconds: app.playSeconds.toFixed(1),
  samples: sweep.samples.toLocaleString("zh-CN"),
  ...(v19
    ? {
        beforeThin: lines.macro.before.thin.toLocaleString("zh-CN"),
        beforeBrush: lines.brush.before.thin.toLocaleString("zh-CN"),
        afterBrush: lines.brush.after.thin.toLocaleString("zh-CN"),
        afterThin: lines.macro.after.thin.toLocaleString("zh-CN"),
        beforeContrast: lines.macro.before.contrast.toFixed(2),
        afterContrast: lines.macro.after.contrast.toFixed(2),
        fewer: lines.macro.fewer,
        beforeTurn:
          lines.turn.rows["M-0511-a.jpg"][0].thin.toLocaleString("zh-CN"),
        afterTurn:
          lines.turn.rows["M-0511-a.jpg"][1].thin.toLocaleString("zh-CN"),
      }
    : {}),
};
fs.writeFileSync(
  root + "验收报告.html",
  layout.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    assert(Object.hasOwn(fields, key));
    return fields[key];
  }),
);
