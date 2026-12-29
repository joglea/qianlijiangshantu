import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { stops, views } from "./stops.js";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const errors = [],
  report = { errors };
const expected = ["pine", "willows", "bridge", "moored", "hamlet", "fisher"];
const url = process.env.TEST_URL || "http://127.0.0.1:4190/";
const state = (p) => p.evaluate(() => window.review());
async function wait(p) {
  await p.waitForTimeout(135);
  await p.waitForFunction(() => !window.review().missing, null, {
    timeout: 12000,
  });
  await p.waitForTimeout(340);
}
async function open(w, h, touch, page) {
  const p = await b.newPage({
    viewport: { width: w, height: h },
    isMobile: touch,
    hasTouch: touch,
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 300));
  });
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url());
  });
  await p.goto(url + "?review&" + page);
  await p.waitForSelector("#loading", { state: "hidden", timeout: 24000 });
  return p;
}
try {
  const p = await open(1152, 720, false, "focus=peak");
  assert.equal((await state(p)).mode, "orbit");
  for (const [n, key] of Object.keys(stops).entries()) {
    await p.locator("#nearby").click();
    await p.locator("#stops button").nth(n).click();
    // The previous scene can still report missing=0 before the first
    // animation frame following navigation. Await the new camera first.
    await p.waitForFunction(
      (x) => {
        const s = window.review();
        return (
          s.mode === "orbit" && Math.abs(s.target[0] - x) < 0.01 && !s.missing
        );
      },
      views[key][0],
      { timeout: 30000 },
    );
    await wait(p);
    const s = await state(p);
    assert(
      s.assets.includes(expected[n]) && s.rendered.includes(expected[n]),
      key + " tile",
    );
    assert(s.assets.some((a) => a.startsWith("rock")));
    assert(
      s.assets
        .filter((a) => a.startsWith("rock"))
        .every((a) => !s.assets.includes(a.replace("rock", "distant"))),
    );
    await p.locator("#fly").click();
    await wait(p);
    const initial = await state(p);
    assert.equal(initial.mode, "fly");
    assert(Math.abs(initial.eye[0] - s.eye[0]) < 0.1, key + " fly x");
    await p.keyboard.down("z");
    await p.keyboard.down("w");
    await p.waitForTimeout(455);
    await p.keyboard.up("w");
    await p.keyboard.up("z");
    const next = await state(p);
    const delta = Math.hypot(...next.eye.map((v, i) => v - initial.eye[i]));
    assert(delta > 0.5 && delta < 9, key + " slow speed " + delta);
    assert(next.eye[1] >= next.surface + 2.2);
    report[key] = {
      splats: s.count,
      displacement: delta,
      entry: initial.eye,
      ground: next.surface,
    };
    if (key === "peak") {
      await p.keyboard.down("Shift");
      await p.keyboard.down("w");
      let minGap = Infinity;
      for (let j = 0; j < 20; j++) {
        await p.waitForTimeout(92);
        const cur = await state(p);
        minGap = Math.min(minGap, cur.eye[1] - cur.surface);
      }
      await p.keyboard.up("w");
      await p.keyboard.up("Shift");
      report.minGap = minGap;
      assert(minGap > 2.15);
    }
    console.log(key, s.count, +delta.toFixed(2));
  }
  await p.close();
  const phone = await open(390, 844, true, "focus=eaves");
  for (const width of [320, 375, 390, 430]) {
    await phone.setViewportSize({ width, height: 844 });
    const positions = await phone.evaluate(() =>
      [...document.querySelectorAll("header button")]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width)
        .map((r) => [r.x, r.right, r.width]),
    );
    assert(
      positions.every(
        ([x, right], j) =>
          x >= 0 && right <= width && (!j || x >= positions[j - 1][1] - 0.5),
      ),
    );
  }
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.locator("#nearby").tap();
  await phone.screenshot({ path: "checks/near-menu.jpg", quality: 95 });
  await phone.locator("#stops button").nth(3).tap();
  await wait(phone);
  assert((await state(phone)).assets.includes("moored"));
  await phone.screenshot({ path: "checks/near-phone.jpg", quality: 94 });
  await phone.locator("#fly").tap();
  await wait(phone);
  assert((await state(phone)).mode === "fly");
  const joy = await phone.locator("#pad").boundingBox();
  assert(joy);
  await phone.close();
  assert.deepEqual(errors, []);
  report.passed = true;
} finally {
  writeFileSync("checks/flight.json", JSON.stringify(report, null, 2));
  await b.close();
}
