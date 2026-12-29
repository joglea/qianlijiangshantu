import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chromium" });
try {
  const p = await b.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  await p.goto(new URL("验收报告.html", import.meta.url).href);
  for (const width of [1280, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    const [n, w, valid] = await p.evaluate(async () => {
      const pics = [...document.querySelectorAll("main img")];
      await Promise.all(pics.map((i) => i.decode()));
      return [
        pics.length,
        document.documentElement.scrollWidth,
        !document.body.innerText.match(/undefined|NaN/),
      ];
    });
    console.log(width, n, w, valid);
    assert(n >= 30 && w === width && valid);
    await p.locator("main button").first().click();
    await p.locator("dialog[open] img").evaluate((e) => e.decode());
    await p.keyboard.press("Escape");
    assert.equal(await p.locator("dialog[open]").count(), 0);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
