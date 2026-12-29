import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chromium",
  args: ["--disable-gpu"],
});
try {
  for (const mobile of [false, true]) {
    const p = await b.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1380, height: 860 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(pathToFileURL("山林近飞-同机位对照.html").href);
    assert.equal(await p.locator("nav button").count(), 7);
    for (let btn of await p.locator("nav button").all()) {
      await btn.click();
      await p.evaluate(() =>
        Promise.all(Array.from(document.images, (im) => im.decode())),
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      assert.equal(await p.locator("nav button[aria-pressed=true]").count(), 1);
      for (let v of [100, 0, 50]) {
        await p.locator('[data-v="' + v + '"]').click();
        assert.equal(await p.locator("input").inputValue(), String(v));
      }
    }
    await p.locator("input").focus();
    await p.keyboard.press("ArrowLeft");
    assert.equal(await p.locator("input").inputValue(), "49");
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({
      path: "checks/v7/proof-" + (mobile ? "mobile" : "wide") + ".jpg",
      quality: 95,
      fullPage: true,
    });
    await p.goto(pathToFileURL("六类物件-近景对照.html").href);
    assert.equal(await p.locator("article").count(), 7);
    assert((await p.locator("body").textContent()).includes("2,840"));
    assert.deepEqual(errors, []);
    console.log("Offline proof passed", mobile ? "phone" : "wide");
    await p.close();
  }
} finally {
  await b.close();
}
