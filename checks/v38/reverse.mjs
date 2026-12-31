import fs from "node:fs";
import assert from "node:assert/strict";
const dir = process.env.QIANLI_CHECK_DIR || "checks/v38/";
for (let name of process.argv.slice(2)) {
  const run = JSON.parse(fs.readFileSync(dir + name + "-rapid.json"));
  const { stats, rows, drawTimes } = run.tests.at(-1);
  assert(run.passed && run.water && run.delay === 350 && stats.start === 10150);
  assert(
    stats.gaps === 0 &&
      stats.displayGaps === 0 &&
      stats.settled &&
      stats.travel >= 1100 &&
      stats.draws > 70,
  );
  assert(
    rows.every(
      (r) =>
        r.order.width === 1560 && r.order.height === 1014 && r.order.depth <= 2,
    ),
  );
  const q = drawTimes[Math.ceil(0.95 * drawTimes.length) - 1];
  console.log(name, stats.draws, q.toFixed(2), drawTimes.at(-1).toFixed(2));
  assert(q < 70 && drawTimes.at(-1) < 100, "Reverse flight frame budget");
}
