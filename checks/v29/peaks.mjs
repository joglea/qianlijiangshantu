import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const all = Object.keys(JSON.parse(fs.readFileSync("peaks.json"))).sort();
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
const out = { errors: [], records: {}, passed: false };
const dir =
  (process.env.QIANLI_CHECK_DIR || "checks/v29/") +
  (process.env.STAGE || "final") +
  "/";
fs.mkdirSync(dir, { recursive: true });
const file = dir + (ids === all ? "full" : "sample") + ".json";
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
const survey = process.env.PIGMENT === "1";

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
  if (ref)
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/forms\.html\?angle=/, (r) =>
      r.fulfill({ path: ref + new URL(r.request().url()).pathname }),
    );
  await p.goto(base + "forms.html?angle=front#M-" + ids[0]);
  await p.waitForSelector("#solo");
  await p.addStyleTag({
    content:
      "#solo{position:fixed!important;inset:0 auto auto 0!important;width:360px!important;height:240px!important;z-index:100!important;}",
  });
  await p.waitForFunction(() => document.querySelector("#solo").width === 569);
  for (const id of ids) {
    const key = "M-" + id;
    await p.evaluate((k) => (location.hash = k), key);
    await p.waitForFunction(
      (k) => document.querySelector("#solo").dataset.loaded === k,
      key,
    );
    const rows = await p.evaluate(
      async ({ capture, survey }) => {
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
          // Same inner survey window in the isolated rear view, away
          // from the title and margins. Compare spread, not saturation.
          const rb = [],
            green = [];
          for (let y = 42; y < 84; y++)
            for (let x = 73; x < 107; x++) {
              const i = (x + y * b.width) * 4;
              rb.push(a[i + 2] - a[i]);
              green.push(a[i + 1] - 0.5 * (a[i] + a[i + 2]));
            }
          const spread = (values) => {
            values.sort((a, b) => a - b);
            return (
              values[Math.floor(0.92 * values.length)] -
              values[Math.floor(0.08 * values.length)]
            );
          };
          return {
            rb: spread(rb),
            green: spread(green),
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
        const rows = { pics: {} };
        const photo = (tag) => {
          if (capture)
            rows.pics[tag] = c.toDataURL("image/jpeg", 0.96).split(",")[1];
        };
        for (const angle of survey
          ? ["front", "back"]
          : ["front", "side", "back", "brush"]) {
          document.querySelector('[data-view="' + angle + '"]').click();
          await wait();
          rows[angle] = read();
          photo(angle);
        }
        if (survey) return rows;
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
          photo(z);
          rows[z] = {
            ...rest,
            now: live.edge,
            pair: rest.edge ? live.edge / rest.edge : 0,
          };
        }
        return rows;
      },
      {
        survey,
        capture:
          ids !== all ||
          [
            "1207",
            "0107",
            "0405",
            "0507",
            "0706",
            "0801",
            "0803",
            "0906",
            "0610",
            "1003",
          ].includes(id),
      },
    );
    for (const [tag, body] of Object.entries(rows.pics))
      fs.writeFileSync(
        dir + id + "-" + tag + ".jpg",
        Buffer.from(body, "base64"),
      );
    delete rows.pics;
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
