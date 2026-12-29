import fs from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import sharp from "sharp";
const root = "checks/v21/";
const old = process.argv.includes("--before");
const prefix = old ? "old" : "new";
const base = "http://127.0.0.1:4190/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await b.newPage({
  viewport: { width: 820, height: 540 },
  reducedMotion: "reduce",
});
const errors = [],
  samples = [],
  margins = [];
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text().slice(0, 210));
});
p.on("pageerror", (e) => errors.push(e.message));
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
if (old && ref) {
  await p.route(base + "?review&focus=peak", (r) =>
    r.fulfill({ path: ref + "/index.html" }),
  );
  await p.route(/\/assets\/[\w.\-]+\.(js|css)$/, (r) =>
    r.fulfill({ path: ref + new URL(r.request().url()).pathname }),
  );
}
await p.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype;
  const get = gl.getUniformLocation,
    set = gl.uniform1f;
  const locs = new WeakMap();
  window.ink = {};
  gl.getUniformLocation = function (program, name) {
    const loc = get.call(this, program, name);
    if (loc && ["reverseGain", "banks", "away", "depthWash"].includes(name))
      locs.set(loc, name);
    return loc;
  };
  gl.uniform1f = function (location, value) {
    if (locs.has(location)) window.ink[locs.get(location)] = value;
    return set.call(this, location, value);
  };
});
const ready = async () => {
  await p.evaluate(async () => {
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
  });
  await p.waitForFunction(
    () =>
      window.review && !window.review().finePending && !window.review().missing,
    null,
    { timeout: 45000 },
  );
  await p.waitForTimeout(540);
};
const save = async (name) =>
  p.screenshot({ path: root + prefix + "-" + name + ".jpg", quality: 95 });
try {
  await p.goto(base + "?review&focus=peak");
  await ready();
  await p.keyboard.press("h");
  await p.evaluate(() => window.aim([5812, 112, 18, 218, 0, 24, 2.6]));
  await ready();
  let prev = 0;
  for (const angle of [0, 13, 25, 38, 52, 66, 96, 150, 180, 240, 310, 360]) {
    const delta = ((((angle - prev) * Math.PI) / 180) * 540 * 1.55) / 5.4;
    if (delta) {
      await p.mouse.move(560, 272);
      await p.mouse.down();
      await p.mouse.move(560 - delta, 272, { steps: 5 });
      await p.mouse.up();
    }
    await ready();
    const sample = await p.evaluate(() => ({
      yaw: (window.review().yaw * 180) / Math.PI,
      ink: window.ink,
      target: window.review().target,
      eye: window.review().eye,
    }));
    samples.push(sample);
    await save("turn" + angle);
    assert(Math.abs(sample.yaw - angle) < 2);
    prev = angle;
  }
  for (const [name, x] of [
    ["left", 682],
    ["right", 14244],
  ]) {
    await p.evaluate((x) => window.aim([x, 91, -68, 640, 0, 23.9, 12]), x);
    await ready();
    const data = await save(name);
    const zone = await sharp(data)
      .extract({ left: x === 682 ? 4 : 530, top: 88, width: 286, height: 391 })
      .png()
      .toBuffer();
    // Remove the vertical parchment gradient by looking along each row.
    const ink = await sharp(zone).greyscale().raw().toBuffer();
    let edges = 0;
    for (let i = 8; i < ink.length; i++)
      if (i % 286 >= 8 && Math.abs(ink[i] - ink[i - 8]) > 19) edges++;
    const inner = await sharp(data)
      .extract({
        left: x === 682 ? 420 : 104,
        top: 194,
        width: 296,
        height: 286,
      })
      .greyscale()
      .raw()
      .toBuffer();
    const dark = inner.filter((c) => c < 114).length;
    margins.push({ name, edges, dark });
    assert(dark > 200);
  }
  console.log(
    samples.slice(0, 6).map((s) => [s.yaw.toFixed(1), s.ink]),
    margins,
    errors,
  );
  assert.deepEqual(errors, []);
  if (!old) {
    assert.equal(Object.keys(samples[0].ink).length, 4);
    for (const q of samples) assert.deepEqual(q.ink, samples[0].ink);
    assert(margins.every((q) => q.edges < 10));
  }
  fs.writeFileSync(
    root + prefix + "-orbit.json",
    JSON.stringify({ samples, margins, passed: true }, null, 2),
  );
} finally {
  await b.close();
}
