import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build } from "vite";
const shoulder = process.argv.includes("--ridge");
const ref = shoulder ? "checks/v39/overlap" : "checks/v39/tuning";
await build({
  build: { copyPublicDir: false, outDir: ref },
  logLevel: "warn",
  plugins: [
    {
      name: "sample-opacity-cost",
      enforce: "pre",
      transform(source, id) {
        // A frozen camera would otherwise reuse the last rendered layer,
        // so timer queries would not measure the selected probe profile.
        if (shoulder && id.endsWith("/renderer.js")) {
          assert(source.includes("      unchanged("));
          return source.replace(
            "      unchanged(",
            "      false && unchanged(",
          );
        }
        if (!id.endsWith("/opacity-bands.js")) return;
        const anchor = "thresholds.value.fromArray(cuts ?? defaultCuts);";
        assert(source.includes(anchor));
        return source.replace(
          anchor,
          "globalThis.bands = v => globalThis.sampleCuts = v; thresholds.value.fromArray(globalThis.sampleCuts ?? cuts ?? defaultCuts);",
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
const ids = shoulder ? ["2", "4", "8"] : process.argv.slice(2);
assert(ids.length, "Pass waterfall numbers, e.g. 0802 0404");
const dir = process.env.QIANLI_CHECK_DIR || "checks/v39/";
const out = {};
try {
  for (const id of ids) {
    const page = await b.newPage({
      viewport: shoulder
        ? { width: 1200, height: 780 }
        : { width: 860, height: 620 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 380));
    });
    if (ref)
      await page.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) => {
        const path = new URL(r.request().url()).pathname;
        return r.fulfill({ path: ref + (path === "/" ? "/index.html" : path) });
      });
    await page.goto(
      "http://127.0.0.1:4190/?review&item=" +
        (shoulder ? "M-0801&angle=back" : "V-" + id),
    );
    await page.waitForFunction(
      () =>
        window.review &&
        !review().missing &&
        !review().finePending &&
        review().frames > 5,
      null,
      { timeout: 60000 },
    );
    await page.keyboard.press("h");
    await page.waitForTimeout(480);
    if (shoulder) {
      await page.mouse.move(600, 390);
      for (let i = 0; i < 4; i++) {
        await page.mouse.wheel(0, -155);
        await page.evaluate(() => new Promise(requestAnimationFrame));
      }
      const wait = () =>
        page.waitForFunction(
          () =>
            !review().missing && !review().finePending && !review().rockPending,
        );
      await wait();
      await page.mouse.down();
      await page.mouse.move(600 + Number(id) * 22, 390, { steps: Number(id) });
      await wait();
      await page.waitForTimeout(450);
    } else await page.keyboard.press("m");
    const r = await page.evaluate(async () => {
      const gl = document.getElementById("land").getContext("webgl2");
      const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!ext) throw Error("GPU timer query is unavailable");
      const orig = gl.drawElementsInstanced,
        rows = [],
        samples = [];
      let which = 0;
      gl.drawElementsInstanced = function (...args) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        orig.apply(this, args);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        samples.push({ q, which, frames: review().frames, total: args[4] });
      };
      const next = async () => {
        const f = review().frames,
          start = performance.now();
        do {
          await new Promise(requestAnimationFrame);
          if (performance.now() - start > 5000) throw Error("No draw");
        } while (f === review().frames);
      };
      const controls = [
        [0.55, 0.74, 0.87, 0.95],
        [0.64, 0.81, 0.915, 0.975],
        [0.7, 0.84, 0.94, 0.984],
        [0.735, 0.865, 0.962, 0.993],
        [0.48, 0.68, 0.85, 0.965],
        [0.33, 0.52, 0.71, 0.88],
        [0.56, 0.79, 0.89, 0.98],
        [0.68, 0.82, 0.883, 0.945],
        [0.76, 0.855, 0.924, 0.958],
        [0.79, 0.904, 0.951, 0.981],
        [0.74, 0.82, 0.86, 0.908],
        [0.8, 0.9, 0.95, 0.97],
        [0.86, 0.923, 0.97, 0.992],
        [0.61, 0.78, 0.865, 0.91],
        [0.55, 0.74, 0.87, 0.95],
      ];
      for (let i = 0; i < controls.length; i++) {
        bands(controls[i]);
        which = i;
        for (let k = 0; k < 10; k++) await next();
      }
      gl.drawElementsInstanced = orig;
      await next();
      await next();
      for (let i = 0; i < controls.length; i++) {
        const s = samples.filter((v) => v.which === i).slice(4);
        let a = [[], []];
        for (let j = 0; j < s.length; j++) {
          const { q } = s[j];
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
            a[j % 2].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        }
        if (
          a.some((t) => t.length < 5) ||
          gl.getParameter(ext.GPU_DISJOINT_EXT)
        )
          throw Error("Invalid GPU sample");
        const means = a.map(
          (r) => r.sort((a, b) => a - b)[Math.floor(r.length / 2)],
        );
        rows.push([
          +(means[0] + means[1]).toFixed(2),
          controls[i],
          ...means.map((x) => +x.toFixed(2)),
        ]);
      }
      for (const v of samples) gl.deleteQuery(v.q);
      return rows.sort((a, b) => a[0] - b[0]);
    });
    assert.deepEqual(errors, []);
    out[id] = r;
    fs.writeFileSync(
      dir + (shoulder ? "orbit-costs.json" : "cut-costs.json"),
      JSON.stringify(out),
    );
    console.log(id, JSON.stringify(r));
    await page.close();
  }
} finally {
  await b.close();
}
