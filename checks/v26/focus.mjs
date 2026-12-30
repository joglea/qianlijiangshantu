// Measure actual frames, not model-selection flags. Use a fixed-pixel crop,
// blur by one pixel to reduce the influence of individual grain and dither,
// and sample differences at two scales. Always keep the original frames.
import fs from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import sharp from "sharp";
const root = "checks/v26/";
const [version = "after", mode = "solo", ...names] = process.argv.slice(2);
const dir = root + version + "-" + mode + "/";
fs.mkdirSync(dir, { recursive: true });
const source = JSON.parse(fs.readFileSync("peaks.json"));
const solo = mode === "solo";
const list = names.length
  ? names
  : solo
    ? Object.keys(source).sort()
    : ["0803"];
const base = process.env.QIANLI_URL || "http://127.0.0.1:4190/";
const allAngles = solo && version === "after" && !names.length;
const angles = allAngles
  ? JSON.parse(fs.readFileSync("checks/v25/after/slopes.json")).items
  : null;
const sweep = { items: {}, errors: [], passed: false };
if (allAngles) fs.mkdirSync(root + "after/", { recursive: true });
async function captureAngles(id) {
  const key = "M-" + id;
  const records = (sweep.items[key] = {});
  for (const angle of Object.keys(angles[key])) {
    if (angle === "brush" || angle === "macro") continue;
    await p.evaluate(
      (angle) => document.querySelector('[data-view="' + angle + '"]').click(),
      angle,
    );
    await settled();
    const snap = () =>
      p.screenshot({ clip: { x: 0, y: 0, width: 480, height: 320 } });
    let shot = await snap();
    if (angle === "front") {
      let stable = false;
      for (let retry = 0; retry < 5; retry++) {
        const next = await snap();
        if (shot.equals(next)) {
          stable = true;
          break;
        }
        console.log("front transition", key, retry + 1);
        shot = next;
      }
      assert(stable, key + " failed to settle");
    }
    const img = sharp(shot);
    await img
      .clone()
      .jpeg({ quality: 96 })
      .toFile(root + "after/" + key + "-" + angle + ".jpg");
    const gray = await img.resize(220).greyscale().raw().toBuffer();
    records[angle] = { ink: gray.filter((x) => x < 141).length };
    if (angle === "front") {
      assert.equal(
        await p.evaluate(
          () => document.querySelector("#solo").dataset.rockCount,
        ),
        "0",
      );
    }
  }
}
const output = { passed: false, errors: [], rows: {} };
const save = () =>
  fs.writeFileSync(dir + "data.json", JSON.stringify(output, null, 1));
const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await browser.newPage({
  viewport: solo ? { width: 1060, height: 700 } : { width: 960, height: 680 },
  reducedMotion: "reduce",
});
const ref = process.env.QIANLI_REFERENCE_BUNDLE;
if (ref)
  await p.route(
    /\/assets\/[\w.-]+\.(js|css)$|\/(forms\.html(?:\?[^/]*)?|\?review&item=[^/]+)$/,
    (r) => {
      const u = new URL(r.request().url());
      return r.fulfill({
        path: ref + (u.pathname === "/" ? "/index.html" : u.pathname),
      });
    },
  );
p.on("pageerror", (e) => output.errors.push(e.message.slice(0, 250)));
p.on("console", (e) => {
  if (e.type() === "error") output.errors.push(e.text().slice(0, 260));
});
const frames = (n) =>
  p.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
  }, n);
async function settled() {
  // Wait for the actual preset handoff, then for close detail to sort.
  await frames(2);
  await p.waitForFunction(() => {
    const { viewPending, rockPending } =
      document.querySelector("#solo").dataset;
    return viewPending === "0" && rockPending === "0";
  });
  await frames(1);
}
async function measure(id, i, state) {
  const bytes = await p.screenshot({
    clip: solo
      ? { x: 0, y: 0, width: 480, height: 320 }
      : { x: 0, y: 0, width: 960, height: 680 },
  });
  const img = sharp(bytes);
  await img
    .clone()
    .jpeg({ quality: 96 })
    .toFile(dir + id + "-" + i + ".jpg");
  const area = img
    .clone()
    .extract({
      left: solo ? 120 : 360,
      top: solo ? 40 : 220,
      width: 240,
      height: 240,
    })
    .greyscale();
  const sharpness = async (sigma, step) => {
    const data = await (sigma ? area.clone().blur(sigma) : area.clone())
      .raw()
      .toBuffer();
    let diff = 0,
      count = 0;
    for (let y = step; y < 240; y++)
      for (let x = step; x < 240; x++) {
        const j = y * 240 + x;
        diff +=
          Math.abs(data[j] - data[j - step]) +
          Math.abs(data[j] - data[j - 240 * step]);
        count += 2;
      }
    return +(diff / count).toFixed(4);
  };
  const [grain, edge, contrast] = await Promise.all([
    sharpness(0, 1),
    sharpness(1, 3),
    sharpness(2, 8),
  ]);
  return { ...state, grain, edge, contrast };
}
try {
  if (solo) {
    await p.goto(base + "forms.html?angle=front#M-" + list[0]);
    await p.waitForSelector("#solo");
    await p.addStyleTag({
      content:
        "#solo{position:fixed!important;inset:0 auto auto 0!important;width:480px!important;height:320px!important;z-index:100!important;}",
    });
    await frames(6);
  }
  for (const id of list) {
    const shots = (output.rows[id] = {});
    if (solo) {
      await p.evaluate((k) => (location.hash = "M-" + k), id);
      await p.waitForSelector('#solo[data-loaded="M-' + id + '"]');
      if (allAngles) await captureAngles(id);
      let prev = 0;
      for (const i of [4, 6, 9, 11, 13]) {
        await p.evaluate(
          ([i, prev]) => {
            if (!prev) document.querySelector('[data-view="brush"]').click();
            for (let n = prev; n < i; n++)
              document.getElementById("in").click();
          },
          [i, prev],
        );
        prev = i;
        await settled();
        const data = await p.evaluate(
          () => document.querySelector("#solo").dataset.rockCount,
        );
        shots[i] = await measure(id, i, { detail: +data || 0 });
        if (allAngles && (i === 4 || i === 9)) {
          const name = i === 4 ? "brush" : "macro";
          const photo = dir + id + "-" + i + ".jpg";
          sweep.items["M-" + id][name] = { edge: shots[i].edge };
          fs.copyFileSync(photo, root + "after/M-" + id + "-" + name + ".jpg");
        }
      }
    } else {
      await p.goto(base + "?review&item=M-" + id + "&angle=back");
      await p.waitForFunction(
        () =>
          window.review &&
          !window.review().finePending &&
          !window.review().missing,
      );
      await p.keyboard.press("h");
      await p.mouse.move(480, 340);
      for (let i = 0; i < 15; i++) {
        if (i) await p.mouse.wheel(0, -155);
        await frames(4);
        await p.waitForFunction(() => {
          let q = window.review();
          return !q.finePending && !q.missing && !q.rockPending;
        });
        await p.waitForTimeout(230);
        const s = await p.evaluate((k) => {
          const q = window.review();
          return {
            span: q.span,
            radius: q.radius,
            request: q.requestedRadius,
            full: q.display.includes("peak" + k),
            speed: q.fastTravel,
            detail: q.rockCount || 0,
            tiers: q.rockTiers,
            sources: q.rockSources,
            eye: q.eye,
            clearance: q.eye[1] - q.surface,
          };
        }, id);
        assert(s.full && !s.speed && s.clearance > 0);
        shots[i] = await measure(id, i, s);
      }
    }
    if (list.length < 9 || Object.keys(output.rows).length % 16 === 0)
      console.log(
        id,
        Object.keys(output.rows).length,
        Object.values(shots).map((q) => [q.edge, q.detail]),
      );
    save();
    if (allAngles)
      fs.writeFileSync(root + "after/slopes.json", JSON.stringify(sweep));
  }
  assert.deepEqual(output.errors, []);
  if (allAngles) {
    sweep.passed = true;
    fs.writeFileSync(
      root + "after/slopes.json",
      JSON.stringify(sweep, null, 1),
    );
  }
  output.passed = true;
} finally {
  save();
  await browser.close();
}
