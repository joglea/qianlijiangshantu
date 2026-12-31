import { build } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const dir = process.env.QIANLI_CHECK_DIR || "checks/v37/",
  ref = dir + "switch";
await build({
  build: { copyPublicDir: false, outDir: ref },
  logLevel: "warn",
  plugins: [
    {
      name: "toggle-ranked-subsequence",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith("/cover-pass.js")) {
          const guard = "if (bands && camera.userData.fixedWater)";
          assert(source.includes(guard));
          return source.replace(
            guard,
            "if(!window.noBands && bands && camera.userData.fixedWater)",
          );
        }
        if (!id.endsWith("/subject-order.js")) return;
        assert(source.includes("if (cache.count)"));
        return source.replace(
          "if (cache.count)",
          "window.rankCounts=[this.activeSplats,cache.count];if (cache.count && !window.nativeOrder)",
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
  const ids = process.argv.slice(2);
  for (const id of ids.length ? ids : ["0802", "0404", "0301"]) {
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
    await p.goto("http://127.0.0.1:4190/?review&item=V-" + id);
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
    await p.waitForFunction(() => window.rankCounts?.[1] > 0, null, {
      timeout: 40000,
    });
    for (const t of [0, 2.15, 11.75]) {
      const { images, counts } = await p.evaluate(async (t) => {
        const c = document.getElementById("land");
        const render = async (u) => {
          sampleWater(u, 15);
          const f = review().frames;
          while (review().frames < f + 3)
            await new Promise(requestAnimationFrame);
        };
        const images = [],
          counts = [];
        for (const pass of [0, 1, 2]) {
          window.nativeOrder = pass === 0;
          window.noBands = pass < 2;
          await render(t + 0.13);
          await render(t);
          counts.push(window.rankCounts);
          images.push(c.toDataURL());
        }
        return { images, counts };
      }, t);
      assert.deepEqual(counts[0], counts[1]);
      assert(counts[0][0] > counts[0][1] && counts[0][1] > 0);
      assert.deepEqual(counts[1], counts[2]);
      const [a, b, c] = await Promise.all(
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
      let sum = 0,
        peak = 0;
      assert.equal(b.length, c.length);
      for (let i = 0; i < b.length; i++) {
        const d = Math.abs(c[i] - b[i]);
        sum += d;
        peak = Math.max(peak, d);
      }
      const record = {
        id,
        t,
        counts: counts[0],
        mae: total / a.length,
        max,
        masked: sum / b.length,
        peak,
      };
      output.push(record);
      console.log(JSON.stringify(record));
      fs.writeFileSync(
        dir + "visibility.json",
        JSON.stringify(output, null, 2),
      );
      assert(record.mae < 0.001 && max <= 1);
      assert(record.masked < 0.05 && peak < 16);
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
