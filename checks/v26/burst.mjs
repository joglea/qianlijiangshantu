// Delay only rock jobs, never the camera. Compare every intermediate
// frame to the settled view at the same magnification in the static cabinet.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const root = "checks/v26/";
const out = { cases: [], errors: [], passed: false };
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  for (const [width, id] of [
    [390, "0906"],
    [840, "0201"],
    [840, "0801"],
  ]) {
    const p = await b.newPage({
      viewport: { width, height: 740 },
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => out.errors.push(String(e)));
    await p.addInitScript(() => {
      const Original = window.Worker;
      window.postponed = 0;
      window.Worker = class extends Original {
        constructor(url, options) {
          super(url, options);
          if (!String(url).includes("stone.worker-")) return;
          this.postMessage = (...args) => {
            if (!window.delayRock) return super.postMessage(...args);
            window.postponed++;
            setTimeout(() => super.postMessage(...args), 350);
          };
        }
      };
    });
    const angle = id === "0801" ? "brush&step=4" : "macro";
    await p.goto(
      "http://127.0.0.1:4190/forms.html?angle=" + angle + "#M-" + id,
    );
    await p.waitForFunction(
      () => {
        const d = document.querySelector("#solo").dataset;
        return (
          +d.rockCount > 0 && d.viewPending === "0" && d.rockPending === "0"
        );
      },
      null,
      { timeout: 60000 },
    );
    const result = await p.evaluate(async () => {
      const canvas = document.querySelector("#solo"),
        d = canvas.dataset;
      const frame = () => new Promise(requestAnimationFrame);
      const sampler = document.createElement("canvas");
      const w = (sampler.width = 216),
        h = (sampler.height = 132);
      const ctx = sampler.getContext("2d", { willReadFrequently: true });
      function sample() {
        // Copy the central 60% after the viewer's own RAF and before compositing.
        ctx.drawImage(
          canvas,
          canvas.width * 0.2,
          canvas.height * 0.2,
          canvas.width * 0.6,
          canvas.height * 0.6,
          0,
          0,
          w,
          h,
        );
        const bytes = ctx.getImageData(0, 0, w, h).data;
        let edge = 0;
        for (let y = 2; y < h; y++)
          for (let x = 2; x < w; x++) {
            const i = 4 * (w * y + x) + 1;
            edge +=
              Math.abs(bytes[i] - bytes[i - 8]) +
              Math.abs(bytes[i] - bytes[i - 8 * w]);
          }
        return {
          edge: edge / (2 * (w - 2) * (h - 2)),
          count: +d.rockCount,
          pending: d.rockPending === "1",
        };
      }
      const settle = async () => {
        await frame();
        await frame();
        const start = performance.now();
        while (d.rockPending !== "0") {
          if (performance.now() - start > 20000)
            throw Error("Rock worker did not settle");
          await frame();
        }
        await frame();
        await frame();
        return sample();
      };
      function turn(n) {
        const r = canvas.getBoundingClientRect();
        canvas.dispatchEvent(
          new WheelEvent("wheel", {
            deltaY: -120 * n,
            clientX: Math.round(r.x + r.width / 2),
            clientY: Math.round(r.y + r.height / 2),
            bubbles: true,
            cancelable: true,
          }),
        );
      }
      const reference = [await settle()];
      for (let i = 1; i <= 5; i++) {
        turn(1);
        reference.push(await settle());
      }
      for (let i = 0; i < 5; i++) turn(-1);
      await settle();
      window.delayRock = true;
      const rows = [];
      let level = 0;
      for (const sign of [
        1, 1, 1, -1, -1, 1, 1, 1, 1, -1, -1, -1, 1, -1, -1, -1,
      ]) {
        level += sign;
        turn(sign);
        await frame();
        const s = sample();
        rows.push({ ...s, level, ratio: s.edge / reference[level].edge });
      }
      const last = await settle();
      return { reference, rows, last, jobs: window.postponed };
    });
    const low = Math.min(...result.rows.map((r) => r.ratio));
    console.log(
      width,
      id,
      result.jobs,
      low,
      result.last.edge / result.reference[0].edge,
    );
    out.cases.push({ width, id, ...result, low });
    assert(result.jobs > 0 && result.rows.some((t) => t.pending));
    assert(
      result.rows.every(
        (t) => t.count > 0 && t.edge > 0 && Number.isFinite(t.ratio),
      ),
    );
    assert(low > 0.85);
    assert(Math.abs(result.last.edge / result.reference[0].edge - 1) < 0.05);
    await p.close();
  }
  assert.deepEqual(out.errors, []);
  out.passed = true;
} finally {
  fs.writeFileSync(root + "burst.json", JSON.stringify(out, null, 1));
  await b.close();
}
