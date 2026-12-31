import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const [label = "candidate", ...ids] = process.argv.slice(2);
const out = (process.env.QIANLI_CHECK_DIR || "checks/v37/") + label;
fs.mkdirSync(out, { recursive: true });
assert(ids.length <= 1);
const all = {};
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  for (const id of ids.length ? ids : ["0906"]) {
    const steps = { "0801": 4, "0803": 10, "0906": 8 }[id] ?? 8;
    const errors = [];
    const page = await b.newPage({
      viewport: { width: 1200, height: 780 },
      reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") {
        console.error(e.text().slice(0, 300));
        errors.push(e.text().slice(0, 300));
      }
    });
    const ref = process.env.QIANLI_REFERENCE_BUNDLE;
    if (ref)
      await page.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review&item=/, (r) => {
        const file = new URL(r.request().url()).pathname;
        r.fulfill({ path: ref + (file === "/" ? "/index.html" : file) });
      });
    await page.goto(base + "?review&item=M-" + id + "&angle=back");
    let wait = () =>
      page.waitForFunction(
        () =>
          window.review &&
          !review().missing &&
          !review().finePending &&
          !review().rockPending,
        null,
        { timeout: 45000 },
      );
    await wait();
    console.log("ready", id, Date.now());
    await page.keyboard.press("h");
    await page.mouse.move(600, 390);
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, -155);
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await wait();
    await page.waitForTimeout(480);
    await page.mouse.down();

    for (let i = 0; i <= 20; i++) {
      if (i > 0) await page.mouse.move(600 + 22 * i, 390);
      await page.waitForTimeout(85);
      await wait();
      const img = await page.evaluate(async () => {
        const f = review().frames;
        while (review().frames < f + 3)
          await new Promise(requestAnimationFrame);
        const r = review();
        return [
          document.getElementById("land").toDataURL(),
          {
            eye: r.eye,
            span: r.span,
            radius: r.radius,
            tilt: r.tilt,
            yaw: r.yaw,
            rocks: r.rockSources,
          },
        ];
      });
      fs.writeFileSync(
        out + "/" + id + "-" + i + ".png",
        Buffer.from(img[0].split(",")[1], "base64"),
      );
      all[i] = img[1];
    }
    fs.writeFileSync(out + "/poses.json", JSON.stringify(all));
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await b.close();
}
