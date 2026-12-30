// Verify that the shared link reproduces the cabinet's four physical clicks.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1060, height: 700 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto("http://127.0.0.1:4190/forms.html?angle=brush&step=4#M-0801");
  await p.addStyleTag({
    content:
      "#solo{position:fixed!important;inset:0 auto auto 0!important;width:480px!important;height:320px!important;z-index:100!important;}",
  });
  await p.waitForSelector('#solo[data-loaded="M-0801"]');
  async function take() {
    await p.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame);
      for (let i = 0; i < 6; i++) await frame();
    });
    await p.waitForFunction(() => {
      const d = document.querySelector("#solo").dataset;
      return +d.rockCount > 0 && d.viewPending === "0" && d.rockPending === "0";
    });
    return sharp(
      await p.screenshot({ clip: { x: 0, y: 0, width: 480, height: 320 } }),
    )
      .jpeg({ quality: 96 })
      .toBuffer();
  }
  const linked = await take();
  await p.evaluate(() => {
    document.querySelector('[data-view="brush"]').click();
    for (let i = 0; i < 4; i++) document.getElementById("in").click();
  });
  assert(!new URL(p.url()).searchParams.has("step"));
  const clicked = await take();
  assert.deepEqual(errors, []);
  assert(
    linked.equals(clicked),
    "Direct brush preset must reproduce the four zoom clicks",
  );
  assert(
    linked.equals(fs.readFileSync("checks/v26/after-solo/0801-4.jpg")),
    "The release frame differs from the reviewed plate",
  );
  console.log("M-0801 step 4 matches manual zoom and the reviewed frame");
} finally {
  await browser.close();
}
