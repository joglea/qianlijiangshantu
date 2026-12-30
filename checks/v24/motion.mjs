// Paired frames at one camera pose. Synchronous canvas copies are confined
// to this visual test and never used in the independent timed flight runs.
import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = "http://127.0.0.1:4190/",
  root = "checks/v24/";
const label = process.argv[2] || "after",
  ref = process.env.QIANLI_REFERENCE_BUNDLE;
const dir = root + label + "-motion/";
fs.mkdirSync(dir, { recursive: true });
const out = { passed: false, errors: [], cases: [] };
const save = () =>
  fs.writeFileSync(dir + "data.json", JSON.stringify(out, null, 2));
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
async function measure(data, file) {
  const img = sharp(Buffer.from(data.split(",")[1], "base64"));
  await img.clone().jpeg({ quality: 96 }).toFile(file);
  const {
    data: bytes,
    info: { width: w, height: h },
  } = await img.greyscale().blur(1).raw().toBuffer({ resolveWithObject: true });
  const zones = [];
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) {
      let sum = 0,
        n = 0;
      for (
        let j = Math.floor((y * h) / 3) + 3;
        j < Math.floor(((y + 1) * h) / 3);
        j++
      )
        for (
          let i = Math.floor((x * w) / 3) + 3;
          i < Math.floor(((x + 1) * w) / 3);
          i++
        ) {
          const k = i + j * w;
          sum +=
            Math.abs(bytes[k] - bytes[k - 3]) +
            Math.abs(bytes[k] - bytes[k - 3 * w]);
          n += 2;
        }
      zones.push(+(sum / n).toFixed(4));
    }
  return { zones, mean: zones.reduce((s, v) => s + v) / 9 };
}
try {
  for (const width of [840, 390]) {
    const p = await b.newPage({
      viewport: { width, height: width === 390 ? 700 : 560 },
      reducedMotion: "reduce",
    });
    if (ref)
      await p.route(
        /\/assets\/[\w.-]+\.(js|css)$|\/\?review&item=[^/]+$/,
        (r) => {
          const u = new URL(r.request().url());
          return r.fulfill({
            path: ref + (u.pathname === "/" ? "/index.html" : u.pathname),
          });
        },
      );
    p.on("pageerror", (e) => out.errors.push(String(e).slice(0, 120)));
    await p.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype;
      let view,
        draw = 0,
        land;
      for (const name of ["drawElementsInstanced", "drawArraysInstanced"]) {
        const orig = proto[name];
        proto[name] = function (...args) {
          if (this.canvas.id === "land" && args.at(-1) > 1e4) {
            land = this.canvas;
            if (window.shutter) {
              const [, , w, h] = this.getParameter(this.VIEWPORT);
              view = {
                w,
                h,
                W: this.drawingBufferWidth,
                H: this.drawingBufferHeight,
              };
              draw++;
            }
          }
          return orig.apply(this, args);
        };
      }
      const next = window.requestAnimationFrame.bind(window);
      window.key = (kind, key) =>
        window.dispatchEvent(
          new KeyboardEvent(kind, {
            key,
            bubbles: true,
            shiftKey: key === "Shift",
          }),
        );
      window.requestAnimationFrame = (fn) =>
        next((t) => {
          const before = draw,
            result = fn(t),
            sh = window.shutter;
          if (sh && before !== draw && window.review) {
            const q = window.review();
            const hit =
              sh.mode === "rest"
                ? !q.fastTravel &&
                  !q.rockPending &&
                  !q.finePending &&
                  !q.missing
                : sh.mode === "zoom"
                  ? Math.abs(sh.span - q.span) > 0.0001
                  : sh.mode === "sprint"
                    ? q.fastTravel > 0.99
                    : Math.abs(sh.x - q.eye[0]) > 0.0001;
            if (hit && --sh.left <= 0) {
              if (sh.key) {
                window.key("keyup", sh.key);
                window.key("keyup", "Shift");
              }
              const c = document.createElement("canvas");
              c.width = land.clientWidth;
              c.height = land.clientHeight;
              const ctx = c.getContext("2d");
              ctx.drawImage(land, 0, 0, c.width, c.height);
              window.capture = {
                view,
                span: q.span,
                eye: q.eye,
                fast: q.fastTravel,
                count: q.rockCount,
                peaks: q.display.filter((k) => k.startsWith("peak")),
                wanted: q.requested.filter((k) => k.startsWith("peak")),
                tiles: q.display.filter((k) =>
                  /^(rock|shore|near|far)\d/.test(k),
                ),
                pending: q.rockPending,
                data: c.toDataURL(),
              };
              window.shutter = null;
            }
          }
          return result;
        });
    });
    const still = () =>
      p.waitForFunction(
        () =>
          window.review &&
          !review().missing &&
          !review().finePending &&
          !review().rockPending,
        null,
        { timeout: 60000 },
      );
    await p.goto(base + "?review&item=M-0803&angle=back");
    await still();
    await p.keyboard.press("h");
    await p.mouse.move(width / 2, 260);
    const shot = async (mode, key, left, dy) => {
      await p.evaluate(
        ({ mode, key, left }) => {
          window.capture = null;
          window.shutter = {
            mode,
            key,
            left,
            span: review().span,
            x: review().eye[0],
          };
          if (key) {
            if (mode === "sprint") window.key("keydown", "Shift");
            window.key("keydown", key);
          }
        },
        { mode, key, left },
      );
      if (dy) await p.mouse.wheel(0, dy);
      await p.waitForFunction(() => !!window.capture, null, { timeout: 25000 });
      return p.evaluate(() => {
        const c = window.capture;
        window.capture = null;
        return c;
      });
    };
    async function pair(id, mode, key, left, dy) {
      const first = await shot(mode, key, left, dy);
      await still();
      await p.waitForTimeout(560);
      const last = await shot("rest", null, 3);
      const name = width + "-" + id;
      const frames = [first, last];
      for (const [i, f] of frames.entries()) {
        f.image = await measure(f.data, dir + name + "-" + i + ".jpg");
        delete f.data;
      }
      const drift = Math.hypot(...last.eye.map((v, i) => v - first.eye[i]));
      const ratio = first.image.mean / last.image.mean;
      const full = frames.every(
        (f) => f.view.w === f.view.W && f.view.h === f.view.H,
      );
      const local = first.image.zones.map(
        (value, i) => value / last.image.zones[i],
      );
      out.cases.push({ name, drift, ratio, local, full, first, last });
      console.log(
        name,
        first.view,
        first.count,
        last.count,
        drift.toFixed(3),
        ratio.toFixed(3),
      );
      save();
      assert(drift < 1e-4 && Math.abs(first.span - last.span) < 0.0001);
    }
    for (let i = 0; i < 10; i++) {
      await p.mouse.wheel(0, -155);
      await p.evaluate(() => new Promise(requestAnimationFrame));
    }
    await still();
    await pair("zoom-in", "zoom", null, 1, -220);
    await pair("zoom-out", "zoom", null, 1, 155);
    await p.keyboard.press("f");
    await still();
    await p.waitForTimeout(650);
    await pair("slide", "slide", "d", 1);
    await p.evaluate(() => window.aim([5440, 52, 308, 146, 0, 17]));
    await p.keyboard.press("f");
    await still();
    await p.waitForTimeout(1600);
    await pair("sprint", "sprint", "d", 4);
    await p.close();
  }
  assert.deepEqual(out.errors, []);
  if (!ref && label === "after")
    assert(
      out.cases.every(
        (r) =>
          r.full &&
          r.ratio > 0.85 &&
          Math.min(...r.local) > 0.85 &&
          r.first.wanted.every((key) => r.first.peaks.includes(key)),
      ),
    );
  out.passed = true;
} finally {
  save();
  await b.close();
}
