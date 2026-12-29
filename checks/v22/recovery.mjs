import fs from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = "checks/v22/";
const b = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const errors = [],
  cases = [];
try {
  for (const width of [390, 1100]) {
    const shots = [];
    for (const deny of [false, true]) {
      const p = await b.newPage({
        viewport: { width, height: 780 },
        reducedMotion: "reduce",
      });
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript((deny) => {
        window.attempts = 0;
        const Worker = window.Worker;
        window.Worker = class extends Worker {
          constructor(url, opts) {
            if (String(url).includes("stone.worker-")) {
              window.attempts++;
              if (deny) throw new Error("Test: local worker blocked");
            }
            super(url, opts);
          }
        };
      }, deny);
      await p.goto("http://127.0.0.1:4190/forms.html?angle=macro#M-0803");
      await p.waitForFunction(
        () =>
          document.querySelector("#solo").dataset.loaded === "M-0803" &&
          window.attempts > 0,
      );
      const frame = async () => {
        await p.evaluate(async () => {
          for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
        });
        await p.waitForFunction(
          () => document.querySelector("#solo").dataset.rockPending === "0",
        );
        await p.waitForTimeout(380);
        const canvas = p.locator("#solo");
        const n = Number(await canvas.getAttribute("data-rock-count"));
        assert(deny ? n === 0 : n > 0 && n <= (width < 700 ? 28672 : 65536));
        const img = await canvas.screenshot();
        const pixels = await sharp(img)
          .resize(300, 200)
          .greyscale()
          .raw()
          .toBuffer();
        return { n, pixels };
      };
      const first = await frame();
      if (!deny) {
        await p.evaluate(() => {
          document.getElementById("out").click();
          document.getElementById("out").click();
        });
        await frame();
        await p.evaluate(() => {
          document.getElementById("in").click();
          document.getElementById("in").click();
        });
        const again = await frame();
        const diff =
          again.pixels.reduce(
            (sum, v, i) => sum + Math.abs(first.pixels[i] - v),
            0,
          ) / first.pixels.length;
        console.log(width, first.n, again.n, diff);
        assert.equal(first.n, again.n);
        assert(diff < 1);
      }
      shots.push(first);
      await p.close();
    }
    const mad =
      shots[0].pixels.reduce(
        (sum, v, i) => sum + Math.abs(v - shots[1].pixels[i]),
        0,
      ) / shots[0].pixels.length;
    assert(mad > 0.01);
    cases.push({ width, active: shots[0].n, fallback: shots[1].n, mad });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    root + "recovery.json",
    JSON.stringify({ passed: true, cases }),
  );
  console.log(cases);
} finally {
  await b.close();
}
