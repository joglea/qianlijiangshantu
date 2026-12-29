import { chromium } from "playwright";
import assert from "node:assert/strict";
import sharp from "sharp";
import fs from "node:fs";
const base = "http://127.0.0.1:4190/?review&item=",
  root = (process.env.QIANLI_CHECK_DIR || "checks/v14/") + "water/";
fs.mkdirSync(root, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const out = { errors: [], views: {} };
const p = await b.newPage({
  viewport: { width: 704, height: 480 },
  reducedMotion: "reduce",
});
p.on("pageerror", (e) => out.errors.push(e.message));
p.on("console", (e) => {
  if (e.type() === "error") out.errors.push(e.text().slice(0, 250));
});
const save = () =>
  fs.writeFileSync(root + "data.json", JSON.stringify(out, null, 1));
async function photo(id, t) {
  await p.waitForTimeout(470);
  const s = await p.evaluate(() => window.review());
  const bytes = await p.screenshot({
    path: root + id + "-" + t + ".jpg",
    quality: 94,
  });
  const data = await sharp(bytes)
    .extract({ left: 218, top: 88, width: 268, height: 304 })
    .greyscale()
    .raw()
    .toBuffer();
  return { data, s };
}
const mad = (a, b) =>
  a.data.reduce((sum, v, i) => sum + Math.abs(v - b.data[i]), 0) /
  a.data.length;
try {
  for (const o of JSON.parse(
    fs.readFileSync("public/register/items.json"),
  ).items.filter((o) => o.type === "V" && o.model)) {
    const id = o.id;
    await p.goto(base + id);
    await p.waitForFunction(
      (id) =>
        window.review &&
        !window.review().missing &&
        !window.review().finePending &&
        window.review().subject === id,
      id,
      { timeout: 31000 },
    );
    await p.keyboard.press("h");
    await p.waitForTimeout(580);
    const still = await photo(id, "static");
    await p.keyboard.press("m");
    const a = await photo(id, "a"),
      c = await photo(id, "b");
    await p.keyboard.press("m");
    const stop = await photo(id, "stop");
    const row = {
      motion: mad(a, c),
      reset: mad(still, stop),
      count: o.model.count,
      span: c.s.span,
      eye: c.s.eye,
      clock: [a.s.motion.time, c.s.motion.time],
    };
    out.views[id] = row;
    console.log(id, row.motion, row.reset, row.clock);
    save();
    assert(a.s.motion.gain && c.s.motion.gain && !stop.s.motion.gain);
  }
  assert.deepEqual(out.errors, []);
  assert.equal(Object.keys(out.views).length, 11);
  out.passed = Object.values(out.views).every(
    (q) => q.motion > 0.04 && q.reset < 0.1,
  );
} finally {
  save();
  await b.close();
}
