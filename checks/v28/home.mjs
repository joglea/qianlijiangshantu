import fs from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const [label = "after", viewport = "1200"] = process.argv.slice(2),
  width = +viewport,
  small = width < 700;
const folder = "checks/v28/" + label;
fs.mkdirSync(folder, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const p = await b.newPage({
    viewport: { width, height: small ? 760 : 780 },
    reducedMotion: process.env.MOTION ? "no-preference" : "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  p.on("console", (e) => {
    if (e.type() === "error") {
      console.error(e.text().slice(0, 300));
      errors.push(e.text().slice(0, 300));
    }
  });
  p.on("requestfailed", (r) =>
    console.error("failed", r.url(), r.failure()?.errorText),
  );
  p.on("response", (r) => {
    if (r.status() >= 400) console.error(r.status(), r.url());
  });
  const ref = process.env.QIANLI_REFERENCE_BUNDLE;
  if (ref)
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review$/, (r) => {
      const file = new URL(r.request().url()).pathname;
      r.fulfill({ path: ref + (file === "/" ? "/index.html" : file) });
    });
  await p.goto(
    (process.env.QIANLI_URL || "http://127.0.0.1:4190/") + "?review",
  );
  await p.waitForFunction(
    () =>
      window.review &&
      review().frames > 5 &&
      !review().missing &&
      !review().finePending,
    null,
    { timeout: 60000 },
  );
  if (!process.env.MOTION) await p.keyboard.press("h");
  await p.mouse.move(width / 2, small ? 380 : 390);
  await p.waitForTimeout(260);
  await p.mouse.down();
  const rows = [];
  for (let [dx, n] of [
    [0, 1],
    [5, 3],
    [15, 6],
    [-25, 8],
    [50, 8],
    [68, 9],
  ]) {
    const q = await p.evaluate(
      async ([dx, n]) => {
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
        window.x ??= innerWidth / 2;
        function snap() {
          ctx.drawImage(c, 0, 0);
          const f = review();
          return {
            raw: ctx.getImageData(0, 0, w, h).data,
            img: box.toDataURL("image/jpeg", 0.96),
            s: f,
          };
        }
        await next();
        let t0 = performance.now(),
          d = [];
        for (let j = 0; j < n; j++) {
          if (dx)
            c.dispatchEvent(
              new PointerEvent("pointermove", {
                pointerId: 1,
                buttons: 1,
                bubbles: true,
                clientX: (window.x += dx),
                clientY: innerHeight / 2,
              }),
            );
          await next();
          d.push(Math.round(performance.now() - t0));
          t0 = performance.now();
        }
        const a = snap();
        const t1 = performance.now();
        for (
          let k = 0;
          k < 16 ||
          performance.now() - t1 < 650 ||
          review().missing ||
          review().finePending ||
          review().rockPending;
          k++
        ) {
          if (performance.now() - t1 > 25000) throw Error("settle");
          await next();
        }
        const b = snap();
        let A = 0,
          B = 0,
          N = 0,
          M = 0,
          tiles = [];
        for (let y = 5; y < h - 96; y += 96)
          for (let x = 5; x < w - 96; x += 96) {
            let u = 0,
              v = 0,
              z = 0;
            for (let j = y; j < y + 96; j++)
              for (let i = x; i < x + 96; i++) {
                const k = (j * w + i) * 4 + 1;
                const score = (r) =>
                  Math.abs(r[k] - r[k - 12]) + Math.abs(r[k] - r[k - w * 12]);
                u += score(a.raw);
                v += score(b.raw);
                z += Math.abs(a.raw[k] - b.raw[k]);
              }
            if (v > 96 * 96 * 16) {
              tiles.push([+(u / v).toFixed(3), x, y]);
              A += u;
              B += v;
              M += z;
              N += 9216;
            }
          }
        tiles.sort((x, y) => x[0] - y[0]);
        return {
          d,
          w,
          h,
          ratio: A / B,
          mean: M / N,
          strength: B / N,
          low: tiles[0],
          live: a.s,
          rest: b.s,
          imgs: [a.img, b.img],
        };
      },
      [dx, n],
    );
    const { imgs, ...row } = q;
    for (let i = 0; i < 2; i++)
      fs.writeFileSync(
        folder + "/home-" + width + "-" + rows.length + "-" + i + ".jpg",
        Buffer.from(imgs[i].split(",")[1], "base64"),
      );
    assert.equal(q.live.frames > 0, true);
    assert.equal(q.live.eye.length, 3);
    assert.deepEqual(q.live.eye, q.rest.eye);
    assert.equal(q.live.yaw, q.rest.yaw);
    if (rows.length) assert.deepEqual([row.w, row.h], [rows[0].w, rows[0].h]);
    if (rows.length) {
      assert.equal(row.live.mode, "orbit");
      assert.ok(row.live.orbitOrder.gpu > 0 || ref);
      assert.ok(Number.isFinite(row.ratio) && row.strength > 0);
    }
    rows.push(row);
    const m = q.rest;
    console.log(rows.length - 1, [
      m.mode,
      Math.round(57.296 * m.yaw),
      Math.round(m.span),
      m.count,
      m.display.filter((x) => x.startsWith("peak")).length,
      m.display.filter((x) => x.startsWith("ridge")).length,
      q.live.missing,
      q.low?.[0],
      q.mean.toFixed(2),
      q.strength.toFixed(1),
      Math.max(...q.d),
      m.orbitOrder.active,
    ]);
    fs.writeFileSync(
      folder + "/home-" + width + ".json",
      JSON.stringify({ rows, errors }),
    );
  }
  await p.mouse.up();
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
