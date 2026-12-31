import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const [label = "candidate", ...ids] = process.argv.slice(2);
const out = (process.env.QIANLI_CHECK_DIR || "checks/v28/") + label;
fs.mkdirSync(out, { recursive: true });
const timing = process.env.TIMING === "1";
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
    await page.keyboard.press("h");
    await page.mouse.move(600, 390);
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, -155);
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await wait();
    await page.waitForTimeout(480);
    await page.mouse.down();

    let res = await page.evaluate(async (timing) => {
      const c = document.getElementById("land"),
        w = c.width,
        h = c.height,
        box = document.createElement("canvas");
      box.width = w;
      box.height = h;
      const ctx = box.getContext("2d", { willReadFrequently: true }),
        next = async () => {
          const f = review().frames;
          do await new Promise(requestAnimationFrame);
          while (review().frames === f);
        };
      let x = 600,
        y = 390;

      if (timing) {
        const dt = [],
          tc = [],
          reuse = [],
          gen = [],
          samples = [],
          start = review().frames;
        for (let i = -10; i < 40; i++) {
          const dx = (i % 20 < 10 ? 1 : -1) * 22;
          c.dispatchEvent(
            new PointerEvent("pointermove", {
              pointerId: 1,
              buttons: 1,
              bubbles: true,
              clientX: (x += dx),
              clientY: y,
            }),
          );
          const t = performance.now();
          await next();
          if (i >= 0) {
            let s = review();
            dt.push(performance.now() - t);
            tc.push(s.orbitOrder?.ms ?? 0);
            gen.push(s.orbitOrder?.chipMs ?? 0);
            reuse.push(s.orbitOrder?.reused ?? 0);
            samples.push(s.orbitOrder?.count ?? 0);
          }
        }
        const stats = (a) => {
          a.sort((x, y) => x - y);
          return [
            a[20],
            a[37],
            a[39],
            a.reduce((s, x) => s + x, 0) / a.length,
          ].map((x) => +x.toFixed(2));
        };
        return {
          w,
          h,
          frames: review().frames - start,
          interval: stats(dt),
          order: stats(tc),
          cells: stats(gen),
          reuse: stats(reuse),
          count: stats(samples),
          dt,
        };
      }
      const frame = () => {
        ctx.drawImage(c, 0, 0);
        return {
          pixels: ctx.getImageData(0, 0, w, h),
          s: review(),
          at: performance.now(),
        };
      };
      function compare(a, b) {
        const n = 96,
          tiles = [],
          ax = a.pixels.data,
          bx = b.pixels.data;
        const blur = (arr) => {
          let o = new Uint16Array(w * h);
          for (let j = 1; j < h - 1; j++)
            for (let i = 1; i < w - 1; i++) {
              let t = j * w + i,
                l = 4 * t + 1;
              o[t] =
                arr[l - w * 4] +
                arr[l - 4] +
                2 * arr[l] +
                arr[l + 4] +
                arr[l + w * 4];
            }
          return o;
        };
        const u = blur(ax),
          v = blur(bx);
        for (let iy = 8; iy + n < h; iy += n)
          for (let ix = 8; ix + n < w; ix += n) {
            let s = 0,
              t = 0,
              d = 0;
            for (let j = iy + 3; j < iy + n - 2; j++)
              for (let i = ix + 3; i < ix + n - 2; i++) {
                const k = j * w + i;
                s += Math.abs(u[k] - u[k - 3]) + Math.abs(u[k] - u[k - w * 3]);
                t += Math.abs(v[k] - v[k - 3]) + Math.abs(v[k] - v[k - w * 3]);
                d += Math.abs(u[k] - v[k]);
              }
            if (t > 6 * 2 * 91 * 91 * 5)
              tiles.push([s / t, ix, iy, d / (6 * 91 * 91), s, t]);
          }
        tiles.sort((a, b) => a[0] - b[0]);
        let S = 0,
          T = 0;
        for (let a of tiles) {
          S += a[4];
          T += a[5];
        }
        return {
          ratio: +(S / T).toFixed(4),
          avgDiff: +(
            tiles.reduce((m, v) => m + v[3], 0) / tiles.length
          ).toFixed(2),
          weak: tiles.filter((t) => t[0] < 0.85).length,
          n: tiles.length,
          target: tiles.find((t) => t[1] === 680 && t[2] === 872)?.[0],
          stable: +(T / 6).toFixed(0),
          worst: tiles[0]?.slice(0, 4).map((k) => +k.toFixed(3)),
        };
      }
      const results = [];
      let witness = [],
        low = 2;
      await next();
      for (let [dx, z, n] of [
        [10, 0, 4],
        [35, 0, 6],
        [-42, 0, 6],
        [0, 1, 5],
        [0, -1, 5],
        [18, 1, 4],
        [-18, -1, 4],
        [70, 0, 4],
      ]) {
        await next();
        let pre = review();
        for (let j = 0; j < n; j++) {
          if (dx)
            c.dispatchEvent(
              new PointerEvent("pointermove", {
                pointerId: 1,
                buttons: 1,
                bubbles: true,
                clientX: (x += dx),
                clientY: y,
              }),
            );
          if (z)
            c.dispatchEvent(
              new WheelEvent("wheel", {
                deltaY: z * 120,
                clientX: 600,
                clientY: 390,
                bubbles: true,
                cancelable: true,
              }),
            );
          await next();
        }
        let a = frame();
        let start = performance.now();
        for (
          let j = 0;
          j < 3 ||
          performance.now() - start < 260 ||
          review().missing ||
          review().rockPending ||
          review().finePending;
          j++
        ) {
          if (performance.now() - start > 10000) throw Error("settle");
          await next();
        }
        await next();
        let b = frame();
        const q = compare(a, b);
        const same =
          Math.hypot(...a.s.eye.map((p, i) => p - b.s.eye[i])) < 1e-6 &&
          Math.abs(a.s.span - b.s.span) < 1e-6 &&
          Math.abs(a.s.yaw - b.s.yaw) < 1e-6;
        if (same && q.worst) {
          low = q.worst[0];
          let xx = results.length === 1 ? 568 : 620,
            yy = results.length === 1 ? 774 : 387;
          const comp = document.createElement("canvas");
          comp.width = 320;
          comp.height = 240;
          witness.push({
            xx,
            yy,
            which: results.length,
            imgs: [a, b].map((f) => {
              comp
                .getContext("2d")
                .putImageData(f.pixels, -xx, -yy, xx, yy, 320, 240);
              return comp.toDataURL("image/jpeg", 0.96);
            }),
          });
        }
        results.push({
          dx,
          z,
          count: n,
          motion: a.s.motion.gain,
          displaySame:
            JSON.stringify([...a.s.display].sort()) ===
            JSON.stringify([...b.s.display].sort()),
          missing: a.s.missing,
          fast: a.s.fastTravel,
          sort: a.s.orbitOrder,
          deg: +(((a.s.yaw - pre.yaw) * 180) / Math.PI).toFixed(1),
          span: +a.s.span.toFixed(2),
          same,
          first: a.s.rockCount,
          pending: a.s.rockPending,
          late: b.s.display.filter(
            (k) => !a.s.display.includes(k) && k.startsWith("peak"),
          ),
          end: b.s.rockCount,
          ...q,
        });
      }
      return { w, h, results, witness };
    }, timing);

    const { witness, ...r } = res;
    await page.close();
    assert.deepEqual(errors, []);
    assert.deepEqual([r.w, r.h], [1560, 1014]);
    if (witness)
      for (const { which, imgs } of witness) {
        assert(r.results[which].same);
        for (let i = 0; i < imgs.length; i++)
          fs.writeFileSync(
            out + "/" + id + "-" + which + "-" + i + ".jpg",
            Buffer.from(imgs[i].split(",")[1], "base64"),
          );
      }
    all[id] = r;
    fs.writeFileSync(out + "/metrics.json", JSON.stringify(all, null, 2));
    console.log(
      id,
      JSON.stringify(
        timing
          ? { ...r, dt: undefined }
          : r.results.map((x) => [
              x.worst[0],
              +x.target?.toFixed(3),
              x.avgDiff,
              x.sort?.count,
              x.sort?.ms,
              x.sort?.chipMs,
            ]),
      ),
    );
  }
} finally {
  await b.close();
}
