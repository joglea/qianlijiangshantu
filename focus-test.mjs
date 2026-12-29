import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const dir = "checks/v8/";
const rows = JSON.parse(
  fs.readFileSync("public/register/review.json"),
).rows.filter((r) => r.previous);
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], pages: [], flights: [] };
try {
  for (const phone of [false, true]) {
    const p = await b.newPage({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
    });
    const snap = (id) =>
      p.screenshot({
        path: dir + (phone ? "mobile-" : "wide-") + id + ".jpg",
        quality: 96,
      });
    await p.goto(base + "review.html?pass=7#T-0147-04");
    const start = rows.findIndex((r) => r.id === "T-0147-04");
    assert.equal(rows.length, 22);
    for (let i = 0; i < 22; i++) {
      let o = rows[(start + i) % rows.length];
      if (i) await p.locator("#next").click();
      await p.waitForFunction(
        (id) => document.querySelector("#paper").dataset.ready === id,
        o.id,
      );
      assert.equal(await p.locator("#index button").count(), 22);
      assert.equal(await p.locator("#reason").textContent(), o.reason);
      assert.equal(await p.locator("#entry a").count(), o.match ? 3 : 0);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (!i) await snap("review");
      report.pages.push({ phone, id: o.id });
    }
    for (let id of phone
      ? ["H-0880-01", "T-0147-04"]
      : [
          "T-0302-34",
          "T-0147-04",
          "H-0880-01",
          "B-0503",
          "T-0552-04",
          "H-1201-01",
          "T-0949-05",
        ]) {
      await p.goto(base + "?review&view=fly&angle=close&item=" + id);
      await p.waitForSelector("#loading", { state: "hidden" });
      const wait = async (on) => {
        await p.waitForFunction(
          (on) =>
            window.review &&
            !window.review().missing &&
            window.review().assets.some((k) => k.startsWith("shore")) === on,
          on,
        );
        await p.waitForTimeout(750);
        const s = await p.evaluate(() => window.review());
        assert.equal(s.mode, "fly");
        for (let k of s.assets.filter((k) => k.startsWith("shore")))
          assert(!s.assets.includes("near" + k.slice(5)));
        return s;
      };
      const s = await wait(true);
      if (phone) {
        await snap(id + "-on");
        await p.locator("#nearby").click();
        await snap("menu");
        await p.locator("#fineShore").uncheck();
      } else {
        await p.keyboard.press("h");
        await snap(id + "-on");
        await p.keyboard.press("l");
      }
      const c = await wait(false);
      if (!phone) {
        await snap(id + "-off");
        await p.keyboard.press("l");
      } else await p.locator("#fineShore").check();
      const on = await wait(true);
      assert.deepEqual(s.eye, c.eye);
      assert.deepEqual(s.eye, on.eye);
      assert(s.count > c.count);
      report.flights.push({ id, phone, eye: s.eye, on: s.count, off: c.count });
      console.log(id, phone, s.count, c.count);
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(dir + "focus.json", JSON.stringify(report, null, 1));
  await b.close();
}
