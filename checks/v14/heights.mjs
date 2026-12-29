import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import sharp from "sharp";
const root = process.env.QIANLI_CHECK_DIR || "checks/v14/",
  base = "http://127.0.0.1:4190/?review&";
const b = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const report = { errors: [], views: {} };
try {
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [320, 568],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      hasTouch: width < 700,
      isMobile: width < 700,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") report.errors.push(e.text().slice(0, 320));
    });
    async function shot(name) {
      await p.waitForFunction(
        () =>
          window.review &&
          !window.review().missing &&
          !window.review().finePending,
        null,
        { timeout: 47000 },
      );
      await p.waitForTimeout(1150);
      const t = await p.evaluate(() => window.review());
      let far = t.assets.filter((k) => /^far/.test(k)),
        near = t.assets.filter((k) => /^near|^shore/.test(k)),
        all = new Set([...far, ...near].map((x) => x.slice(-2))).size;
      const row = {
        x: t.target[0],
        mode: t.mode,
        all,
        far: far.length,
        near: near.length,
        eye: t.eye,
        overview: t.overview,
        span: t.span,
        flat: t.flat,
      };
      const image = await p.screenshot({
        path: root + name + ".jpg",
        quality: 96,
      });
      if (t.overview) {
        const box = await p.locator("#strip").boundingBox();
        const g = await sharp(image)
          .extract({
            left: Math.ceil(box.x),
            top: Math.ceil(box.y),
            width: Math.floor(box.width) - 1,
            height: Math.floor(box.height) - 1,
          })
          .toBuffer();
        row.sigma = (await sharp(g).stats()).channels[1].stdev;
        assert(all === 36 && t.flat && row.sigma > 5);
      }
      report.views[name] = row;
      console.log(name, row);
      return row;
    }
    await p.goto(base + "view=overview");
    await shot("overview-" + width);
    const pad = await p.locator("#sweep").boundingBox();
    const select = async (r) => {
      const x = pad.x + r * pad.width,
        y = pad.y + 10;
      if (width < 700) await p.touchscreen.tap(x, y);
      else await p.mouse.click(x, y);
    };
    await select(0.96);
    let right = await shot("right-" + width);
    await select(0.04);
    let left = await shot("left-" + width);
    assert(right.x - left.x > 11000);
    await p.locator("#fly").click();
    const f = await shot("enter-" + width);
    assert(!f.flat && f.mode === "fly");
    await p.locator("#sky").click();
    await shot("return-" + width);
    if (width > 700) {
      await p.keyboard.press("y");
      await p.goto(base + "focus=peak&view=fly");
      await p.waitForSelector("#loading", { state: "hidden" });
      await p.keyboard.down("Shift");
      await p.keyboard.down("e");
      await p.waitForTimeout(1850);
      await p.keyboard.up("e");
      await p.keyboard.up("Shift");
      const high = await shot("high");
      assert(high.all === 36 && high.eye[1] > 650);
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await b.close();
  fs.writeFileSync(root + "heights.json", JSON.stringify(report, null, 1));
}
