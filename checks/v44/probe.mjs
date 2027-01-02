import fs from "node:fs";
import { chromium } from "playwright";
const [
  tag = "draft",
  port = 5191,
  width = 1120,
  keys = "home,part1,part2,part3,part4,part5,part6,part7,part8,part9,part10,part11,part12,all,rear,sky,M-0801,M-0906,near",
  ui = "",
] = process.argv.slice(2);
const path = "checks/v44/" + tag + "/";
fs.mkdirSync(path, { recursive: true });
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const p = await b.newPage({
    viewport: {
      width: +width,
      height: +width < 600 ? 800 : Math.round(width * 0.6),
    },
  });
  p.on("console", (m) => {
    if (m.type() !== "debug") console.log(m.text().slice(0, 1250));
  });
  p.on("pageerror", (e) => console.log(e.stack));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) console.log(r.status(), r.url());
  });
  await p.goto(
    "http://127.0.0.1:" + port + "/scroll.html?review" + (ui ? "&ui" : ""),
    { waitUntil: "domcontentloaded" },
  );
  await p.waitForFunction(
    () =>
      window.ready ||
      document.querySelector("#message").textContent.includes("失败"),
    null,
    { timeout: 90000 },
  );
  if (!(await p.evaluate(() => window.ready)))
    throw Error(await p.locator("#message").textContent());
  console.log(await p.evaluate(() => review()));
  for (const key of keys.split(",")) {
    await p.evaluate((key) => {
      if (key === "near") inspectPose("M-0906", 6, 21, 8.55);
      else if (key === "menu") document.querySelector("#goto").click();
      else if (key === "proof") document.querySelector("#compare").click();
      else if (key.startsWith("yaw")) frame(+key.slice(3), 23.89, 696);
      else if (key !== "start")
        inspectPose(...key.split(":").map((s, i) => (i ? +s : s)));
    }, key);
    await p.waitForTimeout(115);
    await p.screenshot({
      path: path + key.replaceAll(":", "_") + ".jpg",
      quality: 95,
    });
  }
} finally {
  await b.close();
}
