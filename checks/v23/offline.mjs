import fs from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const root = "checks/v23/";
const url = pathToFileURL(root + "验收报告.html").href;
const b = await chromium.launch({ channel: "chromium" });
const errors = [],
  widths = [1200, 390, 320];
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (!r.url().startsWith("file:")) errors.push(r.url());
  });
  await p.goto(url);
  assert.equal(await p.locator("#mountain option").count(), 128);
  assert.equal(await p.locator("#rows tr").count(), 5);
  const views = await p.evaluate(async () => {
    const images = new Set();
    async function check() {
      for (const im of document.querySelectorAll("figure img")) {
        await im.decode();
        if (!im.naturalWidth) throw Error(im.src);
        images.add(im.src);
      }
    }
    for (let i = 0; i < 15; i++) {
      meter.value = i;
      show();
      await check();
    }
    choose(true);
    for (let id of ids) {
      menu.value = id;
      for (let i = 0; i < 5; i++) {
        meter.value = i;
        show();
        await check();
      }
    }
    choose(true, true);
    for (const id of ids) {
      menu.value = id;
      show();
      for (const angle of report.angles[id]) {
        slope.value = angle;
        show();
        await check();
      }
    }
    return images.size;
  });
  assert.equal(views, 1636);
  for (const width of widths) {
    await p.setViewportSize({ width, height: 920 });
    await p.locator("#orbit").click();
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      ),
    );
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({
      path: root + "preview-" + width + ".jpg",
      quality: 95,
    });
    for (const index of [0, 1, 2, 3]) {
      await p.locator("#leg").selectOption({ index });
      for (const control of ["firstRun", "secondRun"]) {
        await p.locator("#" + control).click();
        assert.equal(await p.locator("#curves svg").count(), 2);
        assert((await p.locator("#curves g path").count()) > 0);
        assert.equal(
          await p.locator("#" + control).getAttribute("aria-pressed"),
          "true",
        );
      }
    }
    await p.locator("#leg").selectOption({ index: 0 });
    await p.locator("#firstRun").click();
    await p.locator("#pressure").screenshot({
      path: root + "preview-flight-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#current").click();
    assert(await p.locator("dialog").isVisible());
    await p.keyboard.press("Escape");
    await p.locator("#whole").click();
    await p.locator("#mountain").selectOption("0103");
    assert.equal(await p.locator("#slope").inputValue(), "back");
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      ),
    );
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({
      path: root + "preview-whole-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#solo").click();
    await p.locator("#mountain").selectOption("0413");
    await p.locator("#minus").click();
    await p.locator("#next").click();
    assert.equal(await p.locator("#point").textContent(), "放大 11 次");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  assert.deepEqual(errors, []);
  const summary = { passed: true, views, widths };
  fs.writeFileSync(root + "offline.json", JSON.stringify(summary, null, 1));
  console.log(summary);
} finally {
  await b.close();
}
