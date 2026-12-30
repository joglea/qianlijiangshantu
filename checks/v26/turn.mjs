// Exercise drag, wheel and combined input on the actual splat canvas.
// Read an active frame before compositing, then the identical pose when settled.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const root = process.env.QIANLI_CHECK_DIR || "checks/v26/",
  label = process.argv[2] || "after",
  ref = process.env.QIANLI_REFERENCE_BUNDLE;
const out = { cases: [], passed: false, errors: [] };
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  for (const [id, width, step] of [
    ["0801", 840, 4],
    ["0906", 390, 13],
    ["1207", 840, 13],
    ["0310", 390, 9],
    ["0803", 840, 0],
    ["0604", 390, 0],
  ]) {
    const p = await b.newPage({
      viewport: { width, height: 720 },
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => out.errors.push(e.message));
    if (ref)
      await p.route(
        /\/assets\/[\w.-]+\.(js|css)$|\/forms\.html\?angle=|\/\?review&item=/,
        (r) =>
          r.fulfill({
            path:
              ref +
              (new URL(r.request().url()).pathname === "/"
                ? "/index.html"
                : new URL(r.request().url()).pathname),
          }),
      );
    const selector = step ? "#solo" : "#land";
    if (step) {
      await p.goto(
        "http://127.0.0.1:4190/forms.html?angle=brush&step=" +
          step +
          "#M-" +
          id,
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
    } else {
      await p.goto(
        "http://127.0.0.1:4190/?review&item=M-" + id + "&angle=back",
      );
      const settled = () =>
        p.waitForFunction(
          () =>
            window.review &&
            !review().missing &&
            !review().finePending &&
            !review().rockPending,
          null,
          { timeout: 60000 },
        );
      await settled();
      await p.keyboard.press("h");
      await p.mouse.move(width / 2, 340);
      for (let k = 0; k < 11; k++) {
        await p.mouse.wheel(0, -155);
        await p.evaluate(() => new Promise(requestAnimationFrame));
      }
      await settled();
      await p.waitForTimeout(360);
    }
    const box = await p.locator(selector).boundingBox();
    const x = Math.round(box.x + box.width / 2),
      y = Math.round(box.y + box.height / 2);
    await p.mouse.move(x, y);
    await p.mouse.down();
    const result = await p.evaluate(
      async ({ x, y, selector }) => {
        const canvas = document.querySelector(selector),
          scene = selector === "#land",
          d = canvas.dataset;
        const next = async () => {
          const submitted = scene ? review().frames : 0;
          do await new Promise(requestAnimationFrame);
          while (scene && review().frames === submitted);
        };
        const buf = document.createElement("canvas");
        const w = (buf.width = 288),
          h = (buf.height = 180),
          ctx = buf.getContext("2d", { willReadFrequently: true });
        const sample = () => {
          ctx.drawImage(
            canvas,
            0.15 * canvas.width,
            0.15 * canvas.height,
            0.7 * canvas.width,
            0.7 * canvas.height,
            0,
            0,
            w,
            h,
          );
          const data = ctx.getImageData(0, 0, w, h).data;
          const zones = new Array(9).fill(0);
          for (let j = 2; j < h; j++)
            for (let i = 2; i < w; i++) {
              let k = 4 * (j * w + i) + 1;
              zones[3 * Math.floor(j / 60) + Math.floor(i / 96)] +=
                Math.abs(data[k] - data[k - 8]) +
                Math.abs(data[k] - data[k - 8 * w]);
            }
          return {
            zones,
            edge: zones.reduce((a, b) => a + b, 0) / (2 * (w - 2) * (h - 2)),
            detail: scene ? review().rockCount : +d.rockCount,
            pending: scene ? review().rockPending : d.rockPending === "1",
            yaw: scene ? review().yaw : null,
            span: scene ? review().span : null,
            img: buf.toDataURL("image/jpeg", 0.96),
          };
        };
        let worst = 10,
          witness,
          rows = [];
        const size = [canvas.width, canvas.height];
        const actions = [
          [6, 1, 0],
          [5, -2, 0],
          [-11, 1, 0],
          [0, 0, 1],
          [0, 0, -1],
          [8, 3, 1],
          [-5, -4, -1],
          [-3, 1, 0],
        ];
        function drag(dx, dy) {
          if (dx || dy)
            canvas.dispatchEvent(
              new PointerEvent("pointermove", {
                pointerId: 1,
                buttons: 1,
                bubbles: true,
                clientX: (x += dx),
                clientY: (y += dy),
              }),
            );
        }
        function scroll(wheel) {
          if (wheel)
            canvas.dispatchEvent(
              new WheelEvent("wheel", {
                deltaY: 120 * wheel,
                clientX: x,
                clientY: y,
                bubbles: true,
                cancelable: true,
              }),
            );
        }
        // Capture eight consecutive draws with no waiting for a sort.
        // Invert every input in reverse order, including off-axis wheel
        // anchors, then replay with settling at each identical camera pose.
        const fast = [];
        await next();
        await next();
        for (const [dx, dy, wheel] of actions) {
          drag(dx, dy);
          scroll(wheel);
          await next();
          const t = sample();
          delete t.img;
          fast.push(t);
        }
        for (const [dx, dy, wheel] of [...actions].reverse()) {
          scroll(-wheel);
          drag(-dx, -dy);
        }
        for (let i = 0; i < 6; i++) await next();
        for (const [dx, dy, wheel] of actions) {
          await next();
          const from = scene ? review() : null;
          drag(dx, dy);
          scroll(wheel);
          await next();
          const a = sample();
          if (
            scene &&
            ((dx && a.yaw === from.yaw) || (wheel && a.span === from.span))
          )
            throw Error("Input did not move camera");
          const start = performance.now();
          for (
            let i = 0;
            i < 5 ||
            (scene
              ? review().rockPending || review().missing || review().finePending
              : d.rockPending === "1");
            i++
          ) {
            if (performance.now() - start > 15000) throw Error("pending");
            await next();
          }
          await next();
          await next();
          const b = sample(),
            ratio = a.edge / b.edge,
            local = a.zones.map((v, k) => v / b.zones[k]);
          if (ratio < worst) {
            worst = ratio;
            witness = [a.img, b.img];
          }
          delete a.img;
          delete b.img;
          const active = fast[rows.length];
          const close = (v, u) => Math.abs(v - u) < 1e-5;
          if (
            scene &&
            (!close(active.yaw, b.yaw) || !close(active.span, b.span))
          )
            throw Error("Different pose in consecutive input replay");
          rows.push({
            active,
            consecutive: active.edge / b.edge,
            fastLocal: active.zones.map((v, k) => v / b.zones[k]),
            dx,
            dy,
            wheel,
            a,
            b,
            ratio,
            local,
            full: canvas.width === size[0] && canvas.height === size[1],
            samePose: a.yaw === b.yaw && a.span === b.span,
          });
        }
        return { rows, witness, size };
      },
      { x, y, selector },
    );
    await p.mouse.up();
    for (const [i, url] of result.witness.entries())
      await sharp(Buffer.from(url.split(",")[1], "base64"))
        .jpeg({ quality: 96 })
        .toFile(root + label + "-turn-" + id + "-" + i + ".jpg");
    delete result.witness;
    out.cases.push({ id, width, step, ...result });
    console.log(
      id,
      result.size,
      result.rows.map((t) => +t.ratio.toFixed(3)),
      Math.min(...result.rows.flatMap((t) => t.local)),
    );
    assert(
      result.rows.every(
        (t) =>
          t.full &&
          t.samePose &&
          t.a.edge > 0 &&
          t.b.edge > 0 &&
          (!step || t.a.detail > 0),
      ),
    );
    await p.close();
  }
  assert.deepEqual(out.errors, []);
  out.passed = true;
} finally {
  fs.writeFileSync(root + label + "-turn.json", JSON.stringify(out, null, 1));
  await b.close();
}
