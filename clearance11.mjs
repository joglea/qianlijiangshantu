import assert from "node:assert/strict";
import { orbitPose, orbitRadius } from "./lens.js";
import { build } from "esbuild";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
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
const atlas = new Atlas();
const data = gunzipSync(fs.readFileSync("public/atlas/ground.gsz"));
atlas.ground = new Uint16Array(data.buffer, data.byteOffset, data.length / 2);
const peaks = JSON.parse(fs.readFileSync("peaks.json"));
let worst = [],
  n = 0,
  ok = 0,
  previousBad = 0,
  originalWorst = Infinity,
  lowest = Infinity;
for (const [code, m] of Object.entries(peaks))
  for (const point of ["center", "crest"]) {
    const [x, y, z] = m[point];
    for (const deg of [0, 45, 89, 134, 172, 220, 270, 315]) {
      const yaw = (deg * Math.PI) / 180;
      const tilt = (22 * Math.PI) / 180;
      const dx = Math.sin(yaw) * Math.cos(tilt),
        dy = Math.sin(tilt),
        dz = Math.cos(yaw) * Math.cos(tilt);
      let min = Infinity,
        at = 0;
      for (const span of [
        540, 400, 300, 248, 147, 120, 82, 62, 42, 26, 16, 6, 4,
      ]) {
        const s = { radius: span * 2.35, target: { x, y, z }, yaw, tilt };
        const original = orbitRadius(s, atlas);
        const oldGap =
          y +
          dy * original -
          atlas.height(x + dx * original, z + dz * original);
        if (oldGap <= 0) previousBad++;
        originalWorst = Math.min(oldGap, originalWorst);
        const pose = orbitPose(s, atlas),
          r = pose.radius;
        assert(pose.axisTilt === s.tilt);
        let flat = r * Math.cos(pose.tilt);
        let gap =
          y +
          Math.sin(pose.tilt) * r -
          atlas.height(x + Math.sin(yaw) * flat, z + Math.cos(yaw) * flat);
        lowest = Math.min(lowest, gap);
        if (gap < min) {
          min = gap;
          at = [span, r];
        }
        n++;
        if (gap > 0) ok++;
      }
      if (min < 1) worst.push({ code, point, deg, min, at });
    }
  }
worst.sort((a, b) => a.min - b.min);
const report = {
  samples: n,
  previousBad,
  originalWorst,
  lowest,
  ok,
  worst: worst.slice(0, 10),
  passed: ok === n && Number.isFinite(lowest),
};
console.log(report);
fs.writeFileSync((process.env.QIANLI_CHECK_DIR || "checks/v13/") + "clearance.json", JSON.stringify(report, null, 2));
assert(report.passed);
