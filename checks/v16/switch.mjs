import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const results = { cases: [], errors: [] },
  root = process.env.QIANLI_CHECK_DIR || "checks/v16/";
const v17 = root === "checks/v17/";
const peak = v17 ? "M-0807" : "M-0803";
try {
  for (const [width, height] of [
    [1210, 860],
    [390, 844],
    [320, 720],
  ]) {
    const phone = width <= 400;
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => results.errors.push(e.message.slice(0, 160)));
    p.on("console", (e) => {
      if (e.type() === "error") results.errors.push(e.text().slice(0, 250));
    });
    const network = [];
    p.on("request", (r) => {
      if (/\.gs[pz]/.test(r.url())) network.push(r.url());
    });
    const click = (sel) => p.locator(sel)[phone ? "tap" : "click"]();
    const shot = async () => {
      await p.evaluate(async () => {
        for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
      });
      await p.waitForTimeout(185);
      const bytes = await p.locator("#solo").screenshot();
      const img = sharp(bytes);
      const { width: w, height: h } = await img.metadata();
      return img
        .extract({
          left: Math.floor(w * 0.11),
          top: Math.floor(h * 0.14),
          width: Math.floor(w * 0.78),
          height: Math.floor(h * 0.72),
        })
        .resize(232)
        .removeAlpha()
        .raw()
        .toBuffer();
    };
    await p.goto("http://127.0.0.1:4190/forms.html?angle=back#" + peak);
    await p.waitForSelector('#solo[data-loaded="' + peak + '"]');
    const d = (a, b) =>
      a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
    await shot();
    await p.screenshot({
      path: root + "switch-" + width + ".jpg",
      quality: 94,
      fullPage: true,
    });
    for (const angle of ["back", "macro", "front"]) {
      await click('[data-view="' + angle + '"]');
      const a = await shot();
      const n = network.length;
      await click('[data-tone="old"]');
      const b = await shot();
      let previous = b;
      if (v17) {
        await click('[data-tone="previous"]');
        previous = await shot();
      }
      await click('[data-tone="new"]');
      const c = await shot();
      const change = d(a, b),
        reset = d(a, c);
      const record = {
        width,
        angle,
        change,
        lastChange: d(a, previous),
        reset,
        loads: network.length - n,
      };
      assert(
        angle === "front" ? record.lastChange < 0.1 : record.lastChange > 0.4,
      );
      results.cases.push(record);
      console.log(record);
      assert(change > 0.4 || angle === "front");
      assert(angle !== "front" || change < 0.1);
      assert(reset < 0.15 && network.length === n);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    assert.equal(network.filter((x) => x.endsWith("strata16.gsz")).length, 1);
    await p.close();
  }
  assert(!results.errors.length);
  results.passed = true;
} finally {
  fs.writeFileSync(root + "switch.json", JSON.stringify(results, null, 1));
  await browser.close();
}
