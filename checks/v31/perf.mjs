import assert from "node:assert/strict";
import fs from "node:fs";
const read = (tag) =>
  JSON.parse(fs.readFileSync("checks/v31/" + tag + "/metrics.json"))["0801"];
const before = read("baseline"),
  after = read(process.argv[2]);
assert.deepEqual([after.w, after.h, after.dt.length], [1560, 1014, 40]);
console.log(
  "median frame, order, submitted",
  after.interval[0],
  after.order[0],
  after.count[0],
);
assert(
  after.count[0] < 0.8 * before.count[0],
  "Hidden ranges still reach the sorter",
);
assert(
  after.interval[0] < 0.9 * before.interval[0],
  "No measurable fast-turn improvement",
);
assert(after.order[0] < 0.87 * before.order[0], "Ordering cost has not fallen");
