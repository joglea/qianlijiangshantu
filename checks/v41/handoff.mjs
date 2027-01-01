import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [label = "home", size = "1200", path = ""] = process.argv.slice(2),
  width = +size,
  height = width < 600 ? 760 : 780,
  dir = "checks/v41/" + label;
fs.mkdirSync(dir, { recursive: true });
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
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("console", (e) => {
    if (e.type() === "error") {
      errors.push(e.text().slice(0, 512));
      console.log(errors.at(-1));
    }
  });
  const ref = process.env.QIANLI_REFERENCE_BUNDLE;
  if (ref)
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) => {
      const file = new URL(r.request().url()).pathname;
      return r.fulfill({ path: ref + (file === "/" ? "/index.html" : file) });
    });
  await p.goto(
    (process.env.QIANLI_URL || "http://127.0.0.1:4188/") +
      "?review" +
      (path.startsWith("t") ? "&" + path : ""),
  );
  async function settle() {
    await p.waitForFunction(
      () =>
        window.review &&
        review().frames > 5 &&
        !review().missing &&
        !review().finePending,
      null,
      { timeout: 70000 },
    );
  }
  await settle();
  await p.mouse.move(width / 2, height / 2);

  const results = [];
  for (const entry of path === "quick"
    ? ["home", 18]
    : ["home", "wheel", 3.5, 8.3, 14, 18, 24, 28]) {
    if (entry === "wheel") {
      await p.locator("#story").click();
      await p.mouse.move(width / 2, height / 2);
      await p.mouse.wheel(0, 120);
      await p.waitForFunction(() => !review().cover && review().t > 0);
    } else if (entry !== "home")
      await p.locator("#scrub").evaluate((s, v) => {
        s.value = v;
        s.dispatchEvent(new Event("input", { bubbles: true }));
      }, entry);
    await p.mouse.move(width / 2, height / 2);
    await settle();
    await p.mouse.down();
    const pair = await p.evaluate(async () => {
      const c = document.querySelector("#land"),
        w = c.width,
        h = c.height,
        buf = document.createElement("canvas");
      buf.width = w;
      buf.height = h;
      const ctx = buf.getContext("2d", { willReadFrequently: true });
      async function capture(n) {
        const start = performance.now();
        let count = 0,
          frame = review().frames;
        do {
          await new Promise(requestAnimationFrame);
          if (performance.now() - start > 30000) throw Error("Frame timeout");
          const s = review();
          if (s.frames !== frame) {
            frame = s.frames;
            if (n === 1 || (!s.missing && !s.finePending)) count++;
            else count = 0;
          }
        } while (count < n);
        ctx.drawImage(c, 0, 0);
        const { mode, t, yaw, fov, eye, rendered, span } = review();
        return {
          mode,
          t,
          yaw,
          fov,
          eye,
          span,
          assets: rendered.sort(),
          w,
          h,
          pixels: ctx.getImageData(0, 0, w, h).data,
          jpg: buf.toDataURL("image/jpeg", 0.96).split(",")[1],
        };
      }
      const a = await capture(6);
      for (const x of [4, 0])
        c.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            pointerType: "mouse",
            bubbles: true,
            buttons: 1,
            clientX: innerWidth / 2 + x,
            clientY: innerHeight / 2,
          }),
        );
      const b = await capture(1),
        d = await capture(5);
      function diff(first, second) {
        const shift = [0, 0, 0];
        let mae = 0,
          changed = 0;
        for (let i = 0; i < w * h * 4; i += 4)
          for (let j = 0; j < 3; j++) {
            const diff = first.pixels[i + j] - second.pixels[i + j];
            mae += Math.abs(diff);
            shift[j] += diff;
            changed += diff !== 0;
          }
        return {
          mae: mae / (w * h * 3),
          shift: shift.map((v) => v / (w * h)),
          changed,
        };
      }
      const first = diff(a, b),
        stable = diff(a, d);
      for (const s of [a, b, d]) delete s.pixels;
      return { a, b, d, first, stable };
    });
    await p.mouse.up();
    for (const k of ["a", "b", "d"]) {
      fs.writeFileSync(
        dir + "/" + entry + "-" + k + ".jpg",
        Buffer.from(pair[k].jpg, "base64"),
      );
      delete pair[k].jpg;
    }
    console.log(entry, pair.a.fov, pair.b.fov, pair.first.mae, pair.stable.mae);
    results.push({ entry, ...pair });
    fs.writeFileSync(dir + "/poses.json", JSON.stringify(results, null, 1));
  }
  assert.deepEqual(errors, []);
  for (const { entry, a, b, d, first, stable } of results) {
    assert.equal(a.mode, "story");
    assert.equal(b.mode, "orbit");
    for (const pose of [b, d]) {
      assert.deepEqual(pose.eye, a.eye, String(entry));
      assert.equal(pose.fov, a.fov);
      assert.deepEqual(pose.assets, a.assets);
      assert.equal(pose.w, a.w);
      assert.equal(pose.h, a.h);
    }
    assert.equal(first.changed + stable.changed, 0, String(entry));
  }
} finally {
  await b.close();
}
