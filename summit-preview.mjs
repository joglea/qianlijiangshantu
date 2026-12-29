import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const base = process.env.TEST_URL || "http://127.0.0.1:4190/";
const dest = "checks/summits/";
await mkdir(dest, { recursive: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1140, height: 778 },
  });
  page.on("pageerror", (e) => console.log(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 350));
  });
  const save = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: dest + name + ".jpg", quality: 94 });
  };
  await page.goto(base + "folio.html?mountains&solo#M-0801");
  await page.waitForFunction(
    () => document.getElementById("solo").dataset.item === "M-0801",
    null,
    { timeout: 20000 },
  );
  for (const id of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ["0801", "0806", "1201", "0403", "0208", "0511"]) {
    if (id !== "0801") {
      await page.locator("#search").fill("M-" + id);
      await page.waitForFunction(
        (id) => document.getElementById("solo").dataset.item === "M-" + id,
        id,
      );
    }
    for (const angle of ["front", "back", "side"]) {
      await page.locator("[data-view=" + angle + "]").click();
      await save(id + "-" + angle);
    }
    console.log("saved", id);
  }
  for (const [view, name] of [
    ["item=M-0801&view=fly&angle=close", "fly"],
    ["item=M-0801&angle=back", "inplace"],
    ["focus=peak", "back"],
    ["focus=side", "side"],
    ["focus=rock", "rock"],
    ["item=M-1201&view=fly&angle=close", "last"],
    ["", "home"],
  ]) {
    await page.goto(base + "?review&" + view);
    await page.waitForSelector("#loading", { state: "hidden", timeout: 20000 });
    await page.waitForFunction(
      () => typeof window.review === "function" && !window.review().missing,
    );
    await save(name);
    const s = await page.evaluate(() => window.review());
    console.log(
      name,
      s.frames,
      s.count,
      s.eye.map(Math.round),
      Math.round(s.surface),
    );
  }
} finally {
  await browser.close();
}
