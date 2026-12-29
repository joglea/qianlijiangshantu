import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const [ver = "after", url = "http://127.0.0.1:4190/", choice = ""] =
  process.argv.slice(2);
const ids = Object.keys(JSON.parse(fs.readFileSync("v7-blocked.json")));
const before = ver === "before",
  phone = ver === "mobile";
const items = JSON.parse(
  fs.readFileSync(
    (before ? "checks/base7/" : "public/register/") + "items.json",
  ),
).items;
const calibrated = JSON.parse(fs.readFileSync("checks/v13/audit.json")).records;
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const dir = "checks/v13/flight/" + ver + "/";
fs.mkdirSync(dir, { recursive: true });
let shots = {},
  errors = [];
if (choice && fs.existsSync(dir + "record.json"))
  shots = JSON.parse(fs.readFileSync(dir + "record.json")).shots;
try {
  const ctx = await b.newContext({
    viewport: phone ? { width: 390, height: 839 } : { width: 768, height: 480 },
    hasTouch: phone,
    isMobile: phone,
  });
  for (const id of choice ? choice.split(",") : ids) {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push([id, e.message]));
    p.on("response", (r) => {
      if (!r.ok() && r.status() !== 304) errors.push([id, r.url()]);
    });
    await p.goto(url + "?review&view=fly&angle=close&item=" + id);
    await p.waitForSelector("#loading", { state: "hidden", timeout: 54000 });
    const key = items.find((o) => o.id === id).model.key;
    await p.waitForFunction(
      (k) =>
        window.review &&
        !window.review().missing &&
        !window.review().finePending &&
        window.review().assets.includes(k),
      key,
    );
    await p.keyboard.press("h");
    await p.waitForTimeout(365);
    const s = await p.evaluate(() => window.review());
    assert(
      s.eye[1] > s.surface &&
        s.mode === "fly" &&
        s.visible &&
        !s.failed.length &&
        s.assets.includes(key),
      id,
    );
    if (!before)
      assert.equal(
        s.detail,
        s.sets.reduce((sum, key) => sum + calibrated[key].count, 0),
        id,
      );
    shots[id] = {
      eye: s.eye,
      target: s.target,
      yaw: s.yaw,
      span: s.span,
      clearance: s.eye[1] - s.surface,
      count: s.count,
      detail: s.detail,
      sets: s.sets,
    };
    await p.screenshot({ path: dir + id + ".jpg", quality: 92 });
    await p.close();
    console.log(id, Object.keys(shots).length);
  }
  assert.deepEqual(errors, []);
} finally {
  fs.writeFileSync(
    dir + "record.json",
    JSON.stringify(
      {
        shots,
        errors,
        passed: Object.keys(shots).length === ids.length && !errors.length,
      },
      null,
      1,
    ),
  );
  await b.close();
}
