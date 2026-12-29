import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], flight: [] };
const save = async (p, id) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: "checks/summits/" + id + ".jpg", quality: 94 });
};
try {
  const items = JSON.parse(
    fs.readFileSync("public/register/items.json"),
  ).items.filter((o) => o.type === "M");
  const check = new Set();
  for (const o of items) {
    for (const angle of ["front", "back", "source"]) {
      const f = fs.readFileSync(
        "public/register/peaks/" + o.id + "-" + angle + ".webp",
      );
      assert.equal(f.subarray(8, 12).toString(), "WEBP");
      check.add(f.toString("base64"));
    }
  }
  report.thumbs = check.size;
  assert.equal(check.size, 384);
  for (const mobile of [false, true]) {
    const p = await b.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1440, height: 920 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
    });
    await p.goto(base + "mountains.html");
    await p.waitForSelector("article");
    assert.equal(await p.locator("article").count(), 128);
    await save(p, mobile ? "mobile-index" : "index");
    await p.getByRole("button", { name: "云起千峰" }).click();
    await p.locator("#query").fill("M0801");
    await p.waitForSelector("#M-0801");
    assert.equal(await p.locator("article:visible").count(), 1);
    await p.locator("#M-0801 .images a").nth(2).click();
    await p.waitForFunction(
      () => document.querySelector("#solo").dataset.loaded === "M-0801",
    );
    await p.waitForFunction(
      () =>
        document
          .querySelector("[data-view=back]")
          .getAttribute("aria-pressed") === "true",
    );
    await save(p, mobile ? "mobile-back" : "gallery-back");
    assert.equal(await p.locator(".row").count(), 128);
    await p.locator("[data-view=side]").click();
    await p.locator("[data-view=front]").click();
    await p.locator("#next").click();
    await p.waitForFunction(
      () =>
        document.querySelector("#solo").dataset.loaded ===
        document.querySelector("#code").textContent,
    );
    await p.locator("#prev").click();
    await p.waitForFunction(
      () => document.querySelector("#solo").dataset.loaded === "M-0801",
    );
    await p.locator("#mountainFlight").click();
    await p.waitForSelector("#loading", { state: "hidden" });
    await save(p, mobile ? "mobile-fly" : "entry");
    assert(
      await p.locator("body").evaluate((e) => e.classList.contains("flying")),
    );
    if (mobile) assert(await p.locator("#pad").isVisible());
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1024, height: 648 } });
  p.on("pageerror", (e) => report.errors.push(e.message));
  for (const id of [
    "M-0101",
    "M-0305",
    "M-0506",
    "M-0801",
    "M-0901",
    "M-1201",
  ]) {
    await p.goto(base + "?review&item=" + id + "&view=fly&angle=close");
    await p.waitForSelector("#loading", { state: "hidden" });
    await p.waitForFunction(() => window.review().missing === 0);
    await p.keyboard.down("w");
    let min = Infinity;
    for (let i = 0; i < 9; i++) {
      await p.waitForTimeout(80);
      const s = await p.evaluate(() => window.review());
      assert(s.assets.includes("peak" + id.slice(2)));
      assert(!s.assets.includes("ridge" + id.slice(2)));
      min = Math.min(min, s.eye[1] - s.surface);
    }
    await p.keyboard.up("w");
    console.log("clearance", id, +min.toFixed(2));
    assert(min >= 3.59);
    report.flight.push([id, min]);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await b.close();
  console.log(report);
  fs.writeFileSync(
    "checks/mountain-views.json",
    JSON.stringify(report, null, 2),
  );
}
