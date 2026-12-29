import fs from "node:fs";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
const root = process.env.QIANLI_CHECK_DIR || fileURLToPath(new URL(".", import.meta.url)),
  base = "http://127.0.0.1:4190/?review&";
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
  viewport: { width: 1280, height: 800 },
  reducedMotion: "reduce",
});
const results = { errors: [], pairs: [] };
p.on("pageerror", (e) => results.errors.push(String(e).slice(0, 250)));
const frame = async () => {
  await p.waitForFunction(
    () =>
      window.review &&
      !window.review().missing &&
      !window.review().finePending &&
      window.review().frames > 4,
    null,
    { timeout: 50000 },
  );
  await p.waitForTimeout(1200);
  const s = await p.evaluate(() => window.review());
  return {
    eye: s.eye,
    yaw: (s.yaw * 180) / Math.PI,
    span: s.span,
    depth: s.radius,
    target: s.target,
    mode: s.mode,
    ground: s.surface,
    sets: s.sets,
    failed: s.failed,
    fine: s.rendered.filter((k) => k.startsWith("peak")),
  };
};
const open = async (id) => {
  await p.goto(base + "item=" + id);
  await frame();
  await p.keyboard.press("h");
};
const photo = async (k) => {
  const a = await frame();
  await p.screenshot({ path: root + k + ".jpg", quality: 93 });
  return a;
};
function save(id, a, c) {
  const diff = (x, y) => Math.hypot(...x.map((q, i) => q - y[i]));
  const row = {
    id,
    a,
    c,
    eyeMotion: diff(c.eye, a.eye),
    targetMotion: diff(c.target, a.target),
  };
  results.pairs.push(row);
  fs.writeFileSync(root + "pairs.json", JSON.stringify(results, null, 1));
  console.log(
    id,
    a.yaw,
    c.yaw,
    a.depth,
    c.depth,
    a.span,
    c.span,
    row.eyeMotion,
    row.targetMotion,
  );
}
try {
  for (const [id, start] of [
    ["M-0206", 79],
    ["M-0511", 144],
    ["M-0801", 183],
  ]) {
    await open(id + "&angle=back");
    const initial = await frame();
    let d = Math.log(24 / initial.span) / 0.0016;
    await p.mouse.move(430, 365);
    while (Math.abs(d) > 0.04) {
      let v = Math.min(171, Math.max(-171, d));
      d -= v;
      await p.mouse.wheel(0, v);
      await p.waitForTimeout(90);
    }
    const px = (((800 * 1.55) / 5.4) * Math.PI) / 180;
    const right = 430 + (initial.yaw - start) * px;
    await p.mouse.down();
    await p.mouse.move(right, 365, { steps: 4 });
    const a = await photo(id + "-a");
    await p.mouse.move(right - px, 365);
    const c = await photo(id + "-b");
    await p.mouse.up();
    save(id, a, c);
  }
  for (const id of ["T-0644-05", "H-0807-03", "B-0606", "H-0704-04"]) {
    await open(id + "&study=close");
    const a = await photo(id + "-a");
    await p.keyboard.press("f");
    const c = await photo(id + "-b");
    save(id, a, c);
  }
  results.complete = true;
} finally {
  fs.writeFileSync(root + "pairs.json", JSON.stringify(results, null, 1));
  await b.close();
}
