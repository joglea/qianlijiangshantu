import { chromium } from "playwright";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const root = process.env.QIANLI_CHECK_DIR || fileURLToPath(new URL(".", import.meta.url));
const b = await chromium.launch({
  channel: "chromium",
  headless: true,
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const p = await b.newPage({
  viewport: { width: 1024, height: 704 },
  reducedMotion: "reduce",
});
const result = { errors: [] };
p.on("pageerror", (e) => result.errors.push(String(e).slice(0, 180)));
async function read(name) {
  await p.waitForTimeout(850);
  await p.waitForFunction(
    () =>
      window.review && !window.review().missing && !window.review().finePending,
  );
  await p.waitForTimeout(1200);
  const s = await p.evaluate(() => window.review());
  const subset = (t) => s.rendered.filter((k) => k.startsWith(t));
  const v = {
    mode: s.mode,
    eye: s.eye,
    target: s.target,
    radius: s.radius,
    span: s.span,
    yaw: s.yaw,
    mist: s.mist,
    clouds: subset("mist"),
    join: subset("join"),
    rock: subset("rock"),
    peaks: subset("peak"),
    count: s.count,
  };
  console.log(
    name,
    s.eye.map(Math.round),
    s.mode,
    s.mist,
    v.join.length,
    v.clouds.length,
    v.peaks,
  );
  await p.screenshot({ path: root + name + ".jpg", quality: 97 });
  result[name] = v;
  return s;
}
try {
  await p.goto(
    "http://127.0.0.1:4190/?review&item=H-0807-03&view=fly&angle=close",
  );
  await p.waitForSelector("#loading", { state: "hidden", timeout: 35000 });
  await p.keyboard.press("h");
  const initial = await read("start");
  const factor = Math.min(1024 * 1.2, 704 * 1.55) / 5.4;
  const turn = async (yaw, tilt) => {
    const s = await p.evaluate(() => window.review());
    const original = Math.asin((s.eye[1] - s.target[1]) / s.radius);
    await p.mouse.move(799, 320);
    await p.mouse.down();
    await p.mouse.move(
      799 + (s.yaw - yaw) * factor,
      320 + ((tilt - original) * 704) / 3.2,
      { steps: 8 },
    );
    await p.mouse.up();
    await p.waitForTimeout(400);
  };
  await turn(0.31, 0);
  await p.keyboard.down("Shift");
  await p.keyboard.down("w");
  await p.waitForTimeout(1050);
  await p.keyboard.up("w");
  await p.keyboard.up("Shift");
  // Measure both entry paths above the terrain. A fixed duration under
  // load can leave one pose inside the orbit camera's safety clearance.
  if ((await p.evaluate(() => window.review().eye[1])) < 290) {
    await p.keyboard.down("Shift");
    await p.keyboard.down("e");
    try {
      await p.waitForFunction(() => window.review().eye[1] >= 290, null, {
        timeout: 12000,
      });
    } finally {
      await p.keyboard.up("e");
      await p.keyboard.up("Shift");
    }
  }
  const eye = await p.evaluate(() => window.review().eye);
  const delta = eye.map((x, i) => x - [5800, 148, -335][i]);
  await turn(
    Math.atan2(delta[0], delta[2]) +
      (Math.atan2(delta[0], delta[2]) < 0 ? Math.PI * 2 : 0),
    Math.atan2(delta[1], Math.hypot(delta[0], delta[2])),
  );
  const s = await read("from-item");
  await p.keyboard.press("v");
  await read("from-item-off");
  await p.keyboard.press("v");
  const pose = [
    ...s.target,
    s.span,
    (180 / Math.PI) * s.yaw,
    (180 / Math.PI) * Math.asin((s.eye[1] - s.target[1]) / s.radius),
    s.radius / s.span,
  ];
  await p.evaluate((x) => window.aim(x), pose);
  await p.keyboard.press("f");
  const d = await read("from-scene");
  result.distance = Math.hypot(...s.eye.map((x, i) => x - initial.eye[i]));
  result.eyeDifference = Math.hypot(...s.eye.map((x, i) => x - d.eye[i]));
  await p.keyboard.press("v");
  await read("from-scene-off");
  console.log(result.distance, result.eyeDifference);
} finally {
  fs.writeFileSync(root + "same.json", JSON.stringify(result, null, 1));
  await b.close();
}
