// Check a complete orbit of each subject with the actual UI, apply and
// restore the fine layer, and ensure that the camera did not move on toggle.
import fs from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import sharp from "sharp";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const root = "checks/v13/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const results = { errors: [], turns: {}, passed: false };
try {
  const p = await b.newPage({
    viewport: { width: 744, height: 512 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => results.errors.push(e.message));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) results.errors.push(r.url());
  });
  const motion = async () => {
    await p.waitForFunction(
      () =>
        window.review &&
        !window.review().missing &&
        !window.review().finePending,
      null,
      { timeout: 35000 },
    );
    await p.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
    });
    return p.evaluate(() => window.review());
  };
  for (const id of ["H-0704-04", "T-0302-34", "B-0503", "B-0607"]) {
    await p.goto(
      base +
        "?review&item=" +
        id +
        "&study=" +
        (id[0] === "T" ? "crown" : "close"),
    );
    await p.waitForSelector("#loading", { state: "hidden", timeout: 30000 });
    await p.keyboard.press("h");
    const initial = await motion(),
      poses = (results.turns[id] = []);
    for (let j = 0; j <= 8; j++) {
      if (j) {
        await p.mouse.move(262, 255);
        await p.mouse.down();
        await p.mouse.move(
          262 + ((Math.PI / 4) * Math.min(744 * 1.2, 512 * 1.55)) / 5.4,
          255,
        );
        await p.mouse.up();
      }
      const s = await motion();
      assert(s.sets.includes(id) && s.detail > 0);
      assert.deepEqual(s.failed, []);
      assert.deepEqual(initial.target, s.target);
      assert.equal(s.span, initial.span);
      poses.push({
        yaw: s.yaw,
        eye: s.eye,
        span: s.span,
        detail: s.detail,
        sets: s.sets,
      });
      if ([0, 2, 4, 6].includes(j)) {
        await p.waitForTimeout(400);
        const shot = await p.screenshot({
          path: root + "after/" + id + "-turn" + j + ".jpg",
          quality: 95,
        });
        const image = await sharp(shot).stats();
        assert(image.channels[0].stdev > 2, "blank");
      }
    }
    const end = await motion();
    const delta = Math.abs(end.yaw - initial.yaw);
    console.log(id, delta, end.detail);
    assert(Math.abs(delta - 2 * Math.PI) < 0.07);
    await p.keyboard.press("j");
    await p.waitForFunction(() => window.review().detail === 0);
    assert.deepEqual(end.eye, (await motion()).eye);
    await p.keyboard.press("j");
    await p.waitForFunction((k) => window.review().sets.includes(k), id);
    assert.deepEqual(end.eye, (await motion()).eye);
  }
  assert.deepEqual(results.errors, []);
  results.passed = true;
} finally {
  fs.writeFileSync(root + "turn.json", JSON.stringify(results, null, 1));
  await b.close();
}
