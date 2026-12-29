import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const result = {};
let reference;
try {
  for (const mode of ["normal", "denied", "failed"]) {
    const p = await browser.newPage({
      viewport: { width: 1060, height: 700 },
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript((mode) => {
      const Original = window.Worker;
      window.attempts = 0;
      window.Worker = class extends Original {
        constructor(url, opts) {
          if (String(url).includes("splat-pack.worker")) {
            window.attempts++;
            if (mode === "denied")
              throw new DOMException("Blocked", "SecurityError");
          }
          super(url, opts);
        }
      };
    }, mode);
    let requests = 0;
    await p.route("**/*", async (r) => {
      const url = r.request().url();
      if (url.includes("peak0803.gsp")) requests++;
      if (mode === "failed" && url.includes("splat-pack.worker"))
        await r.abort();
      else await r.continue();
    });
    await p.goto(
      (process.argv[2] || "http://127.0.0.1:4190/") +
        "forms.html?angle=brush#M-0803",
    );
    await p.waitForSelector('#solo[data-loaded="M-0803"]', { timeout: 35000 });
    await p.waitForTimeout(1100);
    const attempts = await p.evaluate(() => window.attempts);
    const img = await sharp(await p.locator("#solo").screenshot())
      .raw()
      .toBuffer();
    reference ??= img;
    assert.equal(reference.length, img.length);
    let sum = 0;
    for (let i = 0; i < img.length; i++) sum += Math.abs(img[i] - reference[i]);
    const mad = sum / img.length;
    console.log(mode, (result[mode] = { attempts, requests, mad, errors }));
    assert.equal(attempts, 1);
    assert.equal(requests, mode === "failed" ? 2 : 1);
    assert.deepEqual(errors, []);
    assert(mad < 0.1);
    await p.close();
  }
  fs.writeFileSync(
    (process.env.QIANLI_CHECK_DIR || "checks/v18/") + "fallback.json",
    JSON.stringify({ passed: true, result }),
  );
} finally {
  await browser.close();
}
