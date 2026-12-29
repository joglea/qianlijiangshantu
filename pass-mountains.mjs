import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], survey: [] };
const peaks = JSON.parse(fs.readFileSync("peaks.json"));
try {
  for (const phone of [false, true]) {
    const p = await browser.newPage({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1050, height: 740 },
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
    });
    p.on("console", (m) => {
      if (m.type() === "error") report.errors.push(m.text().slice(0, 480));
    });
    const ready = async () => {
      await p.waitForFunction(() => window.review && !window.review().missing);
      await p.waitForTimeout(620);
    };
    const prefix = "checks/v11/" + (phone ? "phone-" : "wide-");
    if (!phone)
      for (const code of ["1106", "1207", "0801", "0301", "0605", "0104"]) {
        await p.goto(base + "?review&view=fly&angle=close&item=M-" + code);
        await ready();
        await p.keyboard.press("h");
        await p.waitForTimeout(140);
        const s = await p.evaluate(() => window.review());
        assert(s.assets.includes("peak" + code) && s.eye[1] > s.surface);
        await p.screenshot({
          path: prefix + "pass-" + code + ".jpg",
          quality: 96,
        });
      }
    await p.goto(base + "?review&focus=peak");
    await ready();
    for (const code of ["0801", "0805", "0901", "1207", "1106"]) {
      const m = peaks[code];
      await p.evaluate(
        (args) => window.aim(args),
        [...m.crest, 20, 177, 28, 1.77],
      );
      await p.waitForFunction(
        (k) => window.review().assets.includes(k) && !window.review().missing,
        m.key,
        { timeout: 24000 },
      );
      await ready();
      const s = await p.evaluate(() => window.review());
      assert(!s.assets.includes("ridge" + code));
      if (code === "0801")
        await p.screenshot({ path: prefix + "approach.jpg", quality: 94 });
      report.survey.push({
        code,
        phone,
        count: m.count,
        models: s.assets.filter((k) => k.startsWith("peak")),
      });
      console.log(phone, code, s.count);
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync("checks/v11/approach.json", JSON.stringify(report, null, 1));
  await browser.close();
}
