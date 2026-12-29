// Real browser input path. Exercise actual pointer capture and wheel dispatch.
import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const dir = process.env.QIANLI_CHECK_DIR || "checks/v13/";
const report = { tests: [], errors: [], passed: false };
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  for (const touch of [true, false]) {
    const viewport = touch
      ? { width: 390, height: 844 }
      : { width: 1170, height: 800 };
    const page = await browser.newPage({
      viewport,
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => report.errors.push(e.message));
    page.on("response", (e) => {
      if (!e.ok() && e.status() !== 304) report.errors.push(e.url());
    });
    const client = await page.context().newCDPSession(page);
    const fingers = (type, r) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: r
          ? [-1, 1].map((offset, i) => ({
              x: 195 + offset * r,
              y: 397,
              id: i + 2,
            }))
          : [],
      });
    const ready = async () => {
      await page.waitForFunction(
        () =>
          window.review &&
          !window.review().missing &&
          !window.review().finePending,
        null,
        { timeout: 45000 },
      );
      await page.evaluate(async () => {
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      });
    };
    for (const id of ["M-0803", "T-0302-34", "B-0503", "H-0704-04"]) {
      const model = items.find((o) => o.id === id).model;
      const key = model.key;
      await page.goto(base + "?review&item=" + id + "&angle=back");
      await page.waitForSelector("#loading", {
        state: "hidden",
        timeout: 45000,
      });
      await ready();
      await page.keyboard.press("h");
      const steps = [];
      const rec = { id, key, touch, steps };
      report.tests.push(rec);
      const capture = async () => {
        const step = await page.evaluate(async (k) => {
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const s = window.review();
          return {
            target: s.target,
            span: s.span,
            radius: s.radius,
            request: s.requestedRadius,
            full: s.rendered.includes(k),
            details: s.sets,
            failed: s.failed,
            mode: s.mode,
            eye: s.eye,
          };
        }, key);
        steps.push(step);
        assert.equal(step.mode, "orbit");
        assert(step.full, id + " missing " + key);
      };
      await capture();
      const sequence = [
        36, 47, 60, 78, 101, 134, 164, 134, 101, 78, 60, 47, 36,
      ];
      if (touch) await fingers("touchStart", sequence[0]);
      else await page.mouse.move(590, 390);
      for (let i = 1; i < sequence.length; i++) {
        if (touch) await fingers("touchMove", sequence[i]);
        else await page.mouse.wheel(0, i <= 6 ? -164 : 164);
        await capture();
        if (i === 6) {
          await ready();
          const test = await page.evaluate(() => window.review());
          assert.deepEqual(test.failed, []);
          if (!id.startsWith("M"))
            assert(test.sets.includes(id) && test.detail > 0, id + " worker");
          await page.screenshot({
            path:
              dir + "after/" + (touch ? "pinch" : "wheel") + "-" + id + ".jpg",
            quality: 95,
          });
        }
      }
      if (touch) await fingers("touchEnd", 0);
      await ready();
      await capture();
      rec.pivotDrift = Math.max(
        ...steps.map((s) =>
          Math.hypot(...s.target.map((v, i) => v - steps[0].target[i])),
        ),
      );
      rec.ratio = steps[0].span / steps[6].span;
      rec.returnError = Math.abs(steps.at(-1).span / steps[0].span - 1);
      console.log(touch, id, rec.pivotDrift, rec.ratio, rec.returnError);
      assert(
        rec.ratio > 3 && rec.returnError < 0.004 && rec.pivotDrift < 0.01,
        id + " framing",
      );
      assert(steps.every((s) => s.radius >= s.request - 1e-4));
    }
    await page.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(dir + "gestures.json", JSON.stringify(report, null, 1));
  await browser.close();
}
