import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const results = [];
try {
  for (const width of [390, 1000]) {
    const p = await b.newPage({
      viewport: { width, height: 700 },
      hasTouch: width === 390,
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 300));
    });
    await p.goto(base + "?review&item=M-0906&angle=back");
    const wait = () =>
      p.waitForFunction(
        () =>
          window.review &&
          !review().missing &&
          !review().finePending &&
          !review().rockPending,
        null,
        { timeout: 60000 },
      );
    const stage = async (mode, local) => {
      console.log("stage", mode, local);
      await wait();
      await p.waitForFunction(
        ([mode, local]) =>
          review().mode === mode && review().orbitOrder.active === local,
        [mode, local],
      );
      const frame = await p.evaluate(async () => {
        const canvas = document.getElementById("land");
        const buf = document.createElement("canvas");
        buf.width = 128;
        buf.height = 96;
        const ctx = buf.getContext("2d");
        // A busy flight queue may skip RAF callbacks. Only sample submitted draws.
        const first = review().frames;
        const begin = performance.now();
        while (review().frames === first) {
          if (performance.now() - begin > 5000)
            throw Error("No submitted frame");
          await new Promise(requestAnimationFrame);
        }
        ctx.drawImage(canvas, 0, 0, 128, 96);
        const a = ctx.getImageData(0, 0, 128, 96).data;
        let edge = 0;
        for (let k = 5; k < a.length; k += 4) edge += Math.abs(a[k] - a[k - 4]);
        const s = review();
        return {
          size: [canvas.width, canvas.height],
          mode: s.mode,
          active: s.orbitOrder.active,
          count: s.rockCount,
          edge: edge / (128 * 96),
          yaw: s.yaw,
          span: s.span,
        };
      });
      assert(frame.edge > 0.25, JSON.stringify(frame));
      assert.equal(frame.active, local);
      return frame;
    };
    await wait();
    await p.keyboard.press("h");
    const mid = Math.floor(width * 0.5);
    await p.mouse.move(mid, 350);
    for (let j = 0; j < 18; j++) {
      const view = await p.evaluate(() => [
        review().span,
        review().rockCount,
        review().mode,
      ]);
      if (view[0] < 26 && view[1] > 0) break;
      await p.mouse.wheel(0, -155);
      await p.evaluate(() => new Promise(requestAnimationFrame));
    }
    await p.waitForFunction(() => review().span < 32 && review().rockCount > 0);
    const orbit = await stage("orbit", true);
    assert(orbit.count > 0 && orbit.count <= (width === 390 ? 28672 : 65536));
    await p.keyboard.press("f");
    const fly = await stage("fly", width >= 700);
    await p.mouse.down();
    await p.mouse.move(mid + 53, 342, { steps: 3 });
    await p.mouse.up();
    const look = await stage("fly", true);
    assert(Math.abs(look.yaw - fly.yaw) > 0.01);
    await p.keyboard.down("d");
    try {
      await p.waitForFunction(
        (grid) => review().orbitOrder.active === grid,
        width >= 700,
      );
    } finally {
      await p.keyboard.up("d");
    }
    const travel = await stage("fly", width >= 700);
    await p.mouse.wheel(0, 48);
    const wheel = await stage("fly", true);
    await p.evaluate(() => document.getElementById("orbit").click());
    const back = await stage("orbit", true);
    for (const v of [fly, look, travel, wheel, back])
      assert.deepEqual(v.size, orbit.size);
    assert.deepEqual(errors, []);
    results.push({ width, orbit, fly, look, travel, wheel, back });
    console.log(width, orbit.size, orbit.count, look.count, back.count);
    await p.close();
  }
} finally {
  await b.close();
}
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v27/") + "transition.json",
  JSON.stringify({ passed: true, results }, null, 2),
);
