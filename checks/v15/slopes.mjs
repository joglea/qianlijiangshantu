import fs from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
const [ver = "after", base = "http://127.0.0.1:4190/"] = process.argv.slice(2);
const root = (process.env.QIANLI_CHECK_DIR || "checks/v15/") + ver + "/";
fs.mkdirSync(root, { recursive: true });
const models = JSON.parse(
  fs.readFileSync("public/register/items.json"),
).items.filter((q) => q.type === "M");
const subset = process.argv.includes("--sample");
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await b.newPage({
  viewport: { width: 1060, height: 700 },
  reducedMotion: "reduce",
});
const report = { items: {}, errors: [] };
const targets = process.env.QIANLI_TARGETS?.split(",");
const keys = targets || [
  "M-0803",
  "M-0801",
  "M-0206",
  "M-0511",
  "M-0405",
  "M-0301",
  "M-1004",
  "M-1207",
];
const save = () =>
  fs.writeFileSync(root + "slopes.json", JSON.stringify(report, null, 1));
p.on("pageerror", (e) => report.errors.push(e.message.slice(0, 150)));
p.on("console", (e) => {
  if (e.type() === "error") report.errors.push(e.text().slice(0, 350));
});
p.on("response", (r) => {
  if (!r.ok() && r.status() !== 304) report.errors.push(r.url());
});
try {
  await p.goto(base + "forms.html?angle=front#M-0803");
  await p.waitForSelector("#solo[data-loaded]", { timeout: 45000 });
  // A fixed CSS viewport keeps the same aspect and the exact orbit fit.
  await p.addStyleTag({
    content:
      "#solo{position:fixed!important;inset:0 auto auto 0!important;width:480px!important;height:320px!important;z-index:100!important;}",
  });
  const frame = async (n) =>
    p.evaluate(async (n) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
    }, n);
  await frame(8);
  const clip = await p.locator("#solo").boundingBox();
  console.log("viewport", clip);
  for (const item of models.sort(
    (a, b) => Number(keys.includes(b.id)) - Number(keys.includes(a.id)),
  )) {
    const { id } = item;
    if (subset && !keys.includes(id)) continue;
    await p.evaluate((k) => (location.hash = k), id);
    await p.waitForSelector('#solo[data-loaded="' + id + '"]', {
      timeout: 40000,
    });
    const rec = (report.items[id] = {});
    await frame(4);
    for (const angle of process.env.QIANLI_ANGLES?.split(",") || [
      "front",
      "back",
      "brush",
      "macro",
      ...(keys.includes(id)
        ? [
            "side",
            "foot",
            "oblique",
            "above",
            ...(targets ? ["left", "low", "crest"] : []),
          ]
        : []),
    ]) {
      await p.evaluate((angle) => {
        const a = angle === "macro" ? "brush" : angle;
        document.querySelector('[data-view="' + a + '"]').click();
        if (a === "brush")
          for (let i = 0; i < (angle === "macro" ? 9 : 4); i++)
            document.getElementById("in").click();
      }, angle);
      await frame(angle === "front" ? 7 : 6);
      await p.waitForTimeout(angle === "front" ? 90 : 165);
      const png = await p.screenshot({ clip });
      const img = sharp(png);
      const gray = await img.clone().resize(220).greyscale().raw().toBuffer();
      const ink = gray.filter((x) => x < 141).length;
      const dest = id + "-" + angle;
      await img.jpeg({ quality: 96 }).toFile(root + dest + ".jpg");
      let value = { ink };
      const prev =
        (process.env.QIANLI_BASELINE ||
          (angle === "macro" ? "checks/v15/before/" : "checks/v14/after/")) +
        dest +
        ".jpg";
      if (ver !== "before" && fs.existsSync(prev)) {
        const before = await sharp(prev)
          .resize(220)
          .greyscale()
          .raw()
          .toBuffer();
        const after = await sharp(root + dest + ".jpg")
          .resize(220)
          .greyscale()
          .raw()
          .toBuffer();
        value.mad =
          after.reduce((s, x, i) => s + Math.abs(x - before[i]), 0) /
          after.length;
      }
      rec[angle] = value;
    }
    if (Object.keys(report.items).length % 8 === 0) {
      save();
      console.log(id, Object.keys(report.items).length, rec.front, rec.back);
    }
  }
  assert.equal(Object.keys(report.items).length, subset ? keys.length : 128);
  assert(!report.errors.length);
  report.passed = true;
} finally {
  save();
  await b.close();
}
