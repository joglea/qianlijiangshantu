import { build } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const dir = process.env.QIANLI_CHECK_DIR || "checks/v37/",
  ref = dir + "switch-ground";
await build({
  build: { copyPublicDir: false, outDir: ref },
  logLevel: "warn",
  plugins: [
    {
      name: "compare-full-coverage",
      enforce: "pre",
      transform(source, id) {
        if (!id.endsWith("/cover-pass.js")) return;
        const guard = "if (panoramic)";
        assert(source.includes(guard));
        return source.replace(
          guard,
          "if(panoramic)window.bandPass=(window.bandPass||0)+1; if (panoramic && !window.nativeOrder)",
        );
      },
    },
  ],
});
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const output = [];
try {
  for (const id of ["0801", "0803", "0906"]) {
    const p = await b.newPage({
      viewport: { width: 860, height: 620 },
      reducedMotion: "reduce",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 240));
    });
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) => {
      const url = new URL(r.request().url());
      return r.fulfill({
        path: ref + (url.pathname === "/" ? "/index.html" : url.pathname),
      });
    });
    await p.goto("http://127.0.0.1:4190/?review&item=M-" + id);
    await p.waitForFunction(
      () =>
        window.review &&
        !review().missing &&
        !review().finePending &&
        review().frames > 5,
      null,
      { timeout: 60000 },
    );
    await p.keyboard.press("h");
    await p.keyboard.press("m");

    await p.mouse.move(430, 310);
    for (let step = 0; step < 5; step++) {
      if (step > 0) await p.mouse.wheel(0, -155);
      if (step === 2 || step === 4) {
        await p.mouse.down();
        await p.mouse.move(565, 310);
        await p.mouse.up();
        await p.mouse.move(430, 310);
      }
      await p.waitForTimeout(460);
      await p.waitForFunction(
        () =>
          review().orbitOrder.active &&
          !review().missing &&
          !review().rockPending &&
          !review().finePending,
      );
      const t = 1 + step;
      const { images, counts, transfers, hits } = await p.evaluate(
        async (t) => {
          const before = window.bandPass || 0;
          const c = document.getElementById("land");
          const render = async (u) => {
            sampleWater(u, 15);
            redrawSplats();
            const f = review().frames;
            while (review().frames < f + 3)
              await new Promise(requestAnimationFrame);
          };
          const images = [],
            counts = [];
          for (const flag of [true, false]) {
            window.nativeOrder = flag;
            await render(t + 0.13);
            await render(t);
            counts.push(review().orbitOrder.count);
            images.push(c.toDataURL());
          }
          return {
            images,
            counts,
            transfers: review().orbitOrder.transfers || 0,
            hits: (window.bandPass || 0) - before,
          };
        },
        t,
      );
      assert.deepEqual(counts[0], counts[1]);
      assert(counts[0] > 0);
      const [a, b] = await Promise.all(
        images.map((src) =>
          sharp(Buffer.from(src.split(",")[1], "base64"))
            .raw()
            .toBuffer(),
        ),
      );
      let total = 0,
        max = 0;
      assert.equal(a.length, b.length);
      for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i] - b[i]);
        total += d;
        max = Math.max(max, d);
      }
      const record = {
        id,
        t,
        hits,
        transfers,
        counts: counts[0],
        mae: total / a.length,
        max,
      };
      output.push(record);
      console.log(JSON.stringify(record));
      fs.writeFileSync(dir + "parity.json", JSON.stringify(output, null, 2));
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
  assert(
    output.length === 15 && output.some((r) => r.hits > 0 && r.transfers > 0),
  );
  assert(output.every((r) => r.mae < 0.05 && r.max < 16));
} finally {
  await b.close();
}
