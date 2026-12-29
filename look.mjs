import { chromium } from "playwright";
import sharp from "sharp";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
p.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(m.text().slice(0, 1500));
});
p.on("pageerror", (e) => console.log(e));
try {
  await p.goto("http://127.0.0.1:4190/?review");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 16000 });
  const save = async (k, delay = 530) => {
    await p.waitForFunction(() => window.review().missing === 0, null, {
      timeout: 9000,
    });
    await p.waitForTimeout(delay);
    console.log(k, await p.evaluate(() => window.review()));
    await p.screenshot({ path: "checks/" + k + ".jpg", quality: 94 });
  };
  await save("cover");
  for (let t of [0, 8.9, 12.7, 18.9, 22.8, 29.4]) {
    await p.evaluate((t) => inspect(t, 0, 26, "story"), t);
    await save("s" + t);
  }
  for (let [t, a] of [
    [9, 70],
    [9, 180],
    [19, 92],
    [19, 180],
    [19, 28],
  ]) {
    await p.evaluate(([t, a]) => inspect(t, a, 31), [t, a]);
    await save("a" + t + "-" + a);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.keyboard.press("r");
  await save("mobile");
  for (let t of [2, 9, 13, 19.8, 23, 29]) {
    await p.evaluate((t) => inspect(t, 0, 26, "story"), t);
    await save("m" + t);
  }
} finally {
  await b.close();
}
