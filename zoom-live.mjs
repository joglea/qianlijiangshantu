import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [ver = "after", url = "http://127.0.0.1:4190/"] = process.argv.slice(2);
const peaks = JSON.parse(fs.readFileSync("peaks.json"));
const root = "checks/v11/" + ver + "/";
fs.mkdirSync(root, { recursive: true });
const errors = [],
  runs = {},
  down = [],
  gaps = [];
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  for (const phone of [true, false]) {
    const viewport = phone
      ? { width: 390, height: 844 }
      : { width: 1120, height: 762 };
    const p = await b.newPage({
      viewport,
      isMobile: phone,
      hasTouch: phone,
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (e) => {
      if (!e.ok() && e.status() != 304) errors.push(e.url());
    });
    const ready = async () => {
      await p.waitForFunction(
        () => window.review && !window.review().missing,
        null,
        { timeout: 45000 },
      );
      await p.evaluate(async () => {
        for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame);
      });
    };
    await p.goto(url + "?review&focus=peak");
    await ready();
    await p.keyboard.press("h");
    const focus = async (target, span, yaw, tilt) => {
      const aspect = viewport.width / viewport.height;
      const param = span / Math.max(1, Math.min(3.45, 1.42 / aspect));
      await p.evaluate((a) => window.aim(a), [...target, param, yaw, tilt]);
      await p.waitForFunction(
        (n) => Math.abs(window.review().span - n) < 0.1,
        span,
      );
      await ready();
    };
    const series = async (key, code, wheels, capture) => {
      const shots = (runs[key] = []);
      for (const [i, delta] of wheels.entries()) {
        if (i) {
          const frames = await p.evaluate(async (delta) => {
            const pre = window.review();
            const a = [];
            dispatchEvent(
              new WheelEvent("wheel", { deltaY: delta, cancelable: true }),
            );
            for (let f = 0; f < 5; f++) {
              await new Promise(requestAnimationFrame);
              const q = window.review();
              a.push({
                span: q.span,
                keys: (q.rendered || q.assets).filter((x) =>
                  /^(peak|ridge)/.test(x),
                ),
              });
            }
            return a;
          }, delta);
          const before = shots.at(-1);
          if (
            before.full &&
            delta < 0 &&
            frames.some((f) => !f.keys.includes("peak" + code))
          )
            gaps.push([key, i]);
          await ready();
        }
        const s = await p.evaluate(() => window.review());
        const peak = (s.rendered || s.assets).filter((x) =>
          /^(peak|ridge)/.test(x),
        );
        const full = peak.includes("peak" + code);
        const record = {
          span: s.span,
          eye: s.eye,
          clearance: s.eye[1] - s.surface,
          full,
          count: s.count,
          peak,
          rank: s.rank,
        };
        if (i && delta < 0 && shots.at(-1).full && !full)
          down.push([key, i, shots.at(-1).span, s.span]);
        shots.push(record);
        if (capture.includes(i))
          await p.screenshot({
            path: root + key + "-" + i + ".jpg",
            quality: 96,
          });
      }
      console.log(
        key,
        shots.map((x) => Math.round(x.span) + (x.full ? "F" : "L")).join(","),
      );
    };
    const prefix = phone ? "phone" : "wide";
    for (const [code, yaw] of [
      ["0802", 0],
      ["0803", 172],
      ["0811", 95],
    ]) {
      await focus(peaks[code].crest, 249, yaw, 24);
      await series(
        prefix + code,
        code,
        [0, -8, -160, -150, 150, 160, 8, -8],
        [0, 1, 3],
      );
    }
    if (!phone) {
      await focus(peaks["0801"].center, 245, 171, 22);
      await series(
        "orbit",
        "0801",
        [
          0, -176, -176, -176, -176, -176, -176, -176, -176, -176, -176, -176,
          176, 176, 176, 176,
        ],
        [0, 2, 4, 6, 8, 11, 15],
      );
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
  if (ver === "after") {
    assert(runs.orbit.every((r) => r.clearance > 0));
    assert.deepEqual(down, []);
    assert.deepEqual(gaps, []);
    assert(Object.values(runs).every((row) => row.every((r) => r.full)));
  }
} finally {
  fs.writeFileSync(
    root + "zoom.json",
    JSON.stringify(
      {
        errors,
        down,
        gaps,
        runs,
        passed: !errors.length && !gaps.length && !down.length,
      },
      null,
      1,
    ),
  );
  await b.close();
}
