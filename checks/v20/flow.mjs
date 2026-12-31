// Render the same pose and clock tick with one layer removed at a time.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const root = process.env.QIANLI_CHECK_DIR || "checks/v20/",
  dir = root + "samples/";
const profiles = JSON.parse(fs.readFileSync("cascade20.json"));
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const list = items
  .filter((t) => t.type === "V" && t.model)
  .sort((a, b) => a.id.localeCompare(b.id));
const out = { views: {}, errors: [], passed: false };
fs.mkdirSync(dir, { recursive: true });
const save = () =>
  fs.writeFileSync(root + "flow.json", JSON.stringify(out, null, 1));
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await b.newPage({
  viewport: { width: 860, height: 620 },
  reducedMotion: "reduce",
});
p.on("pageerror", (e) => out.errors.push(e.message));
p.on("console", (e) => {
  if (e.type() === "error") out.errors.push(e.text().slice(0, 260));
});
p.on("response", (r) => {
  if (!r.ok() && r.status() !== 304) out.errors.push(r.url());
});
const diff = (a, b) => {
  let sum = 0,
    n = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    sum += d;
    if (d >= 3) n++;
  }
  return { mean: +(sum / a.length).toFixed(6), pixels: n };
};
try {
  for (const { id, name } of list) {
    await p.goto("http://127.0.0.1:4190/?review&item=" + id);
    await p.waitForFunction(
      (id) =>
        window.sampleWater &&
        window.review().subject === id &&
        !window.review().missing &&
        !window.review().finePending,
      id,
      { timeout: 45000 },
    );
    await p.keyboard.press("h");
    await p.waitForTimeout(570);
    let moving = false;
    const shot = async (t, mask = 15, tag = "") => {
      await p.evaluate(
        async ([t, mask, moving]) => {
          // GPU backpressure can skip several callbacks. Check actual
          // draws, not elapsed vsyncs, before reading the compositor.
          const first = window.review().frames,
            start = performance.now();
          window.sampleWater(t, mask);
          for (let i = 1; ; i++) {
            await new Promise(requestAnimationFrame);
            const { frames, motion } = window.review();
            if (
              i >= 4 &&
              frames >= first + 3 &&
              motion.gain === Number(moving) &&
              Math.abs(motion.time - t) < 1e-4
            )
              break;
            if (performance.now() - start > 5000)
              throw Error(
                "Water frame not presented " +
                  JSON.stringify({ t, mask, moving, motion, first, frames }),
              );
          }
        },
        [t, mask, moving],
      );
      const bytes = await p.screenshot();
      if (tag)
        await sharp(bytes)
          .jpeg({ quality: 96 })
          .toFile(dir + id + "-" + tag + ".jpg");
      return sharp(bytes)
        .extract({ left: 96, top: 34, width: 668, height: 554 })
        .greyscale()
        .raw()
        .toBuffer();
    };
    const off = await shot(0, 15, "still");
    await p.keyboard.press("m");
    moving = true;
    const tick = 2.15,
      full = await shot(tick, 15, "active");
    const record = (out.views[id] = {
      name,
      stops: profiles[id].stops,
      contacts: profiles[id].pools.length,
    });
    for (const [label, bit] of [
      ["water", 1],
      ["spray", 2],
      ["mist", 4],
      ["waves", 8],
    ]) {
      record[label] = diff(full, await shot(tick, 15 - bit));
    }
    record.advance = diff(full, await shot(tick + 1 / 30));
    record.replay = diff(full, await shot(tick));
    const zero = await shot(0);
    record.loop = diff(zero, await shot(30));
    record.before = diff(zero, await shot(30 - 1 / 30));
    record.after = diff(zero, await shot(1 / 30));
    await p.keyboard.press("m");
    moving = false;
    record.reset = diff(off, await shot(0, 15, "reset"));
    console.log(
      id,
      ...["water", "spray", "mist", "waves", "advance", "replay", "reset"].map(
        (k) => record[k].pixels,
      ),
      record.loop.mean,
    );
    save();
  }
  assert.deepEqual(out.errors, []);
  assert.equal(Object.keys(out.views).length, 11);
  for (const [id, row] of Object.entries(out.views)) {
    for (const k of ["water", "spray", "mist", "waves", "advance"])
      assert(row[k].pixels > 0, id + " " + k);
    assert(row.replay.mean < 0.01 && row.reset.mean < 0.01, id + " still");
    assert(
      row.loop.mean < 0.03 && row.before.mean > 0 && row.after.mean > 0,
      id + " loop",
    );
  }
  out.passed = true;
} finally {
  save();
  await b.close();
}
