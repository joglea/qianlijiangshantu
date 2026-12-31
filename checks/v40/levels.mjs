import fs from "node:fs";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { build } from "esbuild";
const b = await build({
  entryPoints: ["atlas.js"],
  write: false,
  bundle: true,
  format: "esm",
  platform: "browser",
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
const catalog = Object.values(
  JSON.parse(fs.readFileSync("peaks.json", "utf8")),
);
const layouts = [
  [1200, 780],
  [390, 760],
];
const spanSteps = [
  582, 345.1, 344.9, 340.1, 339.9, 150, 110.1, 100.1, 99.9, 60.1, 59.9, 45.1,
  44.9, 21, 5,
];
const stats = {
  peaks: 0,
  poses: 0,
  coarse: 0,
  lost: 0,
  swaps: 0,
  drops: 0,
  surfaces: 0,
  examples: [],
};
const mapKey = (k) =>
  /^(peak|arc|ridge)\d{4}$/.test(k)
    ? "p" + k.slice(-4)
    : /^(rock|distant)\d{2}$/.test(k)
      ? "m" + k.slice(-2)
      : /^(shore|near|far)\d{2}$/.test(k)
        ? "t" + k.slice(-2)
        : null;
for (const [width, height] of layouts) {
  globalThis.innerWidth = width;
  const scene = new Atlas();
  for (const peak of catalog) {
    if (width === 1200) stats.peaks++;
    const target = new Vector3(...peak.center);
    let prev = new Map();
    for (const [yaw, tilt, span] of [
      ...spanSteps.map((span) => [0.24, 0.43, span]),
      ...spanSteps.map((span) => [1.55, 0.28, span]),
      ...spanSteps.map((span) => [3.2, 0.17, span]),
      ...Array.from({ length: 32 }, (_, i) => [(i * Math.PI) / 16, 0.45, 582]),
      ...Array.from({ length: 24 }, (_, i) => [(i * Math.PI) / 12, 0.1, 94]),
      ...Array.from({ length: 12 }, (_, i) => [(-i * Math.PI) / 6, 1.39, 30]),
    ]) {
      const pose = {
        target,
        span,
        radius: span * 2.35,
        yaw,
        tilt,
        scrollOrbit: span > 179,
        mist: true,
        fineShore: true,
      };
      const plan = scene.plan(pose, width / height, true, false);
      const keys = new Map();
      for (const k of plan.keys()) {
        const key = mapKey(k);
        if (!key) continue;
        assert(!keys.has(key), "dual representation " + key);
        keys.set(key, k);
        if (key[0] === "p" && !k.startsWith("peak")) stats.coarse++;
        const old = prev.get(key);
        if (old && old !== k) {
          if (key[0] === "p") {
            stats.swaps++;
            if (k.startsWith("ridge") || old.startsWith("peak")) stats.drops++;
          } else stats.surfaces++;
          if (stats.examples.length < 10)
            stats.examples.push([peak.key, span, old, k]);
        }
      }
      if (!plan.has(peak.key)) stats.lost++;
      prev = keys;
      scene.keys = new Set(plan.keys());
      stats.poses++;
    }
  }
}
console.log(stats);
fs.writeFileSync(
  "checks/v40/" + (process.argv[2] || "coverage") + ".json",
  JSON.stringify(stats, null, 2),
);
assert.equal(stats.peaks, 128);
assert.equal(stats.lost, 0);
assert.equal(stats.coarse, 0);
assert.equal(stats.swaps, 0);
assert.equal(stats.surfaces, 0);
