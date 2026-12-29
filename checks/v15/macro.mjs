import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import sharp from "sharp";
const root = process.env.QIANLI_CHECK_DIR || "checks/v15/",
  base = process.argv[2] || "http://127.0.0.1:4190/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { cases: [], errors: [] };
try {
  for (const [width, height] of [
    [1180, 810],
    [390, 844],
    [320, 640],
  ]) {
    const phone = width <= 400;
    const p = await b.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (e) => report.errors.push(e.message.slice(0, 150)));
    p.on("console", (e) => {
      if (e.type() === "error") report.errors.push(e.text().slice(0, 150));
    });
    await p.goto(base + "forms.html?angle=macro#M-0206");
    const ready = async (id) => {
      await p.waitForSelector('#solo[data-loaded="' + id + '"]');
      await p.waitForSelector('[data-view="macro"][aria-pressed="true"]');
    };
    const settle = async () => {
      await p.evaluate(async () => {
        for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame);
      });
      await p.waitForTimeout(260);
    };
    const image = async () => {
      await settle();
      const bytes = await p.locator("#solo").screenshot();
      // The zoom controls overlay the canvas and native focus/hover
      // highlights move between them. Compare the unobstructed centre.
      const { width: w, height: h } = await sharp(bytes).metadata();
      const left = Math.floor(w * 0.16),
        top = Math.floor(h * 0.16);
      return sharp(bytes)
        .extract({ left, top, width: w - 2 * left, height: h - 2 * top })
        .resize(256)
        .greyscale()
        .raw()
        .toBuffer();
    };
    await ready("M-0206");
    const click = async (k) => p.locator(k)[phone ? "tap" : "click"]();
    const direct = await image();
    await click('[data-view="brush"]');
    await p.evaluate(() => {
      for (let i = 0; i < 9; i++) document.getElementById("in").click();
    });
    const zoom = await image();
    await click("#out");
    await click("#in");
    const back = await image();
    await click('[data-view="macro"]');
    const repeat = await image();
    const diff = (x) =>
      x.reduce((s, v, i) => s + Math.abs(v - direct[i]), 0) / x.length;
    const deltas = [diff(zoom), diff(back), diff(repeat)];
    await p.evaluate(() => {
      location.hash = "M-0803";
    });
    await ready("M-0803");
    await settle();
    const layout = await p.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      macro: document
        .querySelector('[data-view="macro"]')
        .getBoundingClientRect().right,
      url: location.search,
    }));
    const record = { width, height, deltas, layout };
    console.log(record);
    report.cases.push(record);
    await p.screenshot({
      path: root + "preset-" + width + ".jpg",
      quality: 90,
      fullPage: true,
    });
    assert(layout.overflow <= 1 && layout.macro <= width + 1);
    assert(Math.max(...deltas) < 1);
    assert(layout.url.includes("angle=macro"));
    await p.close();
  }
  assert(!report.errors.length);
  report.passed = true;
} finally {
  fs.writeFileSync(root + "macro.json", JSON.stringify(report, null, 1));
  await b.close();
}
