// Check model identity across both sides of the 100 and 340 unit
// coverage boundaries. These are selection checks, not rendered pixels.
import { build } from "esbuild";
import fs from "node:fs";
import { Vector3 } from "three";
import assert from "node:assert/strict";
const m = await build({
  entryPoints: ["atlas.js"],
  bundle: true,
  platform: "browser",
  format: "esm",
  write: false,
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(m.outputFiles[0].contents).toString("base64")
);
const catalog = Object.values(JSON.parse(fs.readFileSync("peaks.json")));
for (const width of [390, 1200]) {
  globalThis.innerWidth = width;
  const a = new Atlas(),
    aspect = width / (width === 390 ? 760 : 780);
  let plans = 0,
    max = 0;
  for (const p of catalog) {
    const s = {
      target: new Vector3(...p.crest),
      mountain: p.key,
      mist: true,
      span: 128,
      radius: 300,
      yaw: 0,
      tilt: 0.36,
      fineShore: true,
    };
    const r = a.reserveOrbit(s, aspect);
    max = Math.max(max, r.size);
    for (const [j, span] of [
      560, 341, 339, 120, 101, 99, 72, 35, 20, 5,
    ].entries()) {
      const plan = a.plan(
        { ...s, span, yaw: j * 2.45, radius: span * 2.35 },
        aspect,
        true,
        false,
      );
      assert(plan.has(p.key), p.key);
      const models = [...plan.keys()].filter((k) =>
        /^(arc|peak|ridge)/.test(k),
      );
      assert.equal(models.length, new Set(models.map((k) => k.slice(-4))).size);
      plans++;
    }
    a.trackOrbit({ ...s, flight: true }, aspect);
    assert.equal(a.reserve, null);
  }
  assert.equal(plans, 1280);
  console.log({ width, plans, max });
}
