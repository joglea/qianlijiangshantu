// Measure the actual composited frame and the transparent Gaussian buffer.
// Disable animation only in this test so equal poses can be compared exactly.
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [label = "home", size = "1200"] = process.argv.slice(2);
const width = +size,
  height = width < 600 ? 760 : 780,
  folder = (process.env.QIANLI_CHECK_DIR || "checks/v30/") + label;
fs.mkdirSync(folder, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const errors = [];
try {
  const page = await b.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 300));
  });
  const ref = process.env.QIANLI_REFERENCE_BUNDLE;
  if (ref)
    await page.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) =>
      r.fulfill({
        path:
          ref +
          (new URL(r.request().url()).pathname === "/"
            ? "/index.html"
            : new URL(r.request().url()).pathname),
      }),
    );
  const start = Date.now();
  await page.goto(
    (process.env.QIANLI_URL || "http://127.0.0.1:4190/") + "?review",
  );
  await page.waitForFunction(
    () =>
      window.review &&
      review().frames > 4 &&
      !review().missing &&
      !review().finePending,
    null,
    { timeout: 60000 },
  );
  console.log("ready", Date.now() - start);
  await page.screenshot({ path: folder + "/ui.jpg", quality: 93 });
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  const recap = [];
  for (let step of [
    "first",
    "handoff",
    "tiny",
    "zero",
    "zoom",
    "restore",
    "dry",
    "back",
    ...(process.argv.includes("--ring")
      ? Array.from({ length: 12 }, (_, i) => "turn" + 30 * (i + 1))
      : []),
  ]) {
    const result = await page.evaluate(async (step) => {
      const c = document.querySelector("#land"),
        w = c.width,
        h = c.height,
        gl = c.getContext("webgl2");
      async function next() {
        let frame = review().frames;
        do {
          await new Promise(requestAnimationFrame);
        } while (frame === review().frames);
      }
      function move(dx) {
        c.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            buttons: 1,
            pointerType: "mouse",
            bubbles: true,
            clientX: innerWidth / 2 + dx,
            clientY: innerHeight / 2,
          }),
        );
      }
      if (step === "handoff") {
        move(4);
        move(0);
      }
      if (step.startsWith("turn")) {
        const angle = Number(step.slice(4));
        const scale =
          (Math.min(innerWidth * 1.2, innerHeight * 1.55) * Math.PI) /
          (5.4 * 180);
        for (let i = angle - 25; i <= angle; i += 5) {
          move(i * scale);
          if (i !== angle) await next();
        }
      }
      if (step === "tiny") move(4);
      if (step === "zero") move(0);
      if (step === "zoom" || step === "restore")
        c.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            deltaY: step === "zoom" ? -155 : 155,
          }),
        );
      if (step === "dry" || step === "back")
        document.getElementById("mist").click();
      const box = document.createElement("canvas");
      box.width = w;
      box.height = h;
      const ctx = box.getContext("2d", { willReadFrequently: true });
      const read = () => {
        ctx.drawImage(c, 0, 0);
        return ctx.getImageData(0, 0, w, h);
      };
      function diff(a, b) {
        let total = 0,
          changed = 0;
        for (let i = 0; i < a.length; i += 4) {
          const d =
            Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]);
          total += d;
          if (d > 24) changed++;
        }
        return { mae: total / (w * h * 3), changed: changed / (w * h) };
      }
      await next();
      const live = read().data,
        first = review();
      for (let i = 0; i < 4 || review().missing || review().finePending; i++) {
        if (i > 160) throw Error("loading");
        await next();
      }
      const held = window.redrawSplats && read().data;
      window.redrawSplats?.();
      const ref = gl.drawElementsInstanced;
      let alpha;
      gl.drawElementsInstanced = function (...args) {
        ref.apply(this, args);
        if (args[4] > 300000) {
          alpha = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, alpha);
        }
      };
      try {
        await next();
      } finally {
        gl.drawElementsInstanced = ref;
      }
      if (!alpha) throw Error("No Gaussian pass");
      const img = read(),
        a = img.data,
        pic = box.toDataURL("image/jpeg", 0.96);
      if (held && diff(held, a).mae >= 0.01)
        throw Error("Cached and fresh frames differ at " + step);
      if (step === "first") window.openingPixels = a.slice();
      const delta = diff(a, window.openingPixels),
        active = diff(a, live);
      let n = 0,
        holes = 0,
        core = 0,
        clear = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let i = 4 * (y * w + x),
            v = alpha[4 * ((h - y - 1) * w + x) + 3];
          if (a[i + 1] > a[i] + 15 && a[i + 1] > 40) {
            n++;
            if (v < 210) holes++;
          }
          // Fixed interior of the main summit, independent of hue.
          if (x > w * 0.592 && x < w * 0.704 && y > h * 0.32 && y < h * 0.49) {
            core++;
            if (v < 250) clear++;
          }
          a[i] = a[i + 1] = a[i + 2] = v;
        }
      ctx.putImageData(img, 0, 0);
      const f = review();
      return {
        step,
        w,
        h,
        projection: f.projection,
        fov: f.fov,
        mode: f.mode,
        firstMissing: first.missing,
        yaw: (f.yaw * 180) / Math.PI,
        radius: f.radius,
        span: f.span,
        target: f.target,
        eye: f.eye,
        mist: f.mist,
        display: f.display.sort(),
        count: f.count,
        order: f.orbitOrder.active,
        delta,
        active,
        n,
        holes,
        core,
        clear,
        pic,
        mask: box.toDataURL("image/jpeg", 0.96),
      };
    }, step);
    const { pic, mask, display, ...r } = result;
    recap.push({ ...r, display });
    for (let [name, src] of [
      [step, pic],
      [step + "-alpha", mask],
    ])
      fs.writeFileSync(
        folder + "/" + name + ".jpg",
        Buffer.from(src.split(",")[1], "base64"),
      );
    fs.writeFileSync(folder + "/poses.json", JSON.stringify(recap, null, 1));
    console.log(
      step,
      r.yaw.toFixed(2),
      r.count,
      r.firstMissing,
      r.holes,
      r.n,
      r.clear,
      r.core,
      r.delta.mae.toFixed(4),
      r.active.mae.toFixed(4),
    );
  }
  await page.mouse.up();
  await page.screenshot({ path: folder + "/after.jpg", quality: 93 });
  // Transfer control at rest, then start moving. A launch should open
  // the field of view progressively instead of stepping on the F key.
  const launch = await page.evaluate(async () => {
    const c = document.querySelector("#land");
    async function next() {
      const frame = review().frames;
      while (review().frames === frame)
        await new Promise(requestAnimationFrame);
      const { eye, fov, mode, count } = review();
      return { eye, fov, mode, count, w: c.width, h: c.height };
    }
    const before = await next();
    document.getElementById("fly").click();
    const idle = await next();
    const path = [];
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "w" }));
    try {
      const t = performance.now();
      // A busy browser may submit 15 frames before the clamped camera
      // clock has reached the physical dolly. Observe the actual end.
      const finalFov = (2 * Math.atan(0.5 / 2.35) * 180) / Math.PI;
      while (
        performance.now() - t < 1400 ||
        path.length < 15 ||
        Math.abs(path.at(-1).fov - finalFov) > 0.05
      ) {
        if (performance.now() - t > 12000) break;
        path.push(await next());
      }
    } finally {
      window.dispatchEvent(new KeyboardEvent("keyup", { key: "w" }));
    }
    return { before, idle, path };
  });
  fs.writeFileSync(folder + "/launch.json", JSON.stringify(launch, null, 1));
  assert.equal(launch.idle.mode, "fly");
  assert.equal(launch.before.fov, launch.idle.fov);
  assert.deepEqual(launch.before.eye, launch.idle.eye);
  assert.equal(launch.before.count, launch.idle.count);
  assert(
    launch.path.every(
      (t) => t.w === launch.before.w && t.h === launch.before.h,
    ),
  );
  const angles = [launch.before, ...launch.path].map((t) => t.fov);
  assert(
    Math.abs(angles.at(-1) - (2 * Math.atan(0.5 / 2.35) * 180) / Math.PI) <
      0.05,
    "Flight lens did not settle " + JSON.stringify(angles.slice(-12)),
  );
  for (let i = 1; i < angles.length; i++)
    assert(Math.abs(angles[i] - angles[i - 1]) < 4.5);
  const initial = recap[0];
  assert.equal(initial.mode, "story");
  assert.equal(recap[1].mode, "orbit");
  assert(Math.abs(recap[2].yaw) > 0.5);
  assert(recap[4].span < initial.span);
  assert.deepEqual(errors, []);
  for (const row of recap) {
    assert(
      row.order &&
        row.projection === "perspective" &&
        row.w === initial.w &&
        row.h === initial.h,
    );
    assert(row.n > 1000 && row.holes / row.n < 0.005, row.step + " coverage");
    if (row.step.startsWith("turn")) {
      assert(Math.abs(row.yaw + Number(row.step.slice(4))) < 0.02);
    } else {
      assert.equal(row.clear, 0, row.step + " summit interior");
      assert.equal(row.firstMissing, 0);
    }
    assert(
      row.display.some((k) => /^(peak|arc|ridge)/.test(k)) &&
        !row.display.some((k) => k.startsWith("face")),
    );
    if (["handoff", "tiny", "zero"].includes(row.step)) {
      assert.deepEqual(row.display, initial.display);
      assert.equal(row.firstMissing, 0);
      assert.equal(row.fov, initial.fov);
    }
    if (["handoff", "zero", "restore", "back"].includes(row.step)) {
      assert(row.delta.mae < 0.01, row.step + " registration");
      assert(row.active.mae < 0.01, row.step + " live");
    }
  }
} finally {
  await b.close();
}
