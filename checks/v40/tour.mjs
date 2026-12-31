// Exercise the actual in-scene catalogue, not the isolated asset viewer.
// No fixed waits or snapshots from the previous peak may count as a pass.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const [stage = "tour", ...selected] = process.argv.slice(2);
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
const folder = (process.env.QIANLI_CHECK_DIR || "checks/v40/") + stage;
fs.mkdirSync(folder, { recursive: true });
const all = Object.keys(JSON.parse(fs.readFileSync("peaks.json"))).sort();
const ids = selected.length ? selected : all;
const errors = [],
  results = {};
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
    viewport: { width: 960, height: 640 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 160));
  });
  if (ref)
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) => {
      const path = new URL(r.request().url()).pathname;
      return r.fulfill({ path: ref + (path === "/" ? "/index.html" : path) });
    });
  await p.goto(base + "?review&item=M-" + ids[0]);
  await p.waitForFunction(
    () => window.review && review().frames >= 4 && !review().missing,
    null,
    { timeout: 90000 },
  );
  await p.keyboard.press("h");
  await p.mouse.move(480, 320);
  for (const id of ids) {
    const row = await p.evaluate(async (id) => {
      const key = "peak" + id;
      const land = document.querySelector("#land");
      const canvas = document.createElement("canvas");
      canvas.width = 192;
      canvas.height = 128;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const steps = [];
      const draw = async (wait = false) => {
        const f = review().frames,
          begin = performance.now();
        let r;
        do {
          await new Promise(requestAnimationFrame);
          r = review();
          if (performance.now() - begin > 45000)
            throw Error(
              "Timeout at " +
                id +
                " " +
                JSON.stringify([
                  r.frames,
                  r.missing,
                  r.rockPending,
                  r.display.length,
                ]),
            );
        } while (
          f === r.frames ||
          (wait &&
            (!r.requested.includes(key) ||
              !r.display.includes(key) ||
              r.missing ||
              r.rockPending))
        );
        ctx.drawImage(land, 0, 0, 192, 128);
        const a = ctx.getImageData(0, 0, 192, 128).data;
        let contrast = 0;
        for (let i = 4; i < a.length; i += 4)
          contrast += Math.abs(a[i + 1] - a[i - 3]);
        return {
          frame: r.frames,
          yaw: r.yaw,
          span: r.span,
          requested: r.requested.includes(key),
          present: r.display.includes(key),
          active: r.orbitOrder.active,
          coarse: r.display.filter((k) => /^(arc|ridge)\d{4}$/.test(k)),
          width: land.width,
          height: land.height,
          edge: +(contrast / 24576).toFixed(2),
          pending: r.requested.filter(
            (k) => k.startsWith("peak") && !r.display.includes(k),
          ),
        };
      };
      await reviewEntry("M-" + id);
      steps.push(await draw(true));
      const move = (type, x, y = 320) =>
        land.dispatchEvent(
          new PointerEvent(type, {
            pointerId: 1,
            pointerType: "mouse",
            buttons: type === "pointerup" ? 0 : 1,
            bubbles: true,
            clientX: x,
            clientY: y,
          }),
        );
      const scroll = (d) =>
        land.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            deltaY: d,
          }),
        );
      const unit = Math.min(innerWidth * 1.2, innerHeight * 1.55) / 5.4;
      let x = 480;
      move("pointerdown", x);
      for (const [angle, z] of [
        [0.17, 0],
        [0.61, -151],
        [0.81, -151],
        [0.84, 151],
        [0.69, 151],
      ]) {
        move("pointermove", (x += angle * unit));
        if (z) scroll(z);
        steps.push(await draw());
      }
      move("pointerup", x);
      return steps;
    }, id);
    results[id] = row;
    fs.writeFileSync(
      folder + "/tour.json",
      JSON.stringify({ results, errors }),
    );
    if (Object.keys(results).length % 8 === 0)
      console.log(id, Object.keys(results).length);
    assert.deepEqual(errors, []);
    assert(
      row.every(
        (r) =>
          r.present &&
          r.requested &&
          r.active &&
          !r.coarse.length &&
          r.width === 1248 &&
          r.height === 832 &&
          r.edge > 0.2,
      ),
      id + " " + JSON.stringify(row),
    );
    assert(
      Math.abs(row.at(-1).yaw - row[0].yaw) > 3.05 && row[3].span < row[0].span,
    );
  }
  console.log("Verified", Object.keys(results).length, "mountains");
} finally {
  await b.close();
}
