// Draw the whole input trace without settling, then walk it backwards,
// parking at each identical pose to measure the last submitted image.
// Pixel readback is confined to this test; use orbit.mjs for frame times.
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
const [stage = "final", size = "1200", id = "home"] = process.argv.slice(2);
const width = +size,
  height = width < 600 ? 760 : 780;
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const dir = (process.env.QIANLI_CHECK_DIR || "checks/v29/") + stage + "/";
fs.mkdirSync(dir, { recursive: true });
const dest = dir + "turn-" + id + "-" + width;
const errors = [];
try {
  const p = await b.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 420));
  });
  if (ref)
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) =>
      r.fulfill({
        path:
          ref +
          (new URL(r.request().url()).pathname === "/"
            ? "/index.html"
            : new URL(r.request().url()).pathname),
      }),
    );
  await p.goto(
    "http://127.0.0.1:4190/?review" +
      (id === "home" ? "" : "&item=M-" + id + "&angle=back"),
  );
  await p.waitForFunction(
    () =>
      window.review &&
      review().frames >= 4 &&
      !review().missing &&
      !review().finePending,
    null,
    { timeout: 60000 },
  );
  await p.keyboard.press("h");
  await p.mouse.move(width / 2, height / 2);
  await p.mouse.down();
  const { results, pics } = await p.evaluate(async (id) => {
    const c = document.querySelector("#land"),
      w = c.width,
      h = c.height;
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    const next = async () => {
      const last = review().frames,
        start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        if (performance.now() - start > 12000)
          throw Error("No submitted frame");
      } while (review().frames === last);
    };
    const wait = async () => {
      let n = 0;
      do {
        await next();
        if (n++ > 240) throw Error("Unsettled scene");
      } while (
        n < 3 ||
        review().missing ||
        review().rockPending ||
        review().finePending
      );
    };
    let x = innerWidth / 2;
    const move = (dx, wheel) => {
      if (dx)
        c.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            buttons: 1,
            bubbles: true,
            clientX: (x += dx),
            clientY: innerHeight / 2,
          }),
        );
      if (wheel)
        c.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            deltaY: wheel,
            cancelable: true,
          }),
        );
    };
    const snap = () => {
      const r = review();
      ctx.drawImage(c, 0, 0);
      const a = ctx.getImageData(0, 0, w, h).data;
      const blocks = [];
      for (let y = 4; y <= h - 96; y += 96)
        for (let x = 4; x <= w - 96; x += 96) {
          let grain = 0,
            edge = 0,
            light = 0;
          for (let j = y; j < y + 92; j += 2)
            for (let i = x; i < x + 92; i += 2) {
              const off = 4 * (i + j * w) + 1,
                v = a[off];
              light += v;
              grain += Math.abs(v - a[off - 4]) + Math.abs(v - a[off - 4 * w]);
              edge += Math.abs(v - a[off - 16]) + Math.abs(v - a[off - 16 * w]);
            }
          blocks.push([edge, grain, light, x, y]);
        }
      const peaks = r.display.filter((k) => /^(arc|ridge|peak)/.test(k)).sort();
      return {
        w: c.width,
        h: c.height,
        eye: r.eye,
        yaw: r.yaw,
        span: r.span,
        peaks,
        display: r.display,
        missing: r.missing,
        active: r.orbitOrder.active,
        blocks,
        photo: tile.toDataURL("image/jpeg", 0.92),
      };
    };
    move(10, 0);
    await wait();
    const path = [];
    const add = (dx, z, n) => {
      for (let j = 0; j < n; j++) path.push([dx, z]);
    };
    const u = Math.min(innerWidth * 1.2, innerHeight * 1.55) / 5.4;
    if (id === "home") {
      add(u * 0.033, 4, 4);
      add(u * 0.21, 0, 7);
      add(0, -152, 10);
      add(u * 0.19, 0, 8);
      add(0, 152, 10);
      add(-u * 0.32, -85, 6);
      add(-u * 0.15, 85, 6);
    } else {
      add(u * 0.065, 0, 5);
      add(0, -155, 7);
      add(u * 0.22, 0, 6);
      add(0, -155, 4);
      add(-u * 0.28, 75, 6);
      add(0, 170, 7);
    }
    const shots = [],
      results = [],
      pics = [];
    let initial = snap();
    for (let i = 0; i < path.length; i++) {
      move(...path[i]);
      await next();
      shots.push(snap());
    }
    for (let i = path.length - 1; i >= 0; i--) {
      await wait();
      const a = shots[i],
        b = snap(),
        [dx, zoom] = path[i];
      const gaps = b.display.filter((k) => !a.display.includes(k));
      const err = Math.max(
        ...b.eye.map((q, j) => Math.abs(q - a.eye[j])),
        Math.abs(a.span - b.span),
        Math.abs(a.yaw - b.yaw),
      );
      let S = 0,
        T = 0;
      const tests = b.blocks
        .flatMap(([edge, grain, light, x, y], j) => {
          if (edge < 2116 * 13) return [];
          const v = a.blocks[j];
          S += v[0];
          T += edge;
          return [
            [v[0] / edge, v[1] / grain, x, y, Math.abs(light - v[2]) / 2116],
          ];
        })
        .sort((x, y) => x[0] - y[0]);
      const prev = i ? shots[i - 1] : initial;
      const switches = prev.peaks
        .filter((k) =>
          a.peaks.some((q) => k !== q && q.slice(-4) === k.slice(-4)),
        )
        .map((k) => k + ">" + a.peaks.find((q) => q.slice(-4) === k.slice(-4)));
      const row = {
        i,
        dx,
        zoom,
        w: a.w,
        h: a.h,
        yaw: (a.yaw * 180) / Math.PI,
        span: a.span,
        active: a.active,
        err,
        missing: a.missing,
        gaps,
        switches,
        ratio: T ? S / T : null,
        low: tests[0],
        soft: tests.filter((x) => x[0] < 0.9).length,
      };
      results.push(row);
      if (
        [3, 10, 13, 18, 20, 24, 28, 30, 32, 36, 38, 43, 50].includes(i) ||
        row.low?.[0] < 0.85
      )
        pics.push([i, a.photo, b.photo]);
      if (i > 0) {
        move(-dx, -zoom);
        await next();
      }
    }
    return { results: results.reverse(), pics };
  }, id);
  for (const [i, a, b] of pics)
    for (const [j, s] of [a, b].entries())
      fs.writeFileSync(
        dest + "-" + i + "-" + j + ".jpg",
        Buffer.from(s.split(",")[1], "base64"),
      );
  fs.writeFileSync(
    dest + ".json",
    JSON.stringify({ results, errors }, null, 1),
  );
  console.log(
    stage,
    id,
    width,
    results.length,
    "soft",
    results.filter((r) => r.soft).map((r) => [r.i, +r.low[0].toFixed(3)]),
    "min",
    Math.min(...results.map((r) => r.low?.[0] ?? 1)),
    "swaps",
    results.flatMap((r) => r.switches).length,
    "poseErr",
    Math.max(...results.map((r) => r.err)),
  );
  assert.deepEqual(errors, []);
  assert(
    results.every(
      (r) =>
        r.w === results[0].w &&
        r.h === results[0].h &&
        r.err < 1e-4 &&
        r.active &&
        r.ratio > 0,
    ),
  );
} finally {
  await b.close();
}
