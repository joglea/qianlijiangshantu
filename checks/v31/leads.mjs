import { build } from "esbuild";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import fs from "node:fs";
const compiled = await build({
  entryPoints: ["atlas.js"],
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const route = JSON.parse(
  fs.readFileSync(
    "checks/v31/" + (process.argv[2] || "mountain") + "-rapid.json",
  ),
).tests[0];
const samples = route.rows;
const atlas = new Atlas();
globalThis.innerWidth = 1200;
const v = new Vector3();
const view = {
  flight: true,
  tilt: (17 * Math.PI) / 180,
  yaw: 0,
  radius: 87 * 2.35,
  span: 87,
  mist: true,
  fineShore: true,
  showEstimates: true,
};
const x = 5150;
const test = { ...view, target: new Vector3(x, 157, -202) };
atlas.requested = atlas.plan(test, 1200 / 780, true, false);
// Fill the transport slots so only the synchronous forecast runs.
for (let j = 0; j < 18; j++)
  atlas.queue.set(j < 2 ? "far" + j : "near" + j, null);
atlas.anticipate(test, 1200 / 780, v);
console.log([...atlas.predicted.keys()]);
assert(
  atlas.predicted.has("peak0801"),
  "Large crest not prepared before moving",
);
const late = samples.filter((r) =>
  r.request.some((k) => k.startsWith("peak") && !r.display.includes(k)),
);
assert.equal(late.length, 0, "Active frames still using distant peaks");
