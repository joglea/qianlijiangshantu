import { build } from "esbuild";
import assert from "node:assert/strict";
import { Vector3 } from "three";
const b = await build({
  entryPoints: ["atlas.js"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
globalThis.innerWidth = 1200;
const atlas = new Atlas();
function survey(x) {
  const scene = {
    target: new Vector3(x, 126, 184),
    span: 64,
    radius: 150.4,
    yaw: Math.PI,
    tilt: (19 * Math.PI) / 180,
    flight: true,
    mist: true,
    fineShore: true,
    showEstimates: true,
  };
  return [...atlas.plan(scene, 1200 / 780, true, false).keys()]
    .filter((t) => /^(peak|ridge)/.test(t))
    .map((s) => s.slice(-4));
}
const initial = survey(10150);
console.log(initial);
for (const key of ["0512", "0511"])
  assert(initial.includes(key), "nearby ridge missing before launch " + key);
