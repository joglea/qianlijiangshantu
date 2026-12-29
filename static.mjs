import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.argv[2];
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1080, height: 800 } });
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url());
  });
  p.on("request", (r) => {
    if (r.url().startsWith("http") && !r.url().startsWith(url))
      errors.push(r.url());
  });
  for (const q of [
    "view=raw",
    "view=orbit&t=7.2",
    "view=fly&t=18.6",
    "focus=eaves",
    "focus=peak",
    "focus=cabin",
  ]) {
    await p.goto(url + "?review&" + q);
    await p.waitForSelector("#loading", { state: "hidden", timeout: 16000 });
    // The loading panel can close before the second Spark sort. Wait
    // for a drawn, loaded scene instead of assuming a fixed GPU latency.
    await p.waitForFunction(
      () => {
        const q = window.review();
        return q.frames > 5 && !q.missing && !q.finePending;
      },
      null,
      { timeout: 30000 },
    );
    await p.waitForLoadState("networkidle");
    const s = await p.evaluate(() => window.review());
    assert.equal(s.packing.fallbacks, 0, "Unexpected static worker failure");
    if (q === "focus=peak") assert(s.packing.finished > 0);
    if (q.startsWith("view=raw")) assert(s.flat && s.target[0] > 13000);
    if (q.startsWith("view=orbit")) assert(s.mode === "orbit" && s.auto);
    if (q.startsWith("view=fly")) assert(s.mode === "fly");
    if (q.startsWith("focus="))
      assert(s.assets.some((k) => k.startsWith("rock")) && s.mode === "orbit");
    if (q === "focus=peak") {
      assert(
        s.rendered.some((k) => k.startsWith("join")) &&
          s.rendered.some((k) => k.startsWith("mist")),
      );
      await p.keyboard.press("v");
      await p.waitForFunction(
        () => !window.review().rendered.some((k) => k.startsWith("mist")),
      );
      await p.keyboard.press("v");
      await p.waitForFunction(() =>
        window.review().rendered.some((k) => k.startsWith("mist")),
      );
    }
    assert(
      s.frames > 5 && s.count > 100000,
      q + " frames=" + s.frames + " count=" + s.count,
    );
    await p.screenshot({
      path: "checks/static-" + q.split("=")[1].split("&")[0] + ".jpg",
      quality: 93,
    });
    console.log(q, s.frames, s.count);
  }
  for (const id of ["H-0704-04", "B-0503", "T-0302-34"]) {
    const study = id.startsWith("T") ? "crown" : "close";
    await p.goto(url + "?review&item=" + id + "&study=" + study);
    await p.waitForSelector("#loading", { state: "hidden", timeout: 35000 });
    await p.waitForFunction(
      (k) => window.review().sets.includes(k) && window.review().detail > 0,
      id,
    );
    const prev = await p.evaluate(() => window.review());
    assert(!prev.failed.length && prev.span < 12);
    await p.keyboard.press("j");
    await p.waitForFunction(() => !window.review().detail);
    await p.keyboard.press("j");
    await p.waitForFunction((k) => window.review().sets.includes(k), id);
    assert.deepEqual(prev.eye, await p.evaluate(() => window.review().eye));
    console.log(id, "detail", prev.detail);
  }
  await p.goto(url + "?review&item=V-0501");
  await p.waitForFunction(
    () =>
      window.review?.().subject === "V-0501" && !window.review().finePending,
  );
  const initial = await p.evaluate(() => window.review().motion);
  if (!initial.gain) await p.keyboard.press("m");
  await p.waitForFunction(
    (t) => window.review().motion.gain > 0 && window.review().motion.time !== t,
    initial.time,
  );
  await p.keyboard.press("m");
  await p.waitForFunction(() => window.review().motion.gain === 0);
  await p.goto(url + "folio.html?objects&solo#H-0704-04");
  await p.waitForSelector('#solo[data-loaded="H-0704-04"]');
  await p.waitForFunction(
    () => Number(document.getElementById("solo").dataset.refined) > 0,
  );
  await p.goto(url + "passages.html#T-0350-04");
  await p.waitForFunction(
    () => document.querySelector("#pick").value === "T-0350-04",
  );
  assert.equal(await p.locator("#pick option").count(), 104);
  await p.locator("#before").click();
  await p.evaluate(() => document.querySelector("#photo").decode());
  await p.locator("#fly").click();
  await p.waitForSelector("#loading", { state: "hidden", timeout: 30000 });
  await p.waitForSelector("#land");
  await p.waitForLoadState("networkidle");
  await p.goto(url + "forms.html#M-0801");
  await p.waitForSelector('#solo[data-loaded="M-0801"]');
  assert.equal(await p.locator("#pick option").count(), 128);
  for (const view of ["crest", "brush", "foot", "low"]) {
    const button = p.locator('[data-view="' + view + '"]');
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
  }
  await p.locator('[data-pair="back"]').click();
  await p.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll("aside img")].map((img) => img.decode()),
    ),
  );
  await p.locator("#next").click();
  await p.waitForSelector('#solo[data-loaded="M-0802"]');
  await p.goto(url + "backs.html#M-0801");
  assert.equal(await p.locator("section").count(), 128);
  await p.evaluate(() =>
    Promise.all(
      Array.from(document.querySelectorAll("#M-0801 img"), (im) => im.decode()),
    ),
  );
  await p.waitForLoadState("networkidle");
  await p.goto(url + "folio.html?solo#L-0801");
  await p.waitForFunction(
    () => document.getElementById("solo").dataset.item === "L-0801",
  );
  await p.locator("#original").click();
  await p.locator("#search").fill("U-1101");
  assert.equal(await p.locator("#name").textContent(), "船边竹篙");
  await p.locator("#isolated").click();
  await p.waitForFunction(
    () => document.getElementById("solo").dataset.item === "U-1101",
  );
  await p.locator("#locate").click();
  await p.waitForSelector("#loading", { state: "hidden", timeout: 20000 });
  await p.waitForLoadState("networkidle");
  assert((await p.locator("#objectLink").textContent()).includes("U-1101"));
  await p.goto(url + "folio.html?objects&solo#T-0105");
  await p.waitForFunction(
    () => document.querySelector("#solo").dataset.loaded === "T-0105",
  );
  await p.locator("#siblings").click();
  await p.waitForFunction(() =>
    document.querySelector("#solo").dataset.loaded.startsWith("T-0105-"),
  );
  await p.locator("#flyInto").click();
  await p.waitForLoadState("networkidle");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 22000 });
  assert((await p.locator("#objectLink").textContent()).includes("T-0105-"));
  assert(
    await p.locator("body").evaluate((e) => e.classList.contains("flying")),
  );
  await p.goto(url + "review.html#Q-0802");
  await p.waitForFunction(
    () => document.querySelector("#paper").dataset.ready === "Q-0802",
  );
  assert.equal(await p.locator("#index button").count(), 1241);
  await p.locator("#entry a").first().click();
  await p.waitForFunction(
    () => document.querySelector("#solo").dataset.loaded === "H-0880",
  );
  await p.waitForLoadState("networkidle");
  await p.goto(url + "mountains.html");
  await p.waitForSelector("article");
  assert.equal(await p.locator("article").count(), 128);
  await p.locator("#query").fill("0801");
  await p.locator("#M-0801 .images a").nth(2).click();
  await p.waitForFunction(
    () => document.querySelector("#solo").dataset.loaded === "M-0801",
  );
  await p.locator("#mountainFlight").click();
  await p.waitForLoadState("networkidle");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 20000 });
  assert(
    await p.locator("body").evaluate((e) => e.classList.contains("flying")),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
