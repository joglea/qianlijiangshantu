// Exercise vulnerable item entries using the site's registry and a shared
// context, including the previous 104 direct paths. Preserve proof per ID.
import fs from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
import assert from "node:assert/strict";
const root = process.env.QIANLI_CHECK_DIR || "checks/v14/",
  base = "http://127.0.0.1:4190/?review&";
const read = (f) => JSON.parse(fs.readFileSync(f));
const items = read("public/register/items.json").items;
const risk = new Set(
  read("checks/accept12/scan.json")
    .observed.filter((r) => r.jump > 0.01)
    .map((r) => r.id),
);
const old = new Set(Object.keys(read("v7-blocked.json")));
const file = root + "runs.json";
const recheck = process.argv.includes("--stable");
const resume = recheck || process.argv.includes("--resume");
const out =
  resume && fs.existsSync(file)
    ? read(file)
    : { transitions: {}, direct: {}, errors: [], passed: false };
const save = () => fs.writeFileSync(file, JSON.stringify(out, null, 1));
const list = items
  .filter((o) => risk.has(o.id) || old.has(o.id))
  .sort((a, b) => a.world[0] - b.world[0]);
fs.mkdirSync(root + "runs", { recursive: true });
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
    viewport: { width: 768, height: 480 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => out.errors.push(e.message.slice(0, 350)));
  p.on("response", (r) => {
    if (!r.ok() && r.status() !== 304) out.errors.push([r.url(), r.status()]);
  });
  p.on("console", (e) => {
    if (e.type() === "error" || e.text().includes("Close study"))
      out.errors.push(e.text().slice(0, 220));
  });
  const open = async (id) => {
    await p.goto(base + "item=" + id + "&study=close");
    await p.waitForFunction(
      () => window.reviewEntry && window.review().frames > 5,
      null,
      { timeout: 60000 },
    );
    await p.keyboard.press("h");
  };
  async function pose(o, fly) {
    const h = await p.waitForFunction(
      ([id, mode, key]) => {
        const s = window.review();
        return (
          s.subject === id &&
          s.mode === mode &&
          s.presented &&
          !s.missing &&
          !s.finePending &&
          s.rendered.includes(key)
        );
      },
      [o.id, fly ? "fly" : "orbit", o.model.key],
      { timeout: 36000 },
    );
    await h.dispose();
    const s = await p.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
      const s = window.review();
      return {
        subject: s.subject,
        eye: s.eye,
        target: s.target,
        span: s.span,
        yaw: s.yaw,
        clearance: s.eye[1] - s.surface,
        sets: s.sets,
        detail: s.detail,
        failed: s.failed,
        visible: s.visible,
        mode: s.mode,
      };
    });
    assert(
      s.clearance > 0 &&
        s.visible &&
        s.failed.length === 0 &&
        s.subject === o.id,
      o.id + " clearance / model",
    );
    if (!fly) assert(s.sets.includes(o.id), o.id + " no detail");
    return s;
  }
  const diff = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
  async function image(id, k) {
    const bytes = await p.screenshot({
      path: root + "runs/" + id + "-" + k + ".jpg",
      quality: 90,
    });
    const data = await sharp(bytes)
      .greyscale()
      .resize(192, 120)
      .raw()
      .toBuffer();
    const mean = data.reduce((sum, x) => sum + x, 0) / data.length;
    return {
      data,
      sigma: Math.sqrt(
        data.reduce((sum, x) => sum + (x - mean) ** 2, 0) / data.length,
      ),
    };
  }
  let started = false;
  for (const o of list) {
    const id = o.id;
    for (const direct of [false, true]) {
      const book = direct ? out.direct : out.transitions;
      if (!(direct ? old : risk).has(id)) continue;
      if (book[id] && !(recheck && !direct && book[id].mad > 1)) continue;
      console.log("enter", id, direct ? "direct" : "switch");
      if (!started) {
        await open(id);
        started = true;
      }
      await p.evaluate(([id, d]) => window.reviewEntry(id, d), [id, direct]);
      const a = await pose(o, direct);
      if (recheck) await p.waitForTimeout(1350);
      const first = await image(id, direct ? "direct" : "orbit");
      if (direct) book[id] = { ...a, sigma: first.sigma };
      else {
        await p.keyboard.press("f");
        const c = await pose(o, true);
        if (recheck) await p.waitForTimeout(650);
        const last = await image(id, "fly");
        const mad =
          first.data.reduce(
            (sum, x, i) => sum + Math.abs(x - last.data[i]),
            0,
          ) / first.data.length;
        book[id] = {
          a,
          c,
          movement: diff(a.eye, c.eye),
          drift: diff(a.target, c.target),
          mad,
          sigma: last.sigma,
          initialMAD: book[id]?.mad,
        };
      }
      save();
    }
  }
  out.summary = {
    risk: Object.keys(out.transitions).length,
    direct: Object.keys(out.direct).length,
    worst: Math.max(...Object.values(out.transitions).map((q) => q.movement)),
    drift: Math.max(...Object.values(out.transitions).map((q) => q.drift)),
    minClearance: Math.min(
      ...Object.values(out.transitions).map((q) => q.c.clearance),
      ...Object.values(out.direct).map((q) => q.clearance),
    ),
    minSigma: Math.min(
      ...Object.values(out.transitions).map((q) => q.sigma),
      ...Object.values(out.direct).map((q) => q.sigma),
    ),
  };
  console.log(out.summary, out.errors.slice(0, 3));
  assert.equal(out.summary.risk, 133);
  assert.equal(out.summary.direct, 104);
  assert(
    out.summary.worst < 1e-4 &&
      out.summary.drift < 1e-4 &&
      out.summary.minClearance > 0 &&
      out.summary.minSigma > 1,
  );
  assert.deepEqual(out.errors, []);
  out.passed = true;
} finally {
  save();
  await b.close();
}
