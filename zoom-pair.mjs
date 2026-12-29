// Wait for the asynchronous Spark depth sort before recording a pair.
import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import fs from "node:fs";
const target = JSON.parse(fs.readFileSync("peaks.json"))["0803"].crest;
const root = "checks/v11/";
const opts = {
  build: { outDir: "checks/base10/site" },
  preview: { strictPort: true, port: 4298, host: "127.0.0.1" },
  logLevel: "warn",
};
const server = process.argv[2] ? null : await preview(opts);
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { passed: false, errors: [] };
try {
  for (const [name, url] of [
    ["before", process.argv[2] || "http://127.0.0.1:4298/"],
    ["after", process.argv[3] || "http://127.0.0.1:4190/"],
  ]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    await p.goto(url + "?review&focus=peak");
    const ready = async () => {
      await p.waitForFunction(() => window.review && !window.review().missing);
      await p.waitForTimeout(2200);
      await p.evaluate(async () => {
        for (let n = 0; n < 12; n++) await new Promise(requestAnimationFrame);
      });
    };
    await ready();
    await p.keyboard.press("h");
    const pose = [...target, (249 * 390) / 844 / 1.42, 172, 24];
    await p.evaluate((a) => window.aim(a), pose);
    await p.waitForFunction(() => Math.abs(window.review().span - 249) < 0.001);
    const rows = (report[name] = []);
    for (const i of [0, 1]) {
      if (i) await p.mouse.wheel(0, -8);
      await ready();
      const s = await p.evaluate(() => window.review());
      const active = (s.rendered || s.assets).filter((k) =>
        /^(peak|ridge)0803/.test(k),
      );
      console.log(name, i, s.span, s.eye, active);
      rows.push({ span: s.span, eye: s.eye, target: s.target, active });
      await p.screenshot({
        path: root + name + "/settled-" + i + ".jpg",
        quality: 98,
      });
      assert.deepEqual(active, [
        name === "before" && i === 1 ? "ridge0803" : "peak0803",
      ]);
    }
    await p.close();
  }
  for (const i of [0, 1]) {
    const a = report.before[i],
      b = report.after[i];
    assert(a.eye.every((v, j) => Math.abs(v - b.eye[j]) < 1e-8));
    assert(Math.abs(a.span - b.span) < 1e-8);
    assert.deepEqual(a.target, b.target);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await b.close();
  server?.httpServer.close();
  fs.writeFileSync(root + "pair.json", JSON.stringify(report, null, 1));
}
