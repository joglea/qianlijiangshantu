import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], views: [] };
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const expectCount = items.filter((o) => o.model).length;
const shots = async (p, id) => {
  await p.waitForTimeout(460);
  await p.screenshot({ path: "checks/folio-" + id + ".jpg", quality: 91 });
};
async function page(mobile = false) {
  const p = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1400, height: 872 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.on("pageerror", (e) => report.errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") report.errors.push(e.text().slice(0, 280));
  });
  p.on("response", (r) => {
    if (!r.ok() && r.status() != 304) report.errors.push(r.url());
  });
  p.setDefaultTimeout(16000);
  return p;
}
async function openModel(p, id) {
  await p.locator("#isolated").click();
  await p.waitForFunction(
    (id) => document.querySelector("#solo").dataset.item === id,
    id,
  );
  const n = Number(await p.locator("#solo").getAttribute("data-count"));
  assert.equal(n, items.find((o) => o.id === id).model.count);
  await p.waitForTimeout(550);
  report.views.push([id, n]);
}
try {
  const p = await page();
  await p.goto(base + "folio.html");
  await p.waitForSelector("#row-Q-0401");
  await shots(p, "home");
  assert.equal(await p.locator(".row").count(), items.length);
  await openModel(p, "Q-0401");
  await shots(p, "bridge");
  await p.locator("#spin").click();
  await p.locator("#original").click();
  await p.locator("#mode").selectOption("yes");
  assert.equal(await p.locator(".row").count(), expectCount);
  await p.locator("#category").selectOption("L");
  await p.locator("#row-L-0801").click();
  await shots(p, "mill");
  await openModel(p, "L-0801");
  await shots(p, "wheel");
  await p.locator("#clear").click();
  await p.locator("#search").fill("F0601");
  await p.waitForFunction(
    () => document.querySelector("#solo").dataset.item === "F-0601",
  );
  await shots(p, "net");
  await p.locator("#original").click();
  await p.locator("#search").fill("飞泉上小桥");
  assert.equal(await p.locator("#code").textContent(), "Q-0301");
  await p.locator("#clear").click();
  await p
    .locator("#chapters")
    .getByRole("button", { name: "云起千峰", exact: true })
    .click();
  await p.locator("#category").selectOption("M");
  assert(await p.locator("#isolated").isEnabled());
  await p.locator("#map").click({ position: { x: 37, y: 20 } });
  await p.locator("#reset").click();
  await p.locator("#clear").click();
  await p.locator("#search").fill("B-0402");
  await p.locator("#locate").click();
  await p.waitForSelector("#loading", { state: "hidden" });
  await shots(p, "in-situ");
  await p.locator("#objectLink").click();
  await p.waitForSelector("#row-B-0402");
  assert.equal(await p.locator("#code").textContent(), "B-0402");
  await p.close();
  for (const id of ["L-0801", "M-0801", "B-0601", "R-0801"]) {
    const a = await page();
    await a.goto(base + "?review&item=" + id);
    await a.waitForSelector("#loading", { state: "hidden" });
    await shots(a, id);
    const row = items.find((o) => o.id === id),
      s = await a.evaluate(() => window.review());
    assert(row.model ? s.assets.includes(row.model.key) : s.flat);
    await a.close();
  }
  const m = await page(true);
  await m.goto(base + "folio.html#B-0601");
  await m.waitForSelector("#row-B-0601");
  await shots(m, "phone");
  await openModel(m, "B-0601");
  await shots(m, "phone-solo");
  await m.locator("#original").tap();
  await m.locator("#plus").tap();
  await m.locator("#marks").tap();
  await m.locator("#row-B-0601").tap();
  await m.setViewportSize({ width: 844, height: 390 });
  await shots(m, "landscape");
  await m.setViewportSize({ width: 320, height: 740 });
  await m.locator("#locate").click();
  await m.waitForSelector("#loading", { state: "hidden" });
  await shots(m, "narrow");
  await m.locator("#folio").tap();
  await m.waitForSelector("#row-B-0601");
  await shots(m, "small");
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  console.log(JSON.stringify(report));
  fs.writeFileSync("checks/folio.json", JSON.stringify(report, null, 2));
  await browser.close();
}
