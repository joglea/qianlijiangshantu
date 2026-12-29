// Compare the raw orthographic projection to the matched crop of the public domain scan.
// This computes a display-size error in 8 bit sRGB, not a measure of 3D accuracy.
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
const url = process.env.TEST_URL || "http://127.0.0.1:4190/";
const W = 928,
  H = 580;
const b = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const rows = [];
try {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.goto(url + "?review");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 18000 });
  await p.locator("#raw").click();
  await p.keyboard.press("h");
  await p.addStyleTag({ content: "#show{display:none!important}" });
  for (const x of [13560, 10442, 8850, 5805, 3190, 1150]) {
    const ratio = (14244 - W / 2 - x) / (13562 - W);
    await p.locator("#scrub").evaluate((s, t) => {
      s.value = t;
      s.dispatchEvent(new Event("input", { bubbles: true }));
    }, ratio * 30);
    await p.waitForTimeout(150);
    await p.waitForFunction(() => !window.review().missing);
    await p.waitForTimeout(540);
    const state = await p.evaluate(() => window.review());
    const file = await p.screenshot({ path: "checks/raw-" + x + ".png" });
    const test = await sharp(file).removeAlpha().raw().toBuffer();
    const width = Math.round(W / 0.3625);
    const left = Math.round((state.target[0] - W * 0.5) / 0.3625);
    const ref = await sharp("reference/scroll.jpg")
      .extract({ left, top: 0, width, height: 1600 })
      .resize(W, H, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer();
    let sum = 0,
      sq = 0;
    for (let i = 0; i < ref.length; i++) {
      const d = test[i] - ref[i];
      sum += Math.abs(d);
      sq += d * d;
    }
    const stat = {
      center: state.target[0],
      left,
      width,
      mae: +(sum / ref.length).toFixed(2),
      psnr: +(10 * Math.log10((255 * 255) / (sq / ref.length))).toFixed(2),
    };
    console.log(stat);
    rows.push(stat);
  }
  fs.writeFileSync(
    "checks/compare.json",
    JSON.stringify({ W, H, rows }, null, 2),
  );
} finally {
  await b.close();
}
