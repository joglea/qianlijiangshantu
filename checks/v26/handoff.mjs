// Check the requested models before any worker or network timing can mask a late start.
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { build } from "esbuild";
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
const peaks = JSON.parse((await import("node:fs")).readFileSync("peaks.json"));
for (const [w, h] of [
  [390, 700],
  [840, 560],
]) {
  const a = new Atlas();
  globalThis.innerWidth = w;
  const span = 146 * Math.max(1, (1.42 * h) / w);
  const pose = {
    target: new Vector3(5440, 52, 308),
    yaw: 0,
    tilt: (17 * Math.PI) / 180,
    span,
    radius: 2.35 * span,
    flight: true,
    anchored: false,
    fineShore: true,
  };
  const plan = a.plan(pose, w / h, true, false);
  assert(plan.has("peak0805") && plan.has("peak0806"));
  const selected = [...plan.keys()].filter((k) => k.startsWith("peak"));
  assert(
    selected.reduce((s, k) => s + peaks[k.slice(4)].count, 0) <=
      (w < 700 ? 1240000 : 1760000),
  );
  const started = [];
  a.fetch = async (k) => {
    started.push(k);
    a.queue.set(k, true);
  };
  a.sync(plan, true);
  const tile = w < 700 ? "near12" : "shore12";
  assert(started.includes(tile) && started.includes("rock12"));
  assert(!started.includes("ridge0806"));
  if (w < 700) {
    a.anticipate(pose, w / h, new Vector3());
    assert(a.queue.has("peak0807") && a.queue.has("peak0811"));
    assert(a.queue.size <= 11);
    const origin = [...a.queue.keys()];
    a.anticipate(pose, w / h, new Vector3());
    assert.deepEqual([...a.queue.keys()], origin);
  }
  console.log(w, started);
}
