import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const dir = "checks/v7/";
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const cases = [
  ["H-1201", 1.22, -30, 26],
  ["T-0949-05", 1.65, 29, 23],
  ["T-0147-04", 1.07, -16, 22],
  ["T-0552-04", 1.42, 28, 21],
  ["T-0106-03", 1.26, -25, 31],
  ["H-0704-04", 1.76, -37, 23],
  ["T-0302-34", 0.76, 23, 16],
  ["H-0880-01", 1.59, 12, 18],
  ["T-0141-07", 1.45, 31, 26],
  ["T-0847-03", 1.32, -28, 32],
];
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], shots: {} };
try {
  for (const [version, url] of [
    ["old", process.argv[2]],
    ["new", process.argv[3] || "http://127.0.0.1:4190/"],
  ]) {
    const p = await b.newPage({ viewport: { width: 1260, height: 762 } });
    p.on("pageerror", (e) => report.errors.push(e.message));
    await p.goto(url + "?review");
    await p.waitForSelector("#loading", { state: "hidden" });
    await p.keyboard.press("h");
    for (const [id, scale, yaw, tilt] of cases) {
      const o = items.find((o) => o.id === id);
      const pose = [...o.world, scale * o.field, yaw, tilt, 2.35];
      await p.evaluate((a) => window.aim(a), pose);
      await p.waitForFunction(
        (x) => {
          const s = window.review();
          return (
            s.mode === "orbit" && !s.missing && Math.abs(s.target[0] - x) < 0.05
          );
        },
        pose[0],
        { timeout: 50000 },
      );
      await p.waitForTimeout(860);
      const s = await p.evaluate(() => window.review());
      const stamp = { eye: s.eye, target: s.target, span: s.span, yaw: s.yaw };
      if (version === "old") report.shots[id] = { pose, stamp };
      else assert.deepEqual(stamp, report.shots[id].stamp);
      await p.screenshot({
        path: dir + version + "-" + id + ".jpg",
        quality: 96,
      });
      console.log(version, id, s.count);
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(dir + "paired.json", JSON.stringify(report, null, 1));
  await b.close();
}
