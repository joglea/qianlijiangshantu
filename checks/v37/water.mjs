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
const [stage, ...ids] = process.argv.slice(2);
const dir = (process.env.QIANLI_CHECK_DIR || "checks/v37/") + stage + "/";
fs.mkdirSync(dir, { recursive: true });
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
const out = {};
try {
  for (const id of ids) {
    const page = await b.newPage({
      viewport: { width: 860, height: 620 },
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
    await page.goto("http://127.0.0.1:4190/?review&item=V-" + id);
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
    await page.keyboard.press("m");
    const r = await page.evaluate(async () => {
      const c = document.getElementById("land"),
        gl = c.getContext("webgl2"),
        ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      const raw = gl.drawElementsInstanced,
        perf = [],
        dt = [];
      gl.drawElementsInstanced = function (...a) {
        if (!ext) return raw.apply(this, a);
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        raw.apply(this, a);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        perf.push([a[4], q, review().frames]);
      };
      const next = async () => {
        const f = review().frames;
        do await new Promise(requestAnimationFrame);
        while (review().frames === f);
      };
      for (let i = -8; i < 24; i++) {
        const t = performance.now();
        await next();
        if (i >= 0) dt.push(+(performance.now() - t).toFixed(2));
      }
      gl.drawElementsInstanced = raw;
      const vals = perf
        .filter((r) => gl.getQueryParameter(r[1], gl.QUERY_RESULT_AVAILABLE))
        .map(([n, q, frame]) => [
          n,
          +(gl.getQueryParameter(q, gl.QUERY_RESULT) * 1e-6).toFixed(2),
          frame,
        ]);
      const data = review(),
        { orderStats, sortRecords, draw, orbitOrder, span, eye, display } =
          data;
      const shots = [];
      for (let t of [0, 2.15, 11.75]) {
        sampleWater(t, 15);
        await next();
        await next();
        shots.push(c.toDataURL());
      }
      return {
        w: c.width,
        h: c.height,
        orderStats,
        sortRecords,
        draw,
        orbitOrder,
        span,
        eye,
        display,
        dt,
        vals,
        shots,
      };
    });
    assert.deepEqual(errors, []);
    let { shots, ...s } = r;
    for (let i = 0; i < shots.length; i++)
      fs.writeFileSync(
        dir + id + "-" + i + ".png",
        Buffer.from(shots[i].split(",")[1], "base64"),
      );
    out[id] = s;
    fs.writeFileSync(dir + "profile.json", JSON.stringify(out));
    const stat = (a) =>
      [...a].sort((a, b) => a - b)[Math.floor(a.length * 0.5)];
    console.log(
      id,
      s.w,
      s.h,
      stat(s.dt),
      s.vals.slice(-2),
      s.sortRecords,
      s.orderStats,
    );
    await page.close();
  }
} finally {
  await b.close();
}
