import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import sharp from "sharp";
import { gunzipSync } from "fflate";
const url = process.env.TEST_URL || "http://127.0.0.1:4190/";
const dest = process.env.QIANLI_CHECK_DIR || "checks/";
fs.mkdirSync(dest, { recursive: true });
const err = [],
  network = new Set();
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ],
});
const result = { err };
async function open(viewport, mobile = false) {
  const p = await b.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
  p.on("pageerror", (e) => err.push(e.message));
  p.on("request", (r) => {
    if (r.url().startsWith("http") && !r.url().startsWith(url))
      network.add(r.url());
  });
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) err.push([r.status(), r.url()]);
  });
  p.on("console", (m) => {
    if (m.type() === "error") err.push(m.text().slice(0, 280));
  });
  await p.goto(url + "?review");
  await p.waitForSelector("#loading", { state: "hidden", timeout: 18000 });
  return p;
}
const state = (p) => p.evaluate(() => window.review());
async function settle(p, t = 420) {
  await p.waitForTimeout(100);
  await p.waitForFunction(() => !window.review().missing, null, {
    timeout: 12000,
  });
  await p.waitForTimeout(t);
}
async function save(p, k) {
  await settle(p);
  return await p.screenshot({ path: dest + k + ".jpg", quality: 96 });
}
async function slide(p, value) {
  await p.locator("#scrub").evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, String(value));
  await settle(p);
}
try {
  const p = await open({ width: 1440, height: 900 });
  await save(p, "home");
  result.hero = await state(p);
  await p.mouse.move(1140, 220);
  await p.waitForTimeout(450);
  assert.notDeepEqual(result.hero.eye, (await state(p)).eye);
  await p.mouse.click(1096, 58).catch(() => {});
  if (!(await state(p)).flat) await p.locator("#raw").click();
  await save(p, "reference");
  assert((await state(p)).flat);
  await slide(p, 0);
  result.first = (await state(p)).target;
  await slide(p, 30);
  result.last = (await state(p)).target;
  assert(result.first[0] - result.last[0] > 12000);
  await p.locator("#raw").click();
  await p.mouse.move(700, 390);
  await p.mouse.wheel(0, 175);
  await settle(p);
  assert((await state(p)).t > 0.1);
  await p.locator("#nav").click();
  await p.locator("#list button").nth(1).click();
  await settle(p);
  assert.equal((await state(p)).t, 5);
  await slide(p, 8.3);
  await p.locator("#orbit").click();
  await settle(p);
  assert((await state(p)).auto);
  await p.keyboard.press("o");
  await p.waitForFunction(() => !window.review().auto);
  // Compare the actual drag angle. Auto-orbit may have advanced by an
  // arbitrary amount while the preceding frame's assets were loading.
  const fromYaw = (await state(p)).yaw;
  await p.mouse.move(128, 300);
  await p.mouse.down();
  await p.mouse.move(1340, 305, { steps: 30 });
  await p.mouse.up();
  await settle(p);
  result.turn = await state(p);
  result.dragAngle = result.turn.yaw - fromYaw;
  assert(Math.abs(result.dragAngle + (1212 * 5.4) / (900 * 1.55)) < 0.02);
  for (const [t, yaw, name] of [
    [8.5, 0, "bridge"],
    [8.5, -64, "bridge-side"],
    [8.5, 180, "bridge-back"],
    [19, 180, "mountain-back"],
    [19, 85, "mountain-side"],
  ]) {
    await p.evaluate(([t, yaw]) => window.inspect(t, yaw, 28), [t, yaw]);
    await save(p, name);
  }
  await p.locator("#fly").click();
  await settle(p);
  const v = (await state(p)).eye;
  await p.keyboard.down("w");
  await p.waitForTimeout(400);
  await p.keyboard.up("w");
  result.flight = await state(p);
  assert(Math.hypot(...v.map((a, i) => a - result.flight.eye[i])) > 10);
  await p.keyboard.press("r");
  await settle(p);
  await p.keyboard.press("g");
  await settle(p);
  assert.equal((await state(p)).visible, false);
  await p.keyboard.press("g");
  await settle(p);
  await p.locator("#help").click();
  await p.keyboard.press("Escape");
  await p.locator("#hide").click();
  await p.locator("#show").click();
  await p.locator("#play").click();
  const start = Date.now();
  const samples = [];
  while (Date.now() - start < 48000) {
    await p.waitForTimeout(500);
    const s = await state(p);
    samples.push([+s.t.toFixed(3), s.frames, s.count, s.missing]);
    if (s.t === 30) break;
  }
  result.samples = samples;
  result.playSeconds = (Date.now() - start) / 1000;
  assert.equal((await state(p)).t, 30);
  assert.equal((await state(p)).dir, 0);
  await p.locator("#rev").click();
  await p.waitForTimeout(1300);
  result.reverse = await state(p);
  assert(result.reverse.t < 29.75 && result.reverse.dir === -1);
  await p.locator("#play").click();
  await p.close();
  const mob = await open({ width: 390, height: 844 }, true);
  await save(mob, "phone");
  await mob.locator("#nav").tap();
  await mob.locator("#list button").nth(3).tap();
  await settle(mob);
  assert.equal((await state(mob)).t, 15);
  await mob.locator("#fly").tap();
  await settle(mob);
  const uy = (await state(mob)).eye[1];
  const box = await mob.locator("#up").boundingBox();
  assert(box);
  await mob.mouse.move(box.x + 15, box.y + 15);
  await mob.mouse.down();
  await mob.waitForTimeout(475);
  await mob.mouse.up();
  result.touch = await state(mob);
  assert(result.touch.eye[1] > uy + 6);
  await mob.locator("#story").tap();
  await slide(mob, 19.88);
  await save(mob, "phone-peak");
  await mob.setViewportSize({ width: 844, height: 390 });
  await save(mob, "landscape");
  await mob.close();
  result.external = [...network];
  assert(!network.size);
  assert(!err.length);
  const rows = JSON.parse(fs.readFileSync("dist/atlas/atlas.json", "utf8"));
  const catalog = JSON.parse(fs.readFileSync("peaks.json", "utf8"));
  const relief = JSON.parse(fs.readFileSync("reverse14.json", "utf8"));
  const orbit = new Set();
  let total = 0;
  result.orbitLOD = 0;
  for (const file of fs
    .readdirSync("dist/atlas")
    .filter((f) => f.endsWith("gsp"))) {
    const c = gunzipSync(fs.readFileSync("dist/atlas/" + file)),
      n = c.length / 16;
    assert(Number.isInteger(n) && n > 0);
    // orbit-bake.py stores a second resolution, including the same
    // registered face. Verify each channel before counting it separately.
    if (file.startsWith("arc")) {
      const id = file.slice(3, -4),
        peak = catalog[id];
      assert(peak && !orbit.has(id), file);
      orbit.add(id);
      const meta = relief[peak.key];
      const fixed =
        peak.front + peak.count - peak.shell + meta.trees * meta.perTree;
      assert(n > fixed && n <= fixed + peak.shell - peak.front, file);
      const full = gunzipSync(
        fs.readFileSync("dist/atlas/" + peak.key + ".gsp"),
      );
      assert.equal(full.length, 16 * peak.count);
      for (let i = 0; i < 16; i++) {
        assert(
          !Buffer.compare(
            c.subarray(i * n, i * n + peak.front),
            full.subarray(i * peak.count, i * peak.count + peak.front),
          ),
          file + " front " + i,
        );
      }
      result.orbitLOD += n;
    } else if (!/^(far|distant|ridge|draft)/.test(file)) total += n;
    assert(!c.subarray(12 * n, 15 * n).includes(0), file + " zero scale");
  }
  result.gorges = Object.values(
    JSON.parse(fs.readFileSync("gorges.json", "utf8")),
  ).reduce((a, b) => a + b, 0);
  result.splats = total;
  const peaks = Object.values(catalog);
  assert.equal(orbit.size, peaks.length);
  assert.equal(peaks.length, 128);
  result.summits = peaks.reduce((s, p) => s + p.count, 0);
  result.distantLOD =
    JSON.parse(fs.readFileSync("catalog.json", "utf8")).reduce(
      (n, v) => n + (v[4] || 0),
      0,
    ) +
    rows.reduce((n, r) => n + r[1] + r[4], 0) +
    peaks.reduce((s, p) => s + p.low, 0);
  result.independent = JSON.parse(
    fs.readFileSync("catalog.json", "utf8"),
  ).reduce((n, v) => n + v[3], 0);
  result.slope = rows.reduce((n, r) => n + r[3], 0);
  assert.equal(
    total,
    rows.reduce((n, r) => n + r[0] + r[2] + r[3], 0) +
      result.independent +
      result.summits +
      result.gorges,
  );
  result.passed = true;
  console.log("Passed", total, result.playSeconds);
} finally {
  fs.writeFileSync(dest + "results.json", JSON.stringify(result, null, 2));
  await b.close();
}
