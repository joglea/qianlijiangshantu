// The source is a fixed table of the previous edition's paired captures.
// Assign a bounded pressure, uniform over the entire 3D model. It does
// not depend on yaw, device, camera pose, current frame or motion.
import fs from "node:fs";
import assert from "node:assert/strict";
const source = JSON.parse(fs.readFileSync("checks/v28/full.json"));
assert(source.passed);
const loads = {};
for (const [id, r] of Object.entries(source.records)) {
  const fall = 1 - r[13].edge / r[4].edge;
  if (fall <= 0) continue;
  // Quiet, medium and strong dry-brush loads; avoid increasing the density
  // of marks on already busy formations.
  loads["peak" + id.slice(2)] =
    fall > 0.145
      ? 1.1
      : fall > 0.09
        ? 0.92
        : fall > 0.052
          ? 0.76
          : fall > 0.025
            ? 0.58
            : 0.39;
}
assert.equal(Object.keys(loads).length, 51);
fs.writeFileSync("rock-pressure.json", JSON.stringify(loads, null, 2) + "\n");
