import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const out = "checks/v43/standalone/";
fs.mkdirSync(out, { recursive: true });
const server = await preview({
  configFile: false,
  build: { outDir: "dist-valley" },
  preview: { host: "127.0.0.1", port: 5280, strictPort: true },
  logLevel: "error",
});
const url = "http://127.0.0.1:5280/index.html";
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
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text().slice(0, 300));
  });
  await p.goto(url + "?review");
  await p.waitForFunction(() => window.ready, null, { timeout: 65000 });
  const tilt = await p.evaluate(() => review().tilt);
  const anchors = await p.evaluate(() =>
    [
      [0.67, 0.226],
      [0.558, 0.482],
      [0.496, 0.71],
    ].map(([x, y]) => probe(x, y)),
  );
  assert(anchors.every(Boolean));
  const captures = new Set([
    1,
    3,
    6,
    354,
    357,
    359,
    ...Array.from({ length: 24 }, (_, i) => i * 15),
  ]);
  const log = [];
  async function turn(y, t = tilt) {
    const record = await p.evaluate(
      ({ y, t, anchors }) => {
        frame(y, t, 696);
        return {
          pose: review(),
          samples: anchors.map((o) => observe(o.point)),
        };
      },
      { y, t, anchors: Math.abs(y - 180) >= 174 ? anchors : [] },
    );
    assert.deepEqual(record.pose.size, [1440, 900]);
    assert(Math.abs(record.pose.yaw - y) < 0.0001);
    log.push(record);
    if (captures.has(y) || t !== tilt)
      await p.screenshot({
        path: out + "yaw" + y + (t === tilt ? "" : "-" + t) + ".jpg",
        quality: 95,
      });
  }
  for (let i = 0; i <= 360; i++) await turn(i);
  await turn(45, 70);
  await turn(90, 10);
  const deltas = anchors.map((o, i) =>
    Math.max(
      ...log.slice(0, 361).flatMap(({ samples }, j) => {
        if (!samples.length) return [];
        assert(samples[i]);
        return samples[i].rgb.map((v, k) =>
          Math.abs(v - log[0].samples[i].rgb[k]),
        );
      }),
    ),
  );
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "orbit.json",
    JSON.stringify({ anchors, deltas, log }, null, 2),
  );
  console.log({ images: captures.size + 2, steps: log.length, deltas, errors });
  await b.close();
  if (!process.argv.includes("--angles-only")) {
    const child = await import("node:child_process");
    await new Promise((resolve, reject) => {
      const proc = child.spawn(
        process.execPath,
        ["checks/v43/review.mjs", url, "standalone"],
        { stdio: "inherit" },
      );
      proc.on("error", reject);
      proc.on("exit", (code) =>
        code ? reject(Error("Review failed " + code)) : resolve(),
      );
    });
  }
} finally {
  await b.close();
  await server.close();
}
