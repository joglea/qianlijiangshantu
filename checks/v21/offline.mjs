import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const root = "checks/v21/";
const browser = await chromium.launch({ channel: "chromium" });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1210, height: 1000 },
  });
  page.on("request", (r) => {
    if (r.url().startsWith("http")) errors.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(root + "验收报告.html").href);
  const options = page.locator("nav button");
  assert.equal(await options.count(), 11);
  assert.equal(await page.locator("tbody tr").count(), 6);
  const loaded = new Set();
  for (const width of [1210, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    const ids = new Set();
    for (let i = 0; i < 11; i++) {
      await options.nth(i).click();
      const link = await page.locator("#live").getAttribute("href");
      assert.match(link, /item=V-\d{4}$/);
      ids.add(link);
      for (const mode of ["still", "previous", "active"]) {
        await page.locator('[data-mode="' + mode + '"]').click();
        const [ok, dimensions] = await page.evaluate(async () => {
          const imgs = [
            document.getElementById("crop"),
            document.getElementById("image"),
          ];
          await Promise.all(imgs.map((im) => im.decode()));
          return [
            document.documentElement.scrollWidth <= innerWidth + 1,
            imgs.map((im) => im.naturalWidth),
          ];
        });
        assert(ok, link + " overflow " + width);
        assert(dimensions[0] >= 200 && dimensions[1] === 860);
        loaded.add(link + mode);
        loaded.add(link + "crop");
      }
      if (link.includes("V-0501")) {
        await page.screenshot({
          path: root + "compare-" + width + ".jpg",
          quality: 93,
        });
        await page.locator("#image").click();
        assert(await page.locator("dialog").isVisible());
        await page.locator("dialog button").click();
      }
    }
    assert.equal(ids.size, 11);
    await page.locator("#next").click();
    assert.equal(await page.locator("#title").textContent(), "崖下细瀑");
    await page.locator("#prev").click();
    assert.equal(await page.locator("#title").textContent(), "溪口跌水");
  }
  assert.equal(loaded.size, 44);
  for (let i = 0; i < 8; i++) {
    await page.locator("#orbit").selectOption({ index: i });
    await page.evaluate(async () => {
      await Promise.all(
        ["old", "now"].map((id) => document.getElementById(id).decode()),
      );
    });
    loaded.add("old" + i);
    loaded.add("new" + i);
  }
  assert.equal(loaded.size, 60);
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    root + "offline.json",
    JSON.stringify({
      passed: true,
      views: loaded.size,
      widths: [1210, 390, 320],
      errors,
    }),
  );
  console.log("Offline gallery OK");
} finally {
  await browser.close();
}
