import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { preview } from "vite";
import { views } from "./stops.js";
const name = process.argv[2] || "after",
  dst = "checks/" + name + "/";
const port = 4196;
mkdirSync(dst, { recursive: true });
const server = await preview({
  preview: { host: "127.0.0.1", port, strictPort: true },
  build: { outDir: name === "before" ? "checks/legacy" : "dist" },
});
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await b.newPage({ viewport: { width: 1152, height: 720 } });
const stats = {},
  errors = [];
p.on("console", (m) => {
  if (m.type() === "error") {
    errors.push(m.text());
    console.error(m.text().slice(0, 1200));
  }
});
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
try {
  await p.goto("http://127.0.0.1:" + port + "/?review");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 22000 });
  await p.keyboard.press("h");
  await p.addStyleTag({ content: "#show{display:none!important}" });
  for (const [id, pose] of Object.entries(views)) {
    if (process.argv.length > 3 && !process.argv.slice(3).includes(id))
      continue;
    await p.evaluate((pose) => window.aim(pose), pose);
    await p.waitForTimeout(200);
    await p.waitForFunction(() => !window.review().missing, null, {
      timeout: 16000,
    });
    await p.waitForTimeout(400);
    await p.screenshot({ path: dst + id + ".jpg", quality: 96 });
    stats[id] = await p.evaluate(() => window.review());
    console.log(id, stats[id].count);
  }
  assert.deepEqual(errors, []);
  writeFileSync(dst + "poses.json", JSON.stringify(stats, null, 2));
} finally {
  await b.close();
  await server.close();
}
