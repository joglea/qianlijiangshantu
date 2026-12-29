import fs from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chromium" });
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().startsWith("http")) errors.push(r.url());
  });
  await page.goto(new URL("./验收报告.html", import.meta.url).href, {
    timeout: 60000,
  });
  assert.equal(await page.locator("#pick option").count(), 128);
  for (const w of [1280, 390, 320]) {
    await page.setViewportSize({ width: w, height: 840 });
    for (const id of ["M-0206", "M-0803", "M-0410"]) {
      await page.selectOption("#pick", id);
      for (const mode of ["macro", "shape", "front", "brush"]) {
        await page.locator('[data-mode="' + mode + '"]').click();
        assert(
          await page.evaluate(async () => {
            const imgs = [...document.images];
            await Promise.all(imgs.map((el) => el.decode()));
            return (
              imgs.every((el) => el.naturalWidth > 0) &&
              document.documentElement.scrollWidth <= innerWidth + 1
            );
          }),
        );
      }
    }
    await page.selectOption("#pick", "M-0206");
    await page.locator("#next").click();
    await page.locator("#prev").click();
    assert.equal(await page.inputValue("#pick"), "M-0206");
    await page.screenshot({
      path: "checks/v15/compare-report-" + w + ".jpg",
      quality: 90,
    });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    "checks/v15/offline.json",
    JSON.stringify({ passed: true, errors }),
  );
  console.log("Offline report verified");
} finally {
  await browser.close();
}
