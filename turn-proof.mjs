// Generate catalogue thumbnails from live Spark renders; these are never loaded by the 3D scene.
import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import assert from "node:assert/strict";
const old = process.argv[2] === "before";
const ids = process.argv[4]?.split(",");
const url = process.argv[3] || "http://127.0.0.1:4190/";
let peaks = JSON.parse(
  await readFile("public/register/items.json"),
).items.filter((o) => o.type === "M");
assert.equal(peaks.length, 128);
if (ids) peaks = peaks.filter((x) => ids.includes(x.id.slice(2)));
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const dest = old ? "public/register/v8-side/" : "public/register/v9-turn/";
await mkdir(dest, { recursive: true });
const report = { errors: [], views: [] };
try {
  const p = await b.newPage({ viewport: { width: 688, height: 510 } });
  p.on("pageerror", (err) => report.errors.push(err.message));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text().slice(0, 320));
  });
  await p.goto(url + "folio.html?mountains&solo#" + peaks[0].id);
  await p.addStyleTag({
    content:
      "header,aside,#stage > :not(canvas),#overview{display:none !important}main{display:block}.desk{width:688px;height:510px}",
  });
  for (const [idx, o] of peaks.entries()) {
    if (idx) {
      if (ids)
        await p.evaluate(
          (id) => document.getElementById("row-" + id).click(),
          o.id,
        );
      else await p.evaluate(() => document.getElementById("next").click());
    }
    await p.waitForFunction(
      (id) => document.getElementById("solo").dataset.loaded === id,
      o.id,
      { timeout: 18000 },
    );
    assert.equal(
      Number(await p.locator("#solo").getAttribute("data-count")),
      o.model.count,
    );
    const views = [];
    for (const angle of old ? ["side"] : ["side", "back", "front"]) {
      await p.evaluate(async (a) => {
        document.querySelector('[data-view="' + a + '"]').click();
        for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      }, angle);
      const file =
        (!old && !ids && angle !== "side" ? "public/register/peaks/" : dest) +
        o.id +
        "-" +
        angle +
        ".webp";
      const shot = await p.screenshot();
      const image = sharp(shot).resize(400);
      const pixels = await image.clone().greyscale().raw().toBuffer();
      const ink = pixels.filter((v) => v < 137).length;
      if (ink < 220) report.errors.push([o.id, angle, ink]);
      await image.webp({ quality: 93 }).toFile(file);
      views.push({ angle, ink });
    }
    report.views.push({ id: o.id, count: o.model.count, views });
    if (idx % 8 === 7) console.log("rendered", idx + 1);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
  if (!old && !ids)
    await writeFile(
      "checks/summit-proof.json",
      JSON.stringify(report, null, 1),
    );
} finally {
  await writeFile(
    old
      ? "checks/v9/before.json"
      : ids
        ? "checks/v9/sample.json"
        : "checks/v9/turns.json",
    JSON.stringify(report, null, 1),
  );
  await b.close();
}
