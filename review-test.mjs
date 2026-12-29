import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:4190/";
const data = JSON.parse(fs.readFileSync("public/register/review.json"));
const register = JSON.parse(
  fs.readFileSync("public/register/items.json"),
).items;
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], checked: [], views: [] };
try {
  for (const phone of [false, true]) {
    const p = await b.newPage({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1450, height: 920 },
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304)
        report.errors.push([r.status(), r.url()]);
    });
    const ready = (id) =>
      p.waitForFunction(
        (id) => document.querySelector("#paper").dataset.ready === id,
        id,
      );
    const snap = async (id) => {
      await p.waitForTimeout(360);
      await p.screenshot({ path: "checks/v6-" + id + ".jpg", quality: 94 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    };
    await p.goto(base + "review.html#Q-0802");
    await ready("Q-0802");
    assert.equal(await p.locator("#index button").count(), 1241);
    assert((await p.locator("#id").textContent()).includes("H-0880"));
    await snap(phone ? "phone" : "desk");
    for (const [filter, n] of Object.entries(data.total)) {
      await p.locator("#status").selectOption(filter);
      assert.equal(await p.locator("#index button").count(), n);
    }
    await p.locator("#status").selectOption("");
    for (const id of [
      "T-0141-02",
      "T-0101-13",
      "T-0144-A01",
      "P-1045",
      "B-0203",
      "B-0607",
      "B-0503",
    ]) {
      await p.locator("#find").fill(id);
      await ready(id);
      const o = data.rows.find((r) => r.id === id);
      assert.equal(await p.locator("#entry a").count(), o.match ? 3 : 0);
      for (const m of ["old", "clear", "now", "both"])
        await p.locator("#mode [data-mode=" + m + "]").click();
      if (id === "T-0141-02" && !phone) await snap("tree");
      report.checked.push(id);
    }
    await p.locator("#entry a").first().click();
    await p.waitForFunction(
      () => document.querySelector("#solo").dataset.loaded === "B-0503",
    );
    if (!phone) {
      for (const id of [
        "B-0503",
        "B-0607",
        "H-0880",
        "T-0144",
        "T-0302-34",
        "P-1049",
      ]) {
        await p.goto(base + "folio.html?solo#" + id);
        await p.waitForFunction(
          (id) => document.querySelector("#solo").dataset.loaded === id,
          id,
        );
        assert.equal(
          +(await p.locator("#solo").getAttribute("data-count")),
          register.find((o) => o.id === id).model.count,
        );
        await snap(id);
        report.views.push(id);
      }
      await p.goto(base + "?item=T-0105-16&view=fly&angle=close&review");
      await p.waitForSelector("#loading", { state: "hidden" });
      const list = () => p.evaluate(() => window.review().assets);
      assert(!(await list()).some((key) => key.includes("budT")));
      await p.locator("#nearby").click();
      assert(!(await p.locator("#inkTrees").isChecked()));
      await p.locator("#inkTrees").check();
      await p.keyboard.press("Escape");
      await p.waitForFunction(() =>
        window.review().assets.some((k) => k.includes("budT")),
      );
      await p.waitForFunction(() => !window.review().missing);
      report.showedUncertain = (await list()).filter((key) =>
        key.includes("budT"),
      );
    }
    await p.close();
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync("checks/v6-visual.json", JSON.stringify(report, null, 2));
  await b.close();
  console.log(report);
}
