import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const [
  variant = "v10",
  base = "http://127.0.0.1:4190/",
  selection = "0801,0301,1207,0208,0405,0605,1106,0904,0303,0104,1004,0503",
] = process.argv.slice(2);
const root = "checks/v10/" + variant + "/";
fs.mkdirSync(root, { recursive: true });
const errors = [],
  info = {};
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  const p = await b.newPage({ viewport: { width: 1050, height: 740 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (e) => {
    if (!e.ok() && e.status() != 304) errors.push(e.url());
  });
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 500));
  });
  const ids = selection.split(",");
  await p.goto(base + "forms.html#M-" + ids[0]);
  await p.addStyleTag({
    content:
      "header,.top,aside,.angles,.hint,.badge,.zoom{display:none!important}.wrap,.grid,.scene{width:1050px!important;height:740px!important;display:block!important;margin:0!important;padding:0!important}",
  });
  const frames = async () =>
    p.evaluate(async () => {
      for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame);
    });
  for (const code of ids) {
    const id = "M-" + code;
    await p.evaluate((id) => (location.hash = id), id);
    await p.waitForSelector('#solo[data-loaded="' + id + '"]');
    info[code] = {};
    for (const [name, angle, n] of [
      ["flank", "oblique", 0],
      ["back", "back", 0],
      ["detail", "oblique", 4],
      ["left", "left", 1],
    ]) {
      await p.evaluate(
        ([angle, n]) => {
          document.querySelector("[data-view=" + angle + "]").click();
          for (let i = 0; i < n; i++) document.querySelector("#in").click();
        },
        [angle, n],
      );
      await frames();
      const shot = await p.screenshot({
        path: root + code + "-" + name + ".png",
      });
      const g = await sharp(shot)
        .greyscale()
        .extract({ left: 305, top: 235, width: 440, height: 270 })
        .raw()
        .toBuffer();
      let diff = 0,
        noise = 0;
      for (let i = 0; i < g.length - 440; i++) {
        diff += Math.abs(g[i + 1] - g[i]) + Math.abs(g[i + 440] - g[i]);
        noise += g[i] < 120;
      }
      info[code][name] = [+((diff * 0.5) / (g.length - 440)).toFixed(3), noise];
    }
    console.log(code, info[code].detail);
  }
  if (!variant.startsWith("try")) {
    for (const line of [
      "0801",
      "0301",
      "0605",
      "1207",
      "1106",
      "0104",
      "side",
      "peak",
      "rock",
    ]) {
      await p.goto(
        base +
          "?review&" +
          (line.length === 4 && Number(line)
            ? "item=M-" + line + "&view=fly&angle=close"
            : "focus=" + line),
      );
      await p.waitForFunction(() => window.review && !window.review().missing);
      await p.keyboard.press("h");
      await frames();
      const s = await p.evaluate(() => window.review());
      info["fly-" + line] = {
        eye: s.eye,
        target: s.target,
        span: s.span,
        yaw: s.yaw,
        count: s.count,
        clearance: s.eye[1] - s.surface,
      };
      assert(s.eye[1] > s.surface);
      await p.screenshot({ path: root + "fly-" + line + ".png" });
    }
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    root + "report.json",
    JSON.stringify({ passed: true, info }, null, 1),
  );
} finally {
  if (errors.length) console.log(errors.slice(0, 4));
  await b.close();
}
