import assert from "node:assert/strict";
import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chromium" });
try {
  const p = await b.newPage(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  await p.goto(new URL("验收报告.html", import.meta.url).href);
  const figures = await p.evaluate(async () => {
    const pics = [...document.querySelectorAll("main img")];
    await Promise.all(pics.map((i) => i.decode()));
    return pics.length;
  });
  console.log("static photographs", figures);
  for (const width of [1280, 390, 320]) {
    await p.setViewportSize({ width, height: 800 });
    await p.locator("#pick").selectOption("M-0801");
    await p.getByRole("button", { name: "放大皴纹" }).click();
    await p.locator("#duo img").first().click();
    await p.locator("dialog[open] img").evaluate((i) => i.decode());
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "下一座" }).click();
    const d = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      document.querySelectorAll("#pick option").length,
    ]);
    console.log(d);
    assert.deepEqual(d, [width, 128]);
  }
  const total = await p.evaluate(async () => {
    let n = 0;
    for (const p of peaks)
      for (const values of Object.values(p.ims))
        for (const src of values) {
          let i = new Image();
          i.src = src;
          await i.decode();
          n++;
        }
    return n;
  });
  console.log("mountain images", total, errors);
  assert(total >= 640);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
