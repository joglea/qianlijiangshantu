import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const url = process.argv[2] || "http://127.0.0.1:4190/";
const dir = "checks/v12/",
  report = { errors: [], tested: [] };
const models = JSON.parse(
  fs.readFileSync("public/register/items.json"),
).items.filter((o) => o.type === "M");
try {
  for (const phone of [false, true]) {
    const key = phone ? "phone-" : "wide-";
    const p = await b.newPage({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1440, height: 940 },
      isMobile: phone,
      hasTouch: phone,
    });
    p.on("pageerror", (err) => report.errors.push(err.message));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
    });
    p.on("console", (m) => {
      if (m.type() === "error") report.errors.push(m.text().slice(0, 400));
    });
    const frames = async () =>
      p.evaluate(async () => {
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      });
    const load = async (id) => {
      await p.waitForSelector('#solo[data-loaded="' + id + '"]');
      await p.evaluate(() =>
        Promise.all(
          [...document.querySelectorAll("aside img")].map((e) => e.decode()),
        ),
      );
      assert.equal(
        +(await p.locator("#solo").getAttribute("data-count")),
        models.find((o) => o.id === id).model.count,
      );
      await frames();
    };
    const snap = async (id, fullPage = false) => {
      await frames();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.screenshot({
        path: dir + key + id + ".jpg",
        quality: 94,
        fullPage,
      });
    };
    await p.goto(url + "forms.html#M-0801");
    await load("M-0801");
    assert.equal(await p.locator("#pick option").count(), 128);
    await snap("gallery", phone);
    const signatures = [];
    for (const view of [
      "front",
      "left",
      "side",
      "oblique",
      "back",
      "above",
      "low",
      "crest",
      "brush",
      "foot",
    ]) {
      await p.locator('[data-view="' + view + '"]').click();
      await frames();
      const shot = await p.locator("#solo").screenshot();
      const pix = await sharp(shot).resize(320).greyscale().raw().toBuffer();
      const ink = pix.filter((x) => x < 127).length;
      signatures.push(ink);
      assert(ink > 670, view + " blank " + ink);
      if (!phone)
        await sharp(shot)
          .jpeg({ quality: 95 })
          .toFile(dir + key + view + ".jpg");
    }
    assert(new Set(signatures).size >= 9);
    await snap("foot");
    await p.locator('[data-view="side"]').click();
    await p.locator("#in").click();
    await p.locator("#out").click();
    await p.locator("#spin").click();
    await frames();
    assert.equal(await p.locator("#spin").getAttribute("aria-pressed"), "true");
    const r = await p.locator("#solo").boundingBox();
    await p.mouse.move(r.x + r.width * 0.48, r.y + r.height * 0.45);
    await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.73, r.y + r.height * 0.55, {
      steps: 7,
    });
    await p.mouse.up();
    assert.equal(
      await p.locator("#spin").getAttribute("aria-pressed"),
      "false",
    );
    await p.mouse.wheel(0, -100);
    await p.mouse.down({ button: "right" });
    await p.mouse.move(r.x + r.width * 0.68, r.y + r.height * 0.47, {
      steps: 4,
    });
    await p.mouse.up({ button: "right" });
    if (phone) {
      const cdp = await p.context().newCDPSession(p);
      for (const [type, d] of [
        ["touchStart", 30],
        ["touchMove", 50],
        ["touchMove", 57],
        ["touchEnd", 0],
      ]) {
        await cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: d
            ? [
                { id: 0, x: r.x + r.width / 2 - d, y: r.y + r.height / 2 },
                { id: 1, x: r.x + r.width / 2 + d, y: r.y + r.height / 2 },
              ]
            : [],
        });
      }
      await cdp.detach();
    }
    await snap("turn");
    await p.locator('[data-pair="back"]').click();
    await p.locator(".open").first().click();
    await p.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll("dialog img")].map((e) => e.decode()),
      ),
    );
    assert(
      (await p.locator("#fullOld").getAttribute("src")).endsWith(
        "v9-back/M-0801-back.webp",
      ),
    );
    await snap("pair");
    await p.locator("#close").click();
    await p.locator("#next").click();
    await load("M-0802");
    await p.locator("#prev").click();
    await load("M-0801");
    await p.locator("#pick").selectOption("M-0208");
    await load("M-0208");
    await p.locator('[data-view="low"]').click();
    await snap("shoal");
    const samples = await sharp(await p.locator("#solo").screenshot())
      .greyscale()
      .resize(320)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const left = samples.data.filter((v, i) => i % 320 < 6 && v < 132).length;
    assert(left < 48, "clipped left " + left);
    await p.locator("#pick").selectOption("M-1207");
    await load("M-1207");
    await p.locator('[data-view="oblique"]').click();
    await snap("spurs");
    await p.locator("#pick").selectOption("M-0801");
    await load("M-0801");
    assert((await p.locator("#fly").getAttribute("href")).includes("M-0801"));
    if (phone) {
      await p.setViewportSize({ width: 320, height: 680 });
      await snap("small", true);
    }
    report.tested.push({ phone, signatures });
    await p.close();
    console.log(key, signatures);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  fs.writeFileSync(dir + "inspection.json", JSON.stringify(report, null, 1));
  await b.close();
}
