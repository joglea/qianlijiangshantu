import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 1140, height: 778 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 700));
  });
  const poses = {};
  for (let q of process.argv.length > 4
    ? process.argv.slice(4)
    : ["side", "rock", "peak", "grove", "cabin", "eaves", "M-0801", "M-1201"]) {
    await p.goto(
      process.argv[2] +
        "?review&" +
        (q.startsWith("M") ? "item=" + q + "&angle=back" : "focus=" + q),
    );
    await p.waitForFunction(
      () => typeof window.review === "function" && !window.review().missing,
      null,
      { timeout: 24000 },
    );
    await p.keyboard.press("h");
    await p.waitForTimeout(470);
    const s = await p.evaluate(() => window.review());
    assert(s.count > 100000);
    poses[q] = {
      eye: s.eye,
      target: s.target,
      span: s.span,
      yaw: s.yaw,
      mode: s.mode,
    };
    await p.screenshot({
      path: "checks/v9/wide-" + process.argv[3] + "-" + q + ".jpg",
      quality: 94,
    });
    console.log(q, s.count, s.yaw.toFixed(2));
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    "checks/v9/" + process.argv[3] + "-poses.json",
    JSON.stringify(poses, null, 1),
  );
} finally {
  await browser.close();
}
