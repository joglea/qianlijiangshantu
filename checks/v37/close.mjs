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

    const cameras = [
      ["ridgeA", 5286, 114, 281, 58, 180, 20],
      ["ridgeB", 5233, 165, 119, 63, 177, 21],
      ["cutA", 5400, 40, -167, 60, 180, 18],
      ["cutB", 5360, 76, -180, 72, 175, 19],
      ["cutC", 5570, 43, -151, 45, 180, 16],
      ["cutD", 5401, 40, -167, 21, 175, 22],
    ];
    for (const [name, ...coords] of cameras) {
      await p.evaluate((pose) => window.aim(pose), [...coords, 2]);
      await p.waitForTimeout(420);
      await settle();
      const result = await p.evaluate(async () => {
        const f = review().frames;
        while (
          review().frames - f < 6 ||
          review().rockPending ||
          review().missing ||
          review().finePending
        )
          await new Promise(requestAnimationFrame);
        const { span, eye, frames } = review();
        return { img: document.getElementById("land").toDataURL(), span, eye };
      });
      const { img, ...pose } = result;
      fs.writeFileSync(
        dir + name + ".png",
        Buffer.from(img.split(",")[1], "base64"),
      );
      fs.writeFileSync(dir + name + ".json", JSON.stringify(pose));
      console.log(stage, name, ...pose.eye.map(Math.round));
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
