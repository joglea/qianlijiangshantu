import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const dir = "checks/v13/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const records = [],
  errors = [];
try {
  for (const id of ["P-0601", "T-0302-34", "B-0503", "H-0880-01"]) {
    const p = await b.newPage({ viewport: { width: 1080, height: 720 } });
    p.on("console", (e) => {
      if (e.type() === "error") {
        errors.push(e.text().slice(0, 800));
        console.log(errors.at(-1));
      }
    });
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    await p.goto(
      "http://127.0.0.1:4190/?review&view=fly&angle=close&item=" + id,
    );
    await p.waitForFunction(() => window.review && !window.review().missing);
    await p.waitForSelector("#loading", { state: "hidden" });
    await p.keyboard.press("h");
    await p.waitForTimeout(700);
    const measure = async (k) => {
      const s = await p.evaluate(() => window.review());
      console.log(id, k, s.motion);
      const buf = await p.screenshot({
        path: dir + id + "-" + k + ".jpg",
        quality: 95,
      });
      return [s, await sharp(buf).removeAlpha().raw().toBuffer()];
    };
    const [s, b0] = await measure("one");
    await p.waitForTimeout(1200);
    const [e, b1] = await measure("two");
    assert(
      s.motion.ranges > 0 &&
        s.motion.gain === 1 &&
        s.motion.time !== e.motion.time,
    );
    assert.deepEqual(s.eye, e.eye);
    await p.keyboard.press("m");
    await p.waitForTimeout(600);
    const [x, b2] = await measure("stop");
    await p.waitForTimeout(650);
    const [y, b3] = await measure("stay");
    assert.equal(x.motion.gain, 0);
    assert.equal(x.motion.time, y.motion.time);
    let dif = 0,
      hold = 0;
    for (let i = 0; i < b1.length; i++) {
      dif += Math.abs(b0[i] - b1[i]);
      hold += Math.abs(b2[i] - b3[i]);
    }
    console.log(id, dif / b1.length, hold / b1.length);
    records.push({
      id,
      diff: dif / b1.length,
      still: hold / b1.length,
      start: s.motion,
      end: e.motion,
    });
    if (id[0] !== "H") assert(dif > hold + 50000);
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  fs.writeFileSync(
    dir + "motion-test.json",
    JSON.stringify(
      { records, errors, passed: records.length === 4 && !errors.length },
      null,
      1,
    ),
  );
  await b.close();
}
