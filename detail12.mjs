import { chromium } from "playwright";

import fs from "node:fs";
import assert from "node:assert/strict";
const [version = "after", url = "http://127.0.0.1:4190/", only = "all"] =
  process.argv.slice(2);
const out = "checks/v13/" + version + "/";
fs.mkdirSync(out, { recursive: true });
const report = { views: {}, errors: [], passed: false };
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const desk = { width: 1024, height: 704 };
const expected = JSON.parse(fs.readFileSync("checks/v13/audit.json")).records;
try {
  const p = await b.newPage({ viewport: desk, reducedMotion: "reduce" });
  p.on("pageerror", (e) => report.errors.push(e.message.slice(0, 350)));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text().slice(0, 300));
  });
  async function ready() {
    await p.waitForFunction(
      () =>
        window.review &&
        !window.review().missing &&
        !window.review().finePending,
      null,
      { timeout: 50000 },
    );
    await p.waitForTimeout(620);
    await p.evaluate(async () => {
      for (let i = 0; i < 9; i++) await new Promise(requestAnimationFrame);
    });
  }
  async function photo(name) {
    await ready();
    const s = await p.evaluate(() => window.review());
    if (version === "after") {
      assert.deepEqual(s.failed, []);
      assert.equal(
        s.detail,
        s.sets.reduce((sum, k) => sum + expected[k].count, 0),
        name,
      );
    }
    const view = {
      eye: s.eye,
      target: s.target,
      span: s.span,
      mode: s.mode,
      count: s.count,
      detail: s.detail,
      sets: s.sets,
    };
    report.views[name] = view;
    await p.screenshot({ path: out + name + ".jpg", quality: 98 });
    console.log(name, s.count, s.span.toFixed(2), s.detail, s.sets);
  }
  const open = async (q) => {
    await p.goto(url + "?review&" + q);
    await p.waitForSelector("#loading", { state: "hidden", timeout: 50000 });
    await ready();
    await p.keyboard.press("h");
  };
  const turn = async (x, y, button = "right") => {
    await p.mouse.move(512, 350);
    await p.mouse.down({ button });
    await p.mouse.move(512 + x, 350 + y, { steps: 6 });
    await p.mouse.up({ button });
  };
  const enlarge = async (n) => {
    for (let j = 0; j < n; j++) {
      await p.mouse.wheel(0, -164);
      await p.evaluate(() => new Promise(requestAnimationFrame));
    }
  };
  for (const [key, id, steps, pan, twist] of [
    ["roof", "H-0704-04", 5, 0, 0],
    ["twig", "T-0302-34", 5, 0, 0],
    ["skiff", "B-0503", 5, 0, 0],
    ["crown", "T-0302-34", 5, 165, 0],
    ["awning", "B-0607", 5, 0, 0],
    ["gable", "H-0880", 5, 86, 295],
    ["leaves", "T-0302-62", 5, 134, -288],
    ["stern", "B-0402", 5, 0, 320],
  ]) {
    if (only !== "all" && !only.split(",").includes(key)) continue;
    await open("item=" + id);
    if (twist) await turn(twist, 0, "left");
    if (pan) await turn(0, pan);
    await enlarge(steps);
    await photo(key);
    if (["roof", "twig", "crown", "awning", "skiff"].includes(key)) {
      await enlarge(3);
      await photo(key + "-x");
    }
  }
  for (const name of ["peak", "side", "backrange", "toe", "sole", "rock"]) {
    if (only !== "all" && !only.split(",").includes(name)) continue;
    if (name === "toe" || name === "sole") {
      await open("focus=peak");
      await p.evaluate(
        (n) =>
          window.aim(
            n === "toe"
              ? [5870, 109, -342, 142, 101, 21, 3.2]
              : [5853, 125, -455, 125, 147, 22, 3.2],
          ),
        name,
      );
    } else await open("focus=" + name);
    await photo(name);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(out + "record.json", JSON.stringify(report, null, 1));
  await b.close();
}
