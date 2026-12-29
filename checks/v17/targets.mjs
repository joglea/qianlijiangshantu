import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
// The group is frozen by the previous release's published comparison.
const rows = JSON.parse(readFileSync("checks/v16/palette.json")).rows;
export const targets = Object.keys(rows)
  .filter((k) => rows[k].after >= rows[k].before)
  .sort();
assert.equal(targets.length, 10);
process.env.QIANLI_CHECK_DIR ??= "checks/v17/";
process.env.QIANLI_BASELINE ??= "checks/v16/after/";
process.env.QIANLI_TARGETS = targets.join(",");
if (process.argv.includes("--colour"))
  process.env.QIANLI_ANGLES = "front,back,foot,oblique";
await import("../v15/slopes.mjs");
