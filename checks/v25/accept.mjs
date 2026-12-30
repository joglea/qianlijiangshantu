// Run from the project root against the Vite production preview on 4190.
// Isolate timed tests from screenshots and other GPU work.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { strict as assert } from "node:assert";
const env = {
  ...process.env,
  QIANLI_CHECK_DIR: "checks/v25/",
  QIANLI_BASELINE: "checks/v24/after/",
};
const old = env.QIANLI_REFERENCE_BUNDLE || "checks/v25/v24-bundle";
delete env.QIANLI_REFERENCE_BUNDLE;
delete env.QIANLI_URL;
delete env.TEST_URL;
const group = process.argv[2] || "all";
const groups = ["speed", "peaks", "scene", "report"];
assert(
  [...groups, "all"].includes(group),
  "Expected all, speed, peaks, scene or report",
);
const wants = (name) => group === "all" || group === name;
function run(file, args = [], reference = false) {
  const command = file.endsWith(".py") ? "python" : process.execPath;
  console.log(file, ...args);
  const result = spawnSync(command, [file, ...args], {
    env: reference ? { ...env, QIANLI_REFERENCE_BUNDLE: old } : env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, file);
}
if (wants("speed")) {
  assert(
    existsSync(join(old, "index.html")) && existsSync(join(old, "assets")),
    "Set QIANLI_REFERENCE_BUNDLE to the extracted V24 site",
  );
  const url = "http://127.0.0.1:4190/";
  run("checks/v25/flight.mjs");
  run("checks/v25/handoff.mjs");
  for (const id of [
    "old-falls",
    "release-falls",
    "repeat-falls",
    "reference-falls",
    "old-pair",
    "new-pair",
    "new2-pair",
    "old2-pair",
    "release",
  ]) {
    const args = [id, url, "--water"];
    if (id !== "release") args.push("--stress");
    if (id.endsWith("-falls")) args.push("--falls");
    run("checks/v14/rapid.mjs", args, /^(old|reference)/.test(id));
  }
}
if (wants("speed")) {
  run("checks/v25/motion.mjs", ["before"], true);
  run("checks/v25/motion.mjs", ["after"]);
  run("checks/v25/burst.mjs");
}
if (wants("peaks")) {
  for (const key of ["cells", "dolly", "recovery"])
    run("checks/v25/" + key + ".mjs");
  for (const mode of ["orbit", "solo"])
    run("checks/v25/focus.mjs", ["after", mode]);
  run("checks/v25/preset.mjs");
  for (const key of ["texture", "macro"]) run("checks/v15/" + key + ".mjs");
}
if (wants("scene")) {
  for (const file of [
    "checks/v14/scan.mjs",
    "clearance11.mjs",
    "checks/v14/runs.mjs",
    "gestures11.mjs",
    "checks/v14/heights.mjs",
    "checks/v14/transitions.mjs",
    "checks/v14/same.mjs",
    "checks/v18/fallback.mjs",
    "checks/v20/flow.mjs",
    "checks/v16/field.mjs",
    "checks/v15/nibs.mjs",
    "checks/v14/models.py",
    "checks/v18/records.mjs",
    "check.mjs",
  ])
    run(file);
  run("zoom-sweep.mjs", ["after"]);
}
if (wants("report")) {
  run("checks/v25/report.mjs");
  run("checks/v25/offline.mjs");
}
