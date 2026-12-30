import fs from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const root = "checks/v26/";
const url = pathToFileURL(root + "验收报告.html").href;
const b = await chromium.launch({ channel: "chromium" });
const errors = [],
  widths = [1200, 390, 320];
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (!r.url().startsWith("file:")) errors.push(r.url());
  });
  await p.goto(url);
  assert.equal(await p.locator("#mountain option").count(), 128);
  assert.equal(await p.locator("#rows tr").count(), 5);
  const views = await p.evaluate(async () => {
    const images = new Set();
    choose(false);
    async function check() {
      for (const im of document.querySelectorAll("figure img")) {
        await im.decode();
        if (!im.naturalWidth) throw Error(im.src);
        images.add(im.src);
      }
    }
    for (let i = 0; i < 15; i++) {
      meter.value = i;
      show();
      await check();
    }
    choose(true);
    for (let id of ids) {
      menu.value = id;
      show();
      const original = document.querySelector("#original");
      await original.decode();
      if (
        !original.naturalWidth ||
        !original.src.includes("M-" + id + "-source.webp")
      )
        throw Error(id);
      images.add(original.src);
      for (let i = 0; i < 5; i++) {
        meter.value = i;
        show();
        await check();
      }
    }
    choose(true, true);
    for (const id of ids) {
      menu.value = id;
      show();
      for (const angle of report.angles[id]) {
        slope.value = angle;
        show();
        await check();
      }
    }
    for (const version of [0, 1]) {
      for (let i = 0; i < report.turns[version].cases.length; i++) {
        document.querySelector("#turnCase").value = i;
        turnCompare(version);
        await check();
      }
      for (const row of motion[version]) {
        document.querySelector("#action").value = row.name;
        compareMotion(version);
        await check();
      }
    }
    document.querySelector("#action").value = "840-sprint";
    compareMotion(1);
    turnCompare(1);
    return images.size;
  });
  assert.equal(views, 1820);
  for (const width of widths) {
    await p.setViewportSize({ width, height: 920 });
    for (const id of ["0801", "1207", "0906"]) {
      await p.locator("#end" + id).click();
      assert.equal(await p.locator("#mountain").inputValue(), id);
      assert.equal(await p.locator("#point").textContent(), "放大 13 次");
    }
    await p.evaluate(async () => {
      await Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      );
      window.scrollTo(0, 0);
    });
    await p.screenshot({
      path: root + "preview-macro-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#sourceStudy").evaluate((d) => (d.open = true));
    for (const n of [4, 6, 9, 11, 13]) {
      const button = p.locator('#stageGrid button[data-step="' + n + '"]');
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      assert.equal(
        await p.locator("#point").textContent(),
        "放大 " + n + " 次",
      );
    }
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p
      .locator("#sourceStudy")
      .screenshot({
        path: root + "preview-source-" + width + ".jpg",
        quality: 95,
      });
    await p.locator("#sourceStudy").evaluate((d) => (d.open = false));
    for (const id of ["hotRoute", "allRoute"]) {
      await p.locator("#" + id).click();
      assert.equal(await p.locator("#sixRuns .barLine i").count(), 12);
      assert.equal(
        await p.locator("#" + id).getAttribute("aria-pressed"),
        "true",
      );
    }
    await p.locator("#reverseCheck").screenshot({
      path: root + "preview-reverse-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#turnCase").selectOption("1");
    await p.locator("#oldTurn").click();
    await p.locator("#newTurn").click();
    assert.equal(await p.locator("#turnGrid div").count(), 8);
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("#turnCheck img")].map((im) =>
          im.decode(),
        ),
      ),
    );
    await p.locator("#turnCheck").screenshot({
      path: root + "preview-turn-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#ridge").evaluate((el) => (el.open = true));
    const tiles = p.locator("#tiles button");
    assert.equal(await tiles.count(), 9);
    for (let i = 0; i < 9; i++) {
      await tiles.nth(i).click();
      assert.equal(await p.locator("#mountain").inputValue(), "0801");
      assert.equal(await p.locator("#point").textContent(), "放大 4 次");
      assert.equal(await p.locator(".marker:visible").count(), 2);
      assert.equal(await tiles.nth(i).getAttribute("aria-pressed"), "true");
    }
    await p.locator("#ridgeView").click();
    assert.equal(await p.locator(".marker:visible").count(), 0);
    await p.evaluate(async () => {
      await Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      );
      window.scrollTo(0, 0);
    });
    await p.screenshot({
      path: root + "preview-ridge-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#orbit").click();
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      ),
    );
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({
      path: root + "preview-" + width + ".jpg",
      quality: 95,
    });
    for (const index of [0, 1, 2, 3]) {
      await p.locator("#leg").selectOption({ index });
      for (const control of ["firstRun", "secondRun"]) {
        await p.locator("#" + control).click();
        assert.equal(await p.locator("#curves svg").count(), 2);
        assert((await p.locator("#curves g path").count()) > 0);
        assert.equal(
          await p.locator("#" + control).getAttribute("aria-pressed"),
          "true",
        );
      }
    }
    await p.locator("#leg").selectOption("1");
    await p.locator("#firstRun").click();
    await p.locator("#pressure").screenshot({
      path: root + "preview-flight-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#current").click();
    assert(await p.locator("dialog").isVisible());
    await p.keyboard.press("Escape");
    for (const link of await p.locator("#exceptions button").all()) {
      await link.click();
      assert.equal(
        await p.locator("#mountain").inputValue(),
        await link.getAttribute("data-id"),
      );
      assert.equal(
        await p.locator("#point").textContent(),
        "放大 " + (await link.getAttribute("data-step")) + " 次",
      );
    }
    await p.locator("#pale0906").click();
    assert.equal(await p.locator("#mountain").inputValue(), "0906");
    await p.locator("#pale0201").click();
    assert.equal(await p.locator("#mountain").inputValue(), "0201");
    await p.locator("#action").selectOption("390-sprint");
    await p.locator("#lastBuild").click();
    assert(
      (await p.locator("#moving").getAttribute("src")).startsWith(
        "before-motion/",
      ),
    );
    await p.locator("#thisBuild").click();
    await p.locator("#action").selectOption("840-sprint");
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      ),
    );
    await p.locator("#motionCheck").screenshot({
      path: root + "preview-motion-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#whole").click();
    await p.locator("#mountain").selectOption("0103");
    assert.equal(await p.locator("#slope").inputValue(), "back");
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("figure img")].map((im) => im.decode()),
      ),
    );
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({
      path: root + "preview-whole-" + width + ".jpg",
      quality: 95,
    });
    await p.locator("#solo").click();
    await p.locator("#mountain").selectOption("0413");
    await p.locator("#minus").click();
    await p.locator("#next").click();
    assert.equal(await p.locator("#point").textContent(), "放大 11 次");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  assert.deepEqual(errors, []);
  const summary = { passed: true, views, widths };
  fs.writeFileSync(root + "offline.json", JSON.stringify(summary, null, 1));
  console.log(summary);
} finally {
  await b.close();
}
