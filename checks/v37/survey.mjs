import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const rows = Object.values(
  JSON.parse(fs.readFileSync("foundations.json")),
).flat();
try {
  for (const stage of process.argv.slice(2)) {
    const dir = (process.env.QIANLI_CHECK_DIR || "checks/v37/") + stage + "/";
    fs.mkdirSync(dir, { recursive: true });
    const ref = stage.startsWith("old")
      ? "checks/v37/reference"
      : process.env.QIANLI_REFERENCE_BUNDLE;
    const errors = [];
    const p = await b.newPage({
      viewport: { width: 1100, height: 720 },
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 200));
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
    await p.goto("http://127.0.0.1:4190/?review");
    const settle = () =>
      p.waitForFunction(
        () =>
          window.review &&
          review().frames >= 5 &&
          !review().finePending &&
          !review().missing,
        null,
        { timeout: 60000 },
      );
    await settle();
    await p.keyboard.press("h");
    await p.mouse.move(550, 360);
    await p.mouse.down();
    for (let [id, angle] of [
      ["start", 0],
      ["back", 180],
      ["slant", 138],
      ["west", 90],
      ["east", -70],
      ["tilt", 35],
      ["crest", 166],
      ["back2", 193],
      ["H-0806", 135],
      ["H-0703", 165],
      ["H-0408", 150],
      ["H-0807-01", 159],
      ["H-0805", 145],
    ]) {
      if (id[0] === "H" && process.env.RIDGE_ONLY) break;
      if (id[0] === "H") {
        let [, x, y, z, rx, rz, floor] = rows.find((t) => t[0] === id);
        const height = Math.max(30, rx * 2.7 + 28 + y - floor);
        await p.evaluate(
          (pose) => window.aim(pose),
          [
            x,
            y + 0.23 * rx - 0.23 * (y - floor),
            z,
            height,
            angle,
            11,
            id === "H-0806" ? 0.79 : 1.64,
          ],
        );
      } else if (angle)
        await p.evaluate((deg) => {
          const dx =
            (((deg * Math.PI) / 180) *
              Math.min(innerWidth * 1.2, innerHeight * 1.55)) /
            5.4;
          document.getElementById("land").dispatchEvent(
            new PointerEvent("pointermove", {
              pointerId: 1,
              pointerType: "mouse",
              buttons: 1,
              clientX: 550 + dx,
              clientY: 360,
              bubbles: true,
            }),
          );
        }, angle);
      await p.waitForTimeout(500);
      await settle();
      const src = await p.evaluate(async (home) => {
        const first = review().frames;
        while (review().frames - first < 5)
          await new Promise(requestAnimationFrame);
        return document
          .getElementById("land")
          .toDataURL(home ? "image/png" : "image/jpeg", 0.96);
      }, id === "start");
      fs.writeFileSync(
        dir + id + "-" + angle + (id === "start" ? ".png" : ".jpg"),
        Buffer.from(src.split(",")[1], "base64"),
      );
      console.log(stage, id, angle);
      if (angle === 180 && process.env.BACK_ONLY) break;
      if (process.env.START_ONLY) break;
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
