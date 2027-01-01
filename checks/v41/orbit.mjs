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
  const p = await b.newPage({ viewport: { width, height } });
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
  if (path === "wheel") {
    await p.mouse.wheel(0, 120);
    await p.waitForFunction(() => !review().cover);
    // A seek updates the clock before the first submitted destination
    // frame. Wait for the actual sorted scene, including its new banks.
    const start = await p.evaluate(() => review().frames);
    await p.waitForFunction((n) => review().frames >= n + 6, start);
    await settle();
  }
  const shots = [];
  async function shot(name, dx = 0, dy = 0, trigger = false) {
    const { data, ...state } = await p.evaluate(
      async ({ dx, dy, trigger }) => {
        const c = document.querySelector("#land");
        const frame = review().frames;
        if (trigger)
          for (const x of trigger === "hand" ? [4, 0] : [dx])
            c.dispatchEvent(
              new PointerEvent("pointermove", {
                pointerId: 1,
                buttons: 1,
                pointerType: "mouse",
                bubbles: true,
                clientX: innerWidth / 2 + x,
                clientY: innerHeight / 2 + dy,
              }),
            );
        do {
          await new Promise(requestAnimationFrame);
        } while (review().frames === frame);
        const { mode, cover, eye, yaw, fov, frames, span, missing, detail } =
          review();
        return {
          mode,
          cover,
          eye,
          yaw,
          fov,
          frames,
          span,
          missing,
          detail,
          size: [c.width, c.height],
          data: c.toDataURL("image/jpeg", 0.98).split(",")[1],
        };
      },
      { dx, dy, trigger },
    );
    fs.writeFileSync(dir + "/" + name + ".jpg", Buffer.from(data, "base64"));
    shots.push({ name, ...state });
    console.log(
      name,
      state.mode,
      state.fov.toFixed(3),
      state.yaw.toFixed(3),
      state.missing,
    );
  }
  await p.screenshot({ path: dir + "/ui.jpg", quality: 94 });
  await shot("first");
  await p.mouse.down();
  await shot("hand", 0, 0, "hand");
  await p.mouse.move(width / 2 + 5, height / 2 + 1);
  await shot("drag");
  const scale = (Math.min(width * 1.2, height * 1.55) * Math.PI) / (180 * 5.4);
  for (let angle of path === "wheel" || path.startsWith("t")
    ? [6, 30, 0]
    : [
        3, 6, 10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300,
        330, 350, 360,
      ]) {
    await shot("a" + angle, angle * scale, 0, true);
  }
  await p.mouse.up();
  await settle();
  await shot("end");
  fs.writeFileSync(dir + "/poses.json", JSON.stringify(shots, null, 1));
  assert.deepEqual(errors, []);
  const first = shots[0],
    handoff = shots[1];
  assert.equal(first.mode, "story");
  assert.equal(handoff.mode, "orbit");
  assert.deepEqual(handoff.eye, first.eye);
  assert(
    shots.every(
      (s) =>
        s.fov === first.fov &&
        s.size[0] === first.size[0] &&
        s.size[1] === first.size[1],
    ),
  );
  assert(
    Math.abs(shots.at(-1).yaw - first.yaw + (path ? 0 : Math.PI * 2)) < 1e-5,
  );
} finally {
  await b.close();
}
