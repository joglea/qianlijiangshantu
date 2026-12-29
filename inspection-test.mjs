import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const root = process.argv[2] || "http://127.0.0.1:4190/";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const report = { errors: [], evidence: [], timeline: [] };
const dir = "checks/v8/";
try {
  for (const phone of [false, true]) {
    const p = await b.newPage({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1440, height: 930 },
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (e) => report.errors.push(e.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
    });
    const capture = async (id) => {
      await p.waitForTimeout(220);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.screenshot({
        path: dir + (phone ? "mobile-" : "wide-") + id + ".jpg",
        quality: 94,
        fullPage: id === "104",
      });
    };
    await p.goto(root + "passages.html#T-0306-15");
    await p.waitForFunction(
      () => document.querySelector("#pick").value === "T-0306-15",
    );
    assert.equal(await p.locator("#pick option").count(), 104);
    await capture("104");
    for (const [key, n] of Object.entries({ H: 11, K: 13, T: 80 })) {
      await p.locator("#kind").selectOption(key);
      assert.equal(await p.locator("#pick option").count(), n);
    }
    await p.locator("#kind").selectOption("");
    const ids = await p.evaluate(async () => {
      const $ = (k) => document.getElementById(k);
      let ids = [];
      for (let i = 0; i < 104; i++) {
        const id = $("id").textContent;
        $("before").click();
        await $("photo").decode();
        if (!$("photo").src.endsWith(id + "-7.webp")) throw Error(id + " v7");
        $("after").click();
        await $("photo").decode();
        await $("crop").decode();
        if (
          !$("photo").src.endsWith(id + "-8.webp") ||
          !$("fly").href.endsWith(id)
        )
          throw Error(id + " v8");
        ids.push(id);
        $("next").click();
      }
      return ids;
    });
    assert.equal(new Set(ids).size, 104);
    await p.goto(root + "backs.html#M-0801");
    await p.waitForSelector("#M-0801");
    await p.locator("#M-0801").scrollIntoViewIfNeeded();
    assert.equal(await p.locator("section").count(), 128);
    assert.equal(await p.locator("img").count(), 384);
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("#M-0801 img")].map((i) => i.decode()),
      ),
    );
    await capture("backproof");
    await p.locator("#next").click();
    assert.notEqual(await p.locator("#jump").inputValue(), "M-0801");
    await p.goto(root + "?review&view=fly&angle=close&item=B-0503");
    await p.waitForSelector("#loading", { state: "hidden" });
    await p.waitForFunction(() => window.review && !window.review().missing);
    await p.locator("#nearby").click();
    await p.locator("#flow").uncheck();
    await p.waitForFunction(() => window.review().motion.gain === 0);
    await p.locator("#flow").check();
    await p.waitForFunction(() => window.review().motion.gain === 1);
    assert(
      (await p.locator("#passages").getAttribute("href")).includes("passages"),
    );
    report.evidence.push({ phone, inspected: ids.length });
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 970, height: 690 } });
  await p.goto(root + "?review&t=7.2");
  await p.waitForSelector("#loading", { state: "hidden" });
  const get = async () => p.evaluate(() => window.review());
  await p.keyboard.press("Space");
  await p.waitForTimeout(730);
  let f = await get();
  assert(f.dir === 1 && f.t > 7.2 && f.motion.time === f.t);
  await p.keyboard.press("Space");
  await p.waitForTimeout(400);
  let a = await get();
  await p.waitForTimeout(400);
  let z = await get();
  assert(a.motion.time === z.motion.time && a.dir === 0);
  await p.locator("#rev").click();
  await p.waitForTimeout(650);
  const d = await get();
  assert(d.dir === -1 && d.t < z.t && d.motion.time === d.t);
  report.timeline = [f, a, z, d].map((q) => [q.dir, q.t, q.motion.time]);
  await p.goto(root + "?review&view=raw");
  await p.waitForSelector("#loading", { state: "hidden" });
  assert.equal((await get()).motion.gain, 0);
  await p.close();
  assert.deepEqual(report.errors, []);
  report.passed = true;
  console.log(report);
} finally {
  fs.writeFileSync(dir + "overview.json", JSON.stringify(report, null, 1));
  await b.close();
}
