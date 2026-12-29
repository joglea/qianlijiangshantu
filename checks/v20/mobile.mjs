import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const root = process.env.QIANLI_CHECK_DIR || "checks/v20/";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const out = { cases: [], errors: [] };
try {
  for (const [width, height, id, quiet] of [
    [390, 844, "V-0501", false],
    [320, 640, "V-0402", true],
  ]) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width, height },
      reducedMotion: quiet ? "reduce" : "no-preference",
    });
    page.on("pageerror", (e) => out.errors.push(e.message));
    page.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) out.errors.push(r.url());
    });
    await page.goto("http://127.0.0.1:4190/?review&item=" + id);
    await page.waitForFunction(
      (id) =>
        window.review?.().subject === id &&
        !window.review().finePending &&
        !window.review().missing,
      id,
      { timeout: 48000 },
    );
    const start = await page.evaluate(() => window.review().motion);
    assert.equal(!!start.gain, !quiet);
    const toggle = async () => {
      await page.locator("#nearby").tap();
      await page.locator("#flowControl").scrollIntoViewIfNeeded();
      await page.locator("#flow").tap();
      await page.locator("#panel .close").tap();
    };
    if (quiet) await toggle();
    const time = await page.evaluate(() => window.review().motion.time);
    await page.waitForFunction(
      (time) =>
        window.review().motion.gain > 0 && window.review().motion.time !== time,
      time,
    );
    await page.screenshot({
      path: root + "mobile-" + width + ".jpg",
      quality: 94,
    });
    await toggle();
    await page.waitForFunction(() => !window.review().motion.gain);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert(overflow <= 1);
    out.cases.push({ width, height, id, quiet, overflow });
    await page.close();
  }
  assert.deepEqual(out.errors, []);
  out.passed = true;
  console.log(out);
} finally {
  fs.writeFileSync(root + "mobile.json", JSON.stringify(out));
  await browser.close();
}
