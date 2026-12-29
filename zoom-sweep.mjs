// Drive the real selector at a fixed pose. No rendering or network needed.
import { build } from "esbuild";
import fs from "node:fs";
import assert from "node:assert/strict";
import { views } from "./stops.js";
const b = await build({
  entryPoints: ["atlas.js"],
  format: "esm",
  platform: "browser",
  bundle: true,
  write: false,
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
const book = JSON.parse(fs.readFileSync("peaks.json"));
const version = process.argv[2] || "after";
const spans = [
  544, 478, 422, 380, 348, 343, 302, 274, 256, 250, 248, 247, 242, 215, 184,
  157, 127, 101, 85, 75, 60, 45, 31, 20, 13, 9, 6, 4,
];
const report = {
  samples: 0,
  demotions: [],
  targetDrops: [],
  missed: [],
  peakGroup: [],
  states: [],
  high: 0,
};
function run(key, pose, phone, annotated, context) {
  const [x, y, z, span, a, t] = pose;
  const atlas = new Atlas();
  const aspect = phone ? 390 / 844 : 1440 / 900;
  globalThis.innerWidth = phone ? 390 : 1440;
  let previous = null,
    previousSpan;
  const id = book[key]?.key;
  const log = [];
  for (const span of spans) {
    const s = {
      target: { x, y, z },
      yaw: (a * Math.PI) / 180,
      tilt: (t * Math.PI) / 180,
      span,
      radius: span * 2.35,
      canonical: false,
      fineShore: true,
      mountain: annotated ? id : undefined,
    };
    const plan = atlas.plan(s, aspect, true, false);
    const active = [...plan.keys()].filter((k) => /^peak\d/.test(k));
    const size = active.reduce((n, k) => n + book[k.slice(4)].count, 0);
    report.high = Math.max(report.high, size);
    if (previous) {
      for (const k of previous)
        if (plan.has("ridge" + k.slice(4))) {
          const event = [
            key,
            phone ? "phone" : "desk",
            context,
            a,
            previousSpan,
            span,
            k,
          ];
          report.demotions.push(event);
          if (k === id) report.targetDrops.push(event);
        }
    }
    if (span === 20 && id && !plan.has(id))
      report.missed.push([key, phone, context, a]);
    if (!id) log.push([span, ...active]);
    report.samples++;
    previous = active;
    previousSpan = span;
    atlas.keys = new Set(plan.keys());
  }
  if (!id) report.states.push([key, phone, log]);
}
for (const phone of [false, true]) {
  for (const key of [
    "peak",
    "rock",
    "backrange",
    "side",
    "ravine",
    "grove",
    "eaves",
  ])
    run(key, views[key], phone, false, "stop");
  for (const [code, m] of Object.entries(book)) {
    for (const yaw of [0, 95, 172])
      run(code, [...m.crest, 540, yaw, 24], phone, false, "crest");
    run(code, [...m.center, 540, 172, 22], phone, true, "catalogue");
  }
}
const summary = {
  samples: report.samples,
  downshifts: report.demotions.length,
  targetDrops: report.targetDrops.length,
  missed: report.missed.length,
  high: report.high,
};
console.log(summary);
console.log("target drops", report.targetDrops.slice(0, 12));
for (const [key, phone, log] of report.states.filter((a) =>
  ["peak", "side", "backrange"].includes(a[0]),
))
  console.log(
    key,
    phone,
    JSON.stringify(
      log.filter(
        (a, i) => !i || log[i - 1].slice(1).join() != a.slice(1).join(),
      ),
    ),
  );
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v13/") + version + "-sweep.json",
  JSON.stringify({ summary, ...report }),
);
if (version === "after") {
  assert.equal(summary.downshifts, 0);
  assert.equal(summary.targetDrops, 0);
  assert.equal(summary.missed, 0);
}
