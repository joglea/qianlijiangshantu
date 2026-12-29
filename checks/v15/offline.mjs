import fs from "node:fs";
import { pathToFileURL } from "node:url";
const root = process.env.QIANLI_CHECK_DIR || "checks/v15/";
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
  await page.goto(pathToFileURL(root + "验收报告.html").href, {
    timeout: 60000,
  });
  assert.equal(await page.locator("#pick option").count(), 128);
  if (root === "checks/v19/") {
    await page.locator("#inspect").click();
    assert.equal(await page.inputValue("#pick"), "M-0511");
    for (const img of await page.locator("figure img").all()) {
      await img.click();
      assert(await page.locator("dialog").isVisible());
      await page.locator("dialog button").click();
      assert(!(await page.locator("dialog").isVisible()));
    }
  }
  const tenPeaks = /^checks\/v1[789]\/$/.test(root);
  if (tenPeaks) {
    assert.equal(await page.locator("[data-peak]").count(), 10);
    await page.locator('[data-peak="M-0413"]').click();
    assert.equal(await page.inputValue("#pick"), "M-0413");
  }
  const decoded = await page.evaluate(async () => {
    const select = document.querySelector("#pick");
    const modes = document.querySelectorAll("[data-mode]");
    let count = 0;
    for (let i = 0; i < select.options.length; i++) {
      select.selectedIndex = i;
      select.dispatchEvent(new Event("change"));
      for (const button of modes) {
        if (button.hidden) continue;
        button.click();
        const images = Array.from(document.images);
        await Promise.all(images.map((img) => img.decode()));
        if (images.length !== 2 || images.some((img) => !img.naturalWidth))
          throw Error(select.value + " " + button.dataset.mode);
        count += images.length;
      }
    }
    return count;
  });
  assert.equal(
    decoded,
    root === "checks/v19/"
      ? 1934
      : tenPeaks
        ? 1420
        : 128 * 2 * (root === "checks/v16/" ? 5 : 4),
  );
  for (const w of [1280, 390, 320]) {
    await page.setViewportSize({ width: w, height: 840 });
    for (const id of ["M-0206", "M-0803", "M-0807"]) {
      await page.selectOption("#pick", id);
      for (const mode of await page
        .locator("[data-mode]:visible")
        .evaluateAll((items) => items.map((b) => b.dataset.mode))) {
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
      path: root + "compare-report-" + w + ".jpg",
      quality: 90,
    });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    root + "offline.json",
    JSON.stringify({ passed: true, decoded, errors }),
  );
  console.log("Offline report verified");
} finally {
  await browser.close();
}
