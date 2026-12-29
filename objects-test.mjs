import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const url = process.argv[2] || "http://127.0.0.1:4190/";
const items = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const report = { errors: [], solo: [], flight: [] },
  dir = "checks/small/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
fs.mkdirSync(dir, { recursive: true });
const lookup = (id) => items.find((o) => o.id === id);
async function page(mobile) {
  const p = await b.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1312, height: 820 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.on("pageerror", (e) => report.errors.push(e.message));
  p.on("console", (e) => {
    if (e.type() === "error") report.errors.push(e.text().slice(0, 300));
  });
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
  });
  return p;
}
async function save(p, name) {
  await p.waitForTimeout(480);
  await p.screenshot({ path: dir + name + ".jpg", quality: 94 });
  console.log(name);
}
async function loaded(p, id) {
  await p.waitForFunction(
    (id) => document.querySelector("#solo").dataset.loaded === id,
    id,
  );
  assert.equal(
    Number(await p.locator("#solo").getAttribute("data-count")),
    lookup(id).model.count,
  );
  report.solo.push(id);
}
async function flight(id, mobile = false) {
  const p = await page(mobile);
  await p.goto(url + "?review&item=" + id + "&view=fly&angle=close");
  await p.waitForSelector("#loading", { state: "hidden" });
  await p.waitForFunction(() => window.review && !window.review().missing);
  const s = await p.evaluate(() => window.review());
  assert.equal(s.mode, "fly");
  assert(s.assets.includes(lookup(id).model.key));
  assert(s.eye[1] > s.surface);
  await save(p, (mobile ? "phone-" : "fly-") + id);
  report.flight.push({
    id,
    mobile,
    eye: s.eye,
    span: s.span,
    surface: s.surface,
    count: s.count,
  });
  if (!mobile) {
    await p.keyboard.down("z");
    await p.keyboard.down("w");
    await p.waitForTimeout(400);
    await p.keyboard.up("w");
    await p.keyboard.up("z");
    assert.notDeepEqual((await p.evaluate(() => window.review())).eye, s.eye);
  }
  if (id === "T-0302-34") {
    await p.locator("#nearby").click();
    await p.locator("#inkTrees").uncheck();
    await p.waitForFunction(
      () => !window.review().assets.some((k) => k.includes("budT")),
    );
  }
  await p.close();
}
try {
  const p = await page(false);
  await p.goto(url + "folio.html?objects&solo#T-0105");
  await loaded(p, "T-0105");
  await save(p, "grove");
  await p.locator("#siblings").click();
  assert.equal(
    await p.locator(".row").count(),
    items.filter((o) => o.parent === "T-0105").length,
  );
  const grove = items.filter((o) => o.parent === "T-0105");
  await loaded(p, grove[0].id);
  await p.locator("#siblings").click();
  await loaded(p, grove[1].id);
  await p.locator("#original").click();
  await save(p, "stem");
  await p.locator("#mode").selectOption("one");
  assert.equal(
    await p.locator(".row").count(),
    items.filter((o) => "THKBPQ".includes(o.type) && o.scope === "单件").length,
  );
  await p.locator("#mode").selectOption("known");
  assert.equal(await p.locator(".estimate").count(), 0);
  await p.locator("#mode").selectOption("");
  for (const id of [
    "T-0105-16",
    "T-0302",
    "T-0302-34",
    "H-0301",
    "H-0301-03",
    "K-0606-04",
    "B-0601",
    "P-0601",
    "P-1104-02",
    "Q-0401",
  ]) {
    await p.locator("#search").fill(id);
    if ((await p.locator("#original").getAttribute("aria-pressed")) === "true")
      await p.locator("#isolated").click();
    await loaded(p, id);
    await save(p, id);
    await p.locator("[data-view=back]").click();
    await save(p, "back-" + id);
    await p.locator("[data-view=front]").click();
  }
  await p.close();
  const m = await page(true);
  await m.goto(url + "folio.html?solo#T-0105-16");
  await loaded(m, "T-0105-16");
  await save(m, "phone-tree");
  assert(await m.evaluate(() => document.body.scrollWidth <= innerWidth));
  await m.close();
  for (const id of [
    "T-0105-16",
    "T-0302-34",
    "H-0301-03",
    "K-0606-04",
    "B-0601",
    "P-0601",
    "Q-0401",
  ])
    await flight(id);
  await flight("T-0105-16", true);
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(dir + "test.json", JSON.stringify(report, null, 2));
  await b.close();
}
