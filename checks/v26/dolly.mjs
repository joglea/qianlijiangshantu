import fs from "node:fs";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { orbitPose } from "../../lens.js";
const mod = await build({
  entryPoints: ["atlas.js"],
  bundle: true,
  format: "esm",
  write: false,
  platform: "browser",
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(mod.outputFiles[0].contents).toString("base64")
);
const atlas = new Atlas(),
  bytes = gunzipSync(fs.readFileSync("public/atlas/ground.gsz"));
atlas.ground = new Uint16Array(
  bytes.buffer,
  bytes.byteOffset,
  bytes.length / 2,
);
const peaks = Object.values(JSON.parse(fs.readFileSync("peaks.json")));
const summary = {
  peaks: peaks.length,
  samples: 0,
  minimum: Infinity,
  approaches: 0,
};
for (const peak of peaks) {
  const [x, y, z] = peak.center;
  for (let angle = 0; angle < 360; angle += 15) {
    const yaw = (angle * Math.PI) / 180;
    for (const span of [60, 48, 42, 36, 32, 28, 24, 20, 16, 12, 9, 6, 4]) {
      const s = {
        yaw,
        tilt: 0.41,
        span,
        target: { x, y, z },
        radius: span * 2.35,
      };
      const pose = orbitPose(s, atlas);
      const d = pose.radius * Math.cos(pose.tilt);
      const clearance =
        y +
        pose.radius * Math.sin(pose.tilt) -
        atlas.height(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d);
      assert(clearance >= 3.6 && pose.radius >= s.radius - 1e-6, peak.key);
      assert.deepEqual(pose, orbitPose(s, atlas));
      if (pose.radius < orbitPose({ ...s, span: 60 }, atlas).radius - 0.00001)
        summary.approaches++;
      summary.minimum = Math.min(summary.minimum, clearance);
      summary.samples++;
    }
  }
}
assert(summary.approaches > 0);
console.log(summary);
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v26/") + "dolly.json",
  JSON.stringify({ passed: true, ...summary }),
);
