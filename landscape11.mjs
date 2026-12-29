import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [version = "after", base = "http://127.0.0.1:4190/"] =
  process.argv.slice(2);
const folder = "checks/v11/" + version + "/";
fs.mkdirSync(folder, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { views: {}, errors: [] };
try {
  const p = await b.newPage({
    viewport: { width: 1140, height: 778 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (m) => report.errors.push(m.message));
  p.on("response", (m) => {
    if (!m.ok() && m.status() !== 304) report.errors.push(m.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      report.errors.push(m.text().slice(0, 540));
      console.log(m.text().slice(0, 540));
    }
  });
  const ready = async () => {
    await p.waitForFunction(
      () => window.review && !window.review().missing,
      null,
      { timeout: 40000 },
    );
    await p.evaluate(async () => {
      for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame);
    });
  };
  const shot = async (name) => {
    await ready();
    const s = await p.evaluate(() => window.review());
    const live = s.rendered || s.assets;
    const subset = (type) => live.filter((k) => k.startsWith(type));
    report.views[name] = {
      eye: s.eye,
      target: s.target,
      span: s.span,
      peaks: subset("peak"),
      mist: subset("mist"),
      join: subset("join"),
      count: s.count,
    };
    await p.screenshot({ path: folder + name + ".jpg", quality: 96 });
    console.log(name, subset("join").length, subset("mist").length, s.count);
  };
  for (const x of [
    "peak",
    "side",
    "rock",
    "backrange",
    "ravine",
    "M-0801",
    "M-1106",
    "M-1207",
  ]) {
    await p.goto(
      base +
        "?review&" +
        (x.startsWith("M-")
          ? "item=" + x + "&angle=close&view=fly"
          : "focus=" + x),
    );
    await ready();
    await p.keyboard.press("h");
    await shot(x);
    if (version !== "before" && ["peak", "side", "backrange"].includes(x)) {
      await p.keyboard.press("v");
      await shot(x + "-clear");
      const a = report.views[x],
        d = report.views[x + "-clear"];
      assert(a.mist.length > 0 && a.join.length > 0 && d.mist.length === 0);
      assert.deepEqual(a.eye, d.eye);
      assert.deepEqual(a.peaks, d.peaks);
      await p.keyboard.press("v");
    }
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(folder + "landscape.json", JSON.stringify(report, null, 1));
  await b.close();
}
