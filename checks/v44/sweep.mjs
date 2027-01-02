// Inspect every numbered crest in the shared scene and in isolation.
import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const [
  url = "http://127.0.0.1:4188/scroll.html",
  tag = "sweep",
  samples = "128",
] = process.argv.slice(2);
const root = "checks/v44/" + tag + "/";
fs.mkdirSync(root, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const log = [],
  errors = [];
try {
  const p = await b.newPage({ viewport: { width: 960, height: 576 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 400));
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(url + "?review", { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  const ids = await p.evaluate(() => window.peakIds);
  assert.equal(ids.length, 128);
  for (const id of ids.slice(0, +samples)) {
    const data = await p.evaluate((id) => {
      const canvas = document.querySelector("canvas"),
        test = document.createElement("canvas");
      test.width = 320;
      test.height = 192;
      const ctx = test.getContext("2d", { willReadFrequently: true });
      const out = [];
      for (const [yaw, solo, near] of [
        [0, false, false],
        [180, false, false],
        [0, true, false],
        [90, true, false],
        [180, true, false],
        [270, true, false],
        [180, true, true],
      ]) {
        const state = window.inspectPose(
          id,
          yaw,
          near ? 21 : 25,
          near ? 8.55 : undefined,
          solo,
        );
        ctx.drawImage(canvas, 0, 0, 320, 192);
        const img = ctx.getImageData(0, 0, 320, 192).data;
        let detail = 0,
          count = 0,
          lo = 255,
          hi = 0;
        for (let i = 4; i < img.length; i += 4) {
          lo = Math.min(lo, img[i + 1]);
          hi = Math.max(hi, img[i + 1]);
          if (i % 1280 !== 0) {
            detail += Math.abs(img[i + 1] - img[i - 3]);
            count++;
          }
        }
        out.push({
          id,
          yaw,
          solo,
          near,
          span: state.span,
          isolated: state.isolated,
          size: state.size,
          eye: state.eye,
          range: hi - lo,
          detail: detail / count,
          image: test.toDataURL("image/jpeg", 0.94),
        });
      }
      return out;
    }, id);
    for (const { image, ...item } of data) {
      const key =
        id +
        "-" +
        (item.solo ? "solo" : "scene") +
        "-" +
        item.yaw +
        (item.near ? "-close" : "");
      fs.writeFileSync(
        root + key + ".jpg",
        Buffer.from(image.split(",")[1], "base64"),
      );
      assert.deepEqual(item.size, [960, 576]);
      assert.equal(item.solo, item.isolated);
      assert(item.eye.every(Number.isFinite));
      log.push(item);
    }
    if (log.length % 224 === 0) console.log("checked", log.length / 7, "peaks");
  }
  const alerts = log.filter((o) => o.range < 23 || o.detail < 1.35);
  console.log({
    frames: log.length,
    alerts: alerts.length,
    errors: errors.length,
    min: Math.min(...log.map((i) => i.range)),
  });
  console.log(alerts.slice(0, 4));
  assert.deepEqual(errors, []);
} finally {
  fs.writeFileSync(
    root + "sweep.json",
    JSON.stringify({ log, errors }, null, 2),
  );
  await b.close();
}
