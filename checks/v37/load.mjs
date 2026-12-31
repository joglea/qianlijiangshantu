import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const [label = "candidate", ...ids] = process.argv.slice(2);
const out = (process.env.QIANLI_CHECK_DIR || "checks/v37/") + label;
fs.mkdirSync(out, { recursive: true });
const stress = process.env.LOAD === "1";
const all = {};
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const second = stress
  ? await chromium.launch({
      channel: "chromium",
      args: [
        "--enable-gpu",
        "--ignore-gpu-blocklist",
        "--disable-renderer-backgrounding",
      ],
    })
  : null;
try {
  for (const id of ids.length ? ids : ["0906", "0803", "0801"]) {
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
    await page.addInitScript(() => {
      const raf = requestAnimationFrame;
      window.clock33 = { long: 0, sum: 0, n: 0 };
      window.requestAnimationFrame = function (cb) {
        return raf((t) => {
          const a = performance.now();
          try {
            cb(t);
          } finally {
            const delta = performance.now() - a,
              q = window.clock33;
            if (delta > 0.4) {
              q.long = Math.max(q.long, delta);
              q.sum += delta;
              q.n++;
            }
          }
        });
      };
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

    const other =
      second &&
      (await second.newPage({
        viewport: { width: 860, height: 620 },
        reducedMotion: "reduce",
      }));
    const waterBuild = process.env.WATER_BUILD || ref;
    if (other && waterBuild)
      await other.route(
        /\/assets\/[\w.-]+\.(js|css)$|\/\?review&item=/,
        (r) => {
          const file = new URL(r.request().url()).pathname;
          return r.fulfill({
            path: waterBuild + (file === "/" ? "/index.html" : file),
          });
        },
      );
    page.on("console", (m) => {
      if (m.text().startsWith("probe")) console.log(m.text());
    });
    let mark;
    const entered = new Promise((resolve) => (mark = resolve));
    const pressure = async () => {
      if (!other) {
        mark();
        return [];
      }
      const timeline = [];
      other.on("pageerror", (e) => errors.push(e.message));
      await other.goto(base + "?review&item=V-0802");
      console.log("background load", Date.now());
      timeline.push(["load", Date.now()]);
      await other.waitForFunction(
        () =>
          window.sampleWater &&
          window.review &&
          !review().missing &&
          !review().finePending,
        null,
        { timeout: 60000 },
      );
      await other.keyboard.press("h");
      await other.waitForTimeout(570);
      await other.keyboard.press("m");
      timeline.push([
        "ready",
        Date.now(),
        await other.evaluate(() => review().sortRecords),
      ]);
      await other.evaluate(() => {
        const start = performance.now();
        const log = (window.activity = {
          n: review().frames,
          when: [],
          start,
          order: [],
        });
        const tick = () => {
          const state = review(),
            n = state.frames;
          log.order.push([
            +(performance.now() - start).toFixed(1),
            n,
            state.orderStats.blocked,
            state.orderStats.depth,
            +state.orderStats.age.toFixed(1),
          ]);
          if (n !== log.n) {
            log.n = n;
            log.when.push(performance.now() - start);
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      console.log("background ready", Date.now());
      mark();
      for (let j = 0; j < 7; j++) {
        await other.evaluate(
          async (j) => {
            if (j !== null) sampleWater(2 + j / 30, 15);
            for (let k = 0; k < 4; k++)
              await new Promise(requestAnimationFrame);
          },
          process.env.LIVE_WATER === "1" ? null : j,
        );
        await other.screenshot({ timeout: 20000 });
        console.log("capture", j, Date.now());
        timeline.push([j, Date.now()]);
      }
      return timeline;
    };
    const work = pressure();
    await Promise.race([work, entered]);
    console.log("start", Date.now());
    let res = await page.evaluate(
      async ({ n, measure }) => {
        const c = document.getElementById("land"),
          w = c.width,
          h = c.height;
        const next = async () => {
          const f = review().frames;
          const started = performance.now();
          do {
            await new Promise(requestAnimationFrame);
            if (performance.now() - started > 5000)
              throw Error(
                "stall " +
                  JSON.stringify([review().orderStats, review().orbitOrder]),
              );
          } while (review().frames === f);
        };
        const gl = c.getContext("webgl2"),
          ext = measure && gl.getExtension("EXT_disjoint_timer_query_webgl2");
        const samples = [];
        let index = 0;
        if (ext)
          for (const name of [
            "drawElementsInstanced",
            "drawElements",
            "drawArrays",
          ]) {
            const orig = gl[name].bind(gl);
            gl[name] = (...args) => {
              const query = gl.createQuery();
              gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
              orig(...args);
              gl.endQuery(ext.TIME_ELAPSED_EXT);
              samples.push([index, name, args[4] || args[1], query]);
            };
          }
        let x = 600,
          y = 390;

        const rows = [],
          warmup = [];
        for (let i = -10; i < n; i++) {
          index = i;
          c.dispatchEvent(
            new PointerEvent("pointermove", {
              pointerId: 1,
              buttons: 1,
              bubbles: true,
              clientX: (x += i % 20 < 10 ? 22 : -22),
              clientY: y,
            }),
          );
          const t = performance.now(),
            prev = review().orderStats;
          window.clock33 = { long: 0, sum: 0, n: 0 };
          await next();
          if (i < 0 || i % 10 === 0)
            console.log(
              "probe",
              i,
              Date.now(),
              Math.round(performance.now() - t),
            );
          const s = review(),
            now = performance.now(),
            o = s.orbitOrder,
            g = s.orderStats;
          (i >= 0 ? rows : warmup).push({
            at: Date.now(),
            dt: +(now - t).toFixed(2),
            blocked: g.blocked - prev.blocked,
            age: Math.round(g.age),
            cpu: +clock33.sum.toFixed(1),
            task: +clock33.long.toFixed(1),
            sort: o.ms,
            rock: o.chipMs ?? 0,
            count: o.count,
            visible: s.sortRecords,
            capacity: s.sortCapacity,
            active: o.active,
            patch: s.rockCount,
            returns: o.returns || 0,
            parts: o.parts,
            history: o.probeHits || 0,
            ranks: o.rankHits || 0,
            predicted: o.predicted || 0,
            span: s.span,
            eye: s.eye,
          });
        }
        return {
          w,
          h,
          rows,
          warmup,
          samples: samples
            .filter(
              (row) =>
                row[0] >= 0 &&
                gl.getQueryParameter(row[3], gl.QUERY_RESULT_AVAILABLE),
            )
            .map(([n, mode, m, q]) => [
              n,
              mode,
              m,
              gl.getQueryParameter(q, gl.QUERY_RESULT) * 1e-6,
            ]),
        };
      },
      { n: stress ? 60 : 40, measure: process.env.MEASURE_GPU === "1" },
    );
    console.log("rotated", Date.now());
    fs.writeFileSync(out + "/raw" + id + ".json", JSON.stringify(res));
    res.load = await work;
    res.continuousWater = stress && process.env.LIVE_WATER === "1";
    if (other) {
      const flight = await other.evaluate(() => window.activity);
      res.water = flight.when;
      res.waterOrder = flight.order;
      await other.close();
      res.concurrent = res.water.filter(
        (v) =>
          res.load[1][1] + v >= res.rows[0].at &&
          res.load[1][1] + v <= res.rows.at(-1).at,
      ).length;
      console.log("water draws during measured rotation", res.concurrent);
      assert(
        res.concurrent >= 12,
        "Waterfall did not actually play during pressure test",
      );
    }
    await page.close();
    assert.deepEqual(errors, []);
    assert.deepEqual([res.w, res.h], [1560, 1014]);
    assert(res.rows.every((t) => t.active && Number.isFinite(t.dt)));
    if (stress) {
      assert.equal(res.load.length, 9);
      assert(
        res.rows.some(
          (row) => row.at >= res.load[1][1] && row.at <= res.load.at(-1)[1],
        ),
        "No overlapping samples",
      );
    }
    const stats = (k) => {
      const a = res.rows.map((t) => t[k]).sort((a, b) => a - b);
      return [a[Math.floor(a.length * 0.5)], a[a.length * 0.95 - 1], a.at(-1)];
    };
    res.summary = Object.fromEntries(
      ["dt", "cpu", "sort", "rock", "blocked", "age", "count"].map((k) => [
        k,
        stats(k),
      ]),
    );
    all[id] = res;
    fs.writeFileSync(out + "/trace.json", JSON.stringify(all));
    console.log(
      id,
      JSON.stringify(res.summary),
      res.rows[0].visible,
      res.rows[0].capacity,
    );
  }
} finally {
  await b.close();
  await second?.close();
}
