import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const all = Object.keys(JSON.parse(fs.readFileSync("peaks.json"))).sort();
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
const out = { errors: [], records: {}, passed: false };
const file = "checks/v28/" + (ids === all ? "full" : "sample") + ".json";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const p = await browser.newPage({
    viewport: { width: 820, height: 640 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => out.errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") out.errors.push(e.text().slice(0, 500));
  });
  await p.goto(base + "forms.html?angle=front#M-" + ids[0]);
  await p.waitForSelector("#solo");
  await p.addStyleTag({
    content:
      "#solo{position:fixed!important;inset:0 auto auto 0!important;width:360px!important;height:240px!important;z-index:100!important;}",
  });
  for (const id of ids) {
    const key = "M-" + id;
    await p.evaluate((k) => (location.hash = k), key);
    await p.waitForFunction(
      (k) => document.querySelector("#solo").dataset.loaded === k,
      key,
    );
    const rows = await p.evaluate(async () => {
      const c = document.querySelector("#solo"),
        d = c.dataset;
      const b = document.createElement("canvas"),
        ctx = b.getContext("2d", { willReadFrequently: true });
      b.width = 180;
      b.height = 120;
      const next = () => new Promise(requestAnimationFrame);
      const read = () => {
        ctx.drawImage(c, 0, 0, b.width, b.height);
        const a = ctx.getImageData(0, 0, b.width, b.height).data;
        let edge = 0,
          mean = 0;
        for (let i = 4 * (b.width + 1) + 1; i < a.length; i += 4) {
          edge +=
            Math.abs(a[i] - a[i - 4]) + Math.abs(a[i] - a[i - b.width * 4]);
          mean += a[i];
        }
        return {
          w: c.width,
          h: c.height,
          mean: +(mean / (b.width * b.height)).toFixed(3),
          edge: +(edge / (b.width * b.height)).toFixed(3),
          cells: +d.rockCount,
        };
      };
      const wait = async () => {
        const t = performance.now();
        do {
          await next();
          if (performance.now() - t > 18000)
            throw Error(d.loaded + " did not settle");
        } while (d.rockPending !== "0" || d.viewPending !== "0");
      };
      const rows = {};
      for (const angle of ["front", "side", "back", "brush"]) {
        document.querySelector('[data-view="' + angle + '"]').click();
        await wait();
        rows[angle] = read();
      }
      let step = 0;
      for (const z of [4, 9, 13]) {
        while (step < z) {
          document.getElementById("in").click();
          step++;
        }
        await next();
        const live = read();
        await wait();
        await next();
        const rest = read();
        rows[z] = {
          ...rest,
          now: live.edge,
          pair: rest.edge ? live.edge / rest.edge : 0,
        };
      }
      return rows;
    });
    out.records[key] = rows;
    if (
      !Object.values(rows).every(
        (r) =>
          r.w === rows.front.w &&
          r.h === rows.front.h &&
          r.mean > 0 &&
          r.edge > 0,
      )
    )
      out.errors.push(key + " empty or resized");
    fs.writeFileSync(file, JSON.stringify(out));
    if (Object.keys(out.records).length % 8 === 0)
      console.log(key, Object.keys(out.records).length, out.errors.length);
  }
  assert.deepEqual(out.errors, []);
  assert.equal(Object.keys(out.records).length, ids.length);
  out.passed = true;
} finally {
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  await browser.close();
}
