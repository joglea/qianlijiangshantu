import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { build } from "esbuild";
const [v = "after", base = "http://127.0.0.1:4190/"] = process.argv.slice(2);
const root = process.env.QIANLI_CHECK_DIR || "checks/v14/";
const b = await build({
  entryPoints: ["atlas.js"],
  format: "esm",
  platform: "browser",
  bundle: true,
  write: false,
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const stress = process.argv.includes("--stress");
const delay = stress ? 350 : 200;
const water = process.argv.includes("--water");
const cascades = process.argv.includes("--falls");
const out = { errors: [], tests: [], delay, water, cascades };
fs.mkdirSync(root, { recursive: true });
try {
  const routes = cascades
    ? [
        [[5440, 52, 308, 146, 0, 17], 0, "d", 1],
        [[9610, 97, 230, 164, 0, 20], 0, "d", 1],
      ]
    : [
        [[5150, 157, -202, 87, 0, 17], 0, "d", 1],
        [[10150, 126, 184, 64, 180, 19], 180, "d", -1],
      ];
  if (process.argv.includes("--reverse-only")) {
    assert(!cascades);
    routes.splice(0,1);
  }
  for (const [target, yaw, key, sign] of routes) {
    const p = await browser.newPage({
      viewport: stress
        ? { width: 1200, height: 780 }
        : { width: 800, height: 520 },
      reducedMotion: "reduce",
    });
    const profile = process.argv.includes("--profile");
    if (profile)
      await p.addInitScript(() => {
        const t = WebGL2RenderingContext.prototype,
          pending = [];
        let phase = {};
        const stats = (window.flightStats = { gpu: [], frames: [], long: [] });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            stats.long.push([e.startTime, e.duration]);
        }).observe({ type: "longtask" });
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) =>
          raf((t) => {
            const start = performance.now();
            const result = cb(t);
            if (phase.instances) {
              stats.frames.push({
                ...phase,
                t: start,
                js: performance.now() - start,
              });
              phase = {};
            }
            return result;
          });
        let timer;
        for (const k of [
          "drawElementsInstanced",
          "drawArraysInstanced",
          "readPixels",
          "getBufferSubData",
          "texSubImage2D",
          "texSubImage3D",
          "texStorage3D",
          "drawArrays",
          "drawElements",
        ]) {
          const orig = t[k];
          t[k] = function (...args) {
            const major = k.endsWith("Instanced") && args.at(-1) > 10000;
            let q;
            if (major) {
              phase.instances = args.at(-1);
              if (timer === undefined)
                timer = this.getExtension("EXT_disjoint_timer_query_webgl2");
              if (timer) {
                while (
                  pending.length &&
                  this.getQueryParameter(
                    pending[0][0],
                    this.QUERY_RESULT_AVAILABLE,
                  )
                ) {
                  let [x, a] = pending.shift();
                  if (!this.getParameter(timer.GPU_DISJOINT_EXT))
                    stats.gpu.push([
                      a,
                      this.getQueryParameter(x, this.QUERY_RESULT) / 1e6,
                    ]);
                  this.deleteQuery(x);
                }
                if (pending.length < 20) {
                  q = this.createQuery();
                  this.beginQuery(timer.TIME_ELAPSED_EXT, q);
                }
              }
            }
            const a = performance.now(),
              result = orig.apply(this, args);
            phase[k] = (phase[k] || 0) + performance.now() - a;
            if (q) {
              this.endQuery(timer.TIME_ELAPSED_EXT);
              pending.push([q, a]);
            }
            return result;
          };
        }
      });
    let lag = false;
    // Replay an archived entry and its Vite modules against the same
    // unchanged, locally hosted atlas and relief files as the live build.
    const ref = process.env.QIANLI_REFERENCE_BUNDLE;
    if (ref) {
      await p.route(base + "?review&focus=peak", (r) =>
        r.fulfill({ path: ref + "/index.html" }),
      );
      await p.route(/\/assets\/[\w.\-]+\.(js|css)$/, (r) =>
        r.fulfill({ path: ref + new URL(r.request().url()).pathname }),
      );
    }
    p.on("pageerror", (e) => out.errors.push(e.message.slice(0, 200)));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) out.errors.push(r.url());
    });
    await p.route(/\/(atlas|relief)\//, async (r) => {
      if (lag) await new Promise((z) => setTimeout(z, delay));
      await r.continue().catch(() => {});
    });
    await p.goto(base + "?review&focus=peak");
    const ready = () =>
      p.waitForFunction(
        () =>
          window.review &&
          !window.review().missing &&
          !window.review().finePending,
        null,
        { timeout: 55000 },
      );
    await ready();
    await p.evaluate((t) => window.aim(t), target);
    await p.keyboard.press("f");
    if (water) await p.keyboard.press("m");
    await p.keyboard.press("h");
    // The navigation target can already be new while the canvas still
    // holds the previous valley waiting for the first bank to arrive.
    await p.waitForFunction(
      ([x, yaw]) => {
        const q = window.review();
        return (
          q.mode === "fly" &&
          Math.abs(q.eye[0] - x) < 1 &&
          Math.cos(q.yaw - (yaw * Math.PI) / 180) > 0.99999 &&
          !q.missing &&
          !q.finePending
        );
      },
      [target[0], yaw],
      { timeout: 55000 },
    );
    await ready();
    await p.waitForTimeout(1200);
    const initial = await p.evaluate(() => window.review());
    if (ref && !water) assert.equal(initial.fastTravel, undefined);
    if (water) assert(initial.motion.gain > 0);
    assert(Math.abs(initial.eye[0] - target[0]) < 1);
    lag = true;
    const rows = await p.evaluate(
      async ([sign, key]) => {
        const x0 = window.review().eye[0],
          rows = [],
          start = performance.now();
        const send = (type, key) =>
          window.dispatchEvent(
            new KeyboardEvent(type, { key, bubbles: true, shiftKey: true }),
          );
        if (window.flightStats) window.flightStats.start = start;
        send("keydown", "Shift");
        send("keydown", key);
        while (performance.now() - start < 25000) {
          await new Promise(requestAnimationFrame);
          const s = window.review();
          rows.push({
            eye: s.eye,
            frames: s.frames,
            grid: s.orbitOrder?.active,
            submitted: s.orbitOrder?.count,
            splats: s.count,
            sortCapacity: s.sortCapacity,
            sortRecords: s.sortRecords,
            order: s.orderStats,
            fastTravel: s.fastTravel,
            queue: s.queued,
            target: s.target,
            span: s.span,
            radius: s.radius,
            yaw: s.yaw,
            keys: s.assets,
            request: s.requested,
            display: s.display,
            missing: s.missing,
            prefetch: s.predicted,
            actual: s.rendered,
            t: performance.now() - start,
          });
          if (sign * (s.eye[0] - x0) > 1120) break;
        }
        if (window.flightStats) window.flightStats.end = performance.now();
        send("keyup", key);
        send("keyup", "Shift");
        return rows;
      },
      [sign, key],
    );
    lag = false;
    await ready();
    await p.waitForTimeout(480);
    const s = await p.evaluate(() => window.review());
    if (water)
      assert(s.motion.gain > 0 && s.motion.time !== initial.motion.time);
    const drawn = rows.filter(
      (q, i) => q.frames !== (i ? rows[i - 1].frames : initial.frames),
    );
    const drawTimes = drawn
      .map((q, i) => q.t - (drawn[i - 1]?.t || 0))
      .sort((a, b) => a - b);
    assert(
      drawn.length && Math.abs(rows.at(-1).eye[0] - initial.eye[0]) < 1160,
    );
    assert(Math.abs(s.eye[0] - initial.eye[0]) > 1100);
    if (s.fastTravel !== undefined) {
      assert.equal(initial.fastTravel, 0);
      assert(rows.some((r) => r.fastTravel === 1));
      assert.equal(s.fastTravel, 0);
      if (s.orderStats) {
        assert(!s.orderStats.relief);
        if (s.orderStats.width) {
          const { width, height } = initial.orderStats;
          assert(
            width > 0 &&
              height > 0 &&
              rows.every(
                (r) => r.order.width === width && r.order.height === height,
              ),
          );
        }
        assert(
          rows.every(
            (r) =>
              r.order.depth <= 2 && (!r.order.relief || r.fastTravel > 0.95),
          ),
        );
      }
    }
    const atlas = new Atlas();
    globalThis.innerWidth = 800;
    atlas.keys = new Set(initial.assets);
    let stalls = 0,
      gaps = 0,
      displayGaps = 0,
      loads = 0;
    const missing = new Set(),
      wanted = new Set();
    let old = 0;
    for (const row of rows) {
      const [x, y, z] = row.target;
      const pose = {
        target: { x, y, z },
        span: row.span,
        yaw: row.yaw,
        tilt: Math.asin((row.eye[1] - y) / row.radius),
        radius: row.radius,
        flight: true,
        mist: true,
        fineShore: true,
        showEstimates: true,
      };
      const req = row.request || [
        ...atlas.plan(pose, 800 / 520, true, false).keys(),
      ];
      const peaks = req.filter((k) => /^peak/.test(k));
      for (const k of peaks) wanted.add(k);
      row.absent = peaks.filter((k) => !row.actual.includes(k));
      if (row.absent.length) {
        gaps++;
        loads += row.t - old;
        row.absent.forEach((k) => missing.add(k));
      }
      if (row.display && peaks.some((k) => !row.display.includes(k)))
        displayGaps++;
      if (row.t - old > 160) stalls++;
      old = row.t;
      atlas.keys = new Set(row.keys);
    }
    const times = rows
      .map((row, i) => row.t - (rows[i - 1]?.t || 0))
      .sort((a, b) => a - b);
    const stats = {
      waterfallFrames: drawn.filter((q) =>
        q.display.some(
          (k) => k === (target[0] < 7000 ? "detail13" : "detail24"),
        ),
      ).length,
      reliefFrames: drawn.filter((r) => r.order?.relief).length,
      draws: drawn.length,
      drawP95: Math.round(drawTimes[Math.floor(drawTimes.length * 0.95)]),
      drawWorst: Math.round(drawTimes.at(-1)),
      drawStalls: drawTimes.filter((t) => t > 160).length,
      p95: Math.round(times[Math.floor(times.length * 0.95)]),
      worst: Math.round(times.at(-1)),
      peakSplats: Math.max(...rows.map((r) => r.splats)),
      packing: s.packing,
      start: target[0],
      frames: rows.length,
      travel: Math.abs(rows.at(-1).eye[0] - initial.eye[0]),
      ms: Math.round(old),
      gaps,
      displayGaps,
      lateMs: Math.round(loads),
      missing: [...missing],
      wanted: [...wanted],
      stalls,
      settled: s.missing === 0,
    };
    if (cascades) assert(stats.waterfallFrames > 0);
    console.log({ ...stats, wanted: stats.wanted.length });
    const trace = profile
      ? await p.evaluate(() => window.flightStats)
      : undefined;
    out.tests.push({ stats, rows, drawTimes, trace });
    await p.close();
  }
  assert(!out.errors.length);
  out.passed = true;
} finally {
  fs.writeFileSync(root + v + "-rapid.json", JSON.stringify(out));
  await browser.close();
}
