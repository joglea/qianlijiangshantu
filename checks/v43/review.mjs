import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const [url = "http://127.0.0.1:4188/valley.html", name = "release"] =
  process.argv.slice(2);
const full = process.argv.includes("--full");
const dir = (full ? "checks/v44/" : "checks/v43/") + name + "/";
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
import { checkScroll } from "../v44/scroll.mjs";
const errors = [],
  shots = [],
  log = [];
try {
  for (const mobile of [false, true]) {
    const viewport = mobile
      ? { width: 390, height: 795 }
      : { width: 1440, height: 900 };
    const ratio = mobile ? 2 : 1;
    const size = [viewport.width * ratio, viewport.height * ratio];
    const p = await browser.newPage({
      viewport,
      deviceScaleFactor: ratio,
      isMobile: mobile,
      hasTouch: mobile,
    });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 400));
    });
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url() + r.status());
    });
    await p.goto(url + "?review&ui" + (mobile ? "&at=M-0906" : ""), {
      waitUntil: "domcontentloaded",
    });
    await p.waitForFunction(() => window.ready, null, { timeout: 80000 });
    const state = async () => {
      let s = await p.evaluate(() => review());
      assert.deepEqual(s.size, size);
      assert.equal(s.peaks, full ? 128 : 18);
      assert(s.eye.every(Number.isFinite));
      log.push(s);
      return s;
    };
    const click = async (id) => p.locator("#" + id)[mobile ? "tap" : "click"]();
    const frame = async () =>
      p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
    const capture = async (k, ui = false) => {
      await frame();
      const path = dir + k + ".jpg";
      if (ui) await p.screenshot({ path, quality: 95 });
      else {
        const uri = await p.evaluate(() =>
          document.querySelector("canvas").toDataURL("image/jpeg", 0.965),
        );
        fs.writeFileSync(path, Buffer.from(uri.split(",")[1], "base64"));
      }
      const samples = await sharp(path)
        .resize(220, 140)
        .greyscale()
        .raw()
        .toBuffer();
      let min = 255,
        max = 0;
      for (let y = 0; y < samples.length; y++) {
        min = Math.min(min, samples[y]);
        max = Math.max(max, samples[y]);
      }
      assert(max - min > 18, k + " blank");
      shots.push([k, (await state()).span]);
    };
    const select = async (key) => {
      await click("goto");
      if (full) await p.locator("#find").fill(key);
      await p.locator('[data-id="' + key + '"]')[mobile ? "tap" : "click"]();
      await frame();
    };
    if (mobile) {
      assert.equal((await state()).place, "水畔小山");
      await capture("phone-detail", true);
      await click("reset");
      await capture("phone", true);
      const c = await p.context().newCDPSession(p);
      const touch = (type, pairs) =>
        c.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: pairs.map(([x, y], id) => ({ x, y, id })),
        });
      await touch("touchStart", [
        [120, 331],
        [270, 331],
      ]);
      await touch("touchMove", [
        [75, 331],
        [320, 331],
      ]);
      await touch("touchEnd", []);
      await frame();
      assert((await state()).span < 695);
      await select("Q-0801");
      await click("fly");
      await p.waitForTimeout(950);
      await capture("phone-flight", true);
      const box = await p.locator('[data-key="e"]').boundingBox();
      assert(box);
      const old = (await state()).eye;
      await touch("touchStart", [[box.x + 14, box.y + 14]]);
      await p.waitForTimeout(450);
      await touch("touchEnd", []);
      assert((await state()).eye[1] > old[1]);
      await click("orbit");
      await click("help");
      await click("cancel");
      await p.close();
      continue;
    }
    await capture("home", true);
    await click("flow");
    assert(!(await state()).motion);
    if (full)
      await checkScroll(p, { capture, click, state, select, frame, dir });
    const image = () =>
      p.evaluate(() => document.querySelector("canvas").toDataURL());
    const base = await image();
    await click("compare");
    assert((await state()).proof);
    await capture("split", true);
    await p.locator("#split").fill("1000");
    await capture("source", true);
    await click("exit");
    await frame();
    const restored = await image();
    if (base !== restored) {
      for (const [id, data] of [
        ["before", base],
        ["after", restored],
      ])
        fs.writeFileSync(
          dir + id + ".png",
          Buffer.from(data.split(",")[1], "base64"),
        );
    }
    assert(base === restored, "compare changed view");
    await click("hide");
    await click("show");
    await click("help");
    await click("cancel");
    await p.mouse.move(740, 390);
    await p.mouse.down();
    await p.mouse.move(720, 390, { steps: 4 });
    await frame();
    const yaw = (await state()).yaw;
    assert(yaw > 1 && yaw < 7);
    const moving = await image();
    await p.mouse.up();
    await p.waitForTimeout(340);
    assert(moving === (await image()), "change on pointer release");
    await click("reset");
    await frame();
    assert(base === (await image()), "reset mismatch");
    await p.mouse.move(730, 370);
    await p.mouse.dblclick(730, 370);
    await frame();
    assert.equal((await state()).place, "山石近观");
    await click("reset");
    for (const key of [
      "M-0801",
      "M-0802",
      "M-0803",
      "H-0806",
      "V-0801",
      "Q-0801",
      "L-0801",
      "rear",
      "sky",
      "M-0906",
    ]) {
      await select(key);
      await capture(key);
    }
    const trial = await image();
    const initialSpan = (await state()).span;
    const tick = -(Math.log(initialSpan / 8.55) / 10) / 0.00166;
    for (let i = 1; i <= 10; i++) {
      await p.mouse.wheel(0, tick);
      await capture("zoom" + i);
    }
    const close = await state();
    assert(Math.abs(close.span - 8.55) < 0.01, close.span + " wrong zoom");
    const detailed = await image();
    await p.waitForTimeout(310);
    assert(detailed === (await image()), "idle zoom mismatch");
    for (let i = 0; i < 10; i++) {
      await p.mouse.wheel(0, -tick);
      await frame();
    }
    assert(Math.abs((await state()).span - initialSpan) < 0.01);
    assert(trial === (await image()), "zoom roundtrip mismatch");
    await click("fly");
    await p.waitForTimeout(1000);
    let first = await state();
    assert(first.flight);
    await p.keyboard.down("w");
    await p.waitForTimeout(420);
    await p.keyboard.up("w");
    await frame();
    let last = await state();
    assert(Math.hypot(...last.eye.map((v, i) => v - first.eye[i])) > 1);
    await click("orbit");
    await frame();
    assert(!(await state()).flight);
    await click("fly");
    await p.keyboard.down("e");
    await p.waitForTimeout(265);
    await p.keyboard.up("e");
    await click("orbit");
    await frame();
    assert(!(await state()).flight);
    await click("reset");
    await click("play");
    await p.waitForTimeout(540);
    assert((await state()).time > 0);
    await click("play");
    const seek = (t) => p.locator("#seek").fill(String(t));
    await seek(14);
    await click("rev");
    await p.waitForTimeout(555);
    let reverse = await state();
    assert(reverse.time < 14 && reverse.run === -1);
    await click("play");
    for (let t = 0; t <= 30; t += 1) {
      await seek(t);
      await capture("tour" + t);
    }
    await p.locator("#seek").hover();
    await p.mouse.wheel(0, -120);
    await frame();
    assert((await state()).time < 30);
    await select("V-0801");
    await click("flow");
    await frame();
    const live = await image();
    await p.waitForTimeout(480);
    assert(live !== (await image()));
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log({
    shots: shots.length,
    states: log.length,
    sizes: [...new Set(log.map((o) => o.size.join("x")))],
    trees: log[0].trees,
    houses: log[0].houses,
    minSpan: Math.min(...log.map((o) => o.span)),
    errors,
  });
} finally {
  fs.writeFileSync(
    dir + "review.json",
    JSON.stringify({ shots, log, errors }, null, 2),
  );
  if (errors.length) console.error(errors.slice(0, 4));
  await browser.close();
}
