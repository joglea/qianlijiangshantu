// Compose unretouched screen captures from zoom-live and landscape11.
import sharp from "sharp";
import fs from "node:fs";
import assert from "node:assert/strict";
const root = "checks/v11/";
const read = (name) => JSON.parse(fs.readFileSync(root + name + ".json"));
const a = read("before/zoom"),
  b = read("after/zoom");
const pre = read("before-sweep").summary,
  current = read("after-sweep").summary;
const ground = read("clearance"),
  gestures = read("gestures"),
  gorges = read("gorges");
const left = read("before/landscape"),
  right = read("after/landscape");
assert(
  pre.samples === current.samples &&
    current.downshifts === 0 &&
    current.missed === 0,
);
assert(
  ground.passed && gestures.passed && gorges.passed && right.passed && b.passed,
);
assert(Object.keys(a.runs).length === 7 && Object.keys(b.runs).length === 7);
assert(
  gestures.tests.length === 8 &&
    gestures.tests.every((t) => t.steps.every((s) => s.full)),
);
const from = (x) => Math.min(...x.runs.orbit.map((r) => r.clearance));
assert(from(a) < 0 && from(b) > 0);
const still = [];
for (const [key, v] of Object.entries(left.views)) {
  const w = right.views[key];
  if (
    ["target", "span", "eye"].every(
      (k) => JSON.stringify(v[k]) === JSON.stringify(w[k]),
    )
  )
    still.push(key);
}
for (const stop of ["peak", "side", "backrange"]) {
  assert(still.includes(stop));
  const c = right.views[stop + "-clear"],
    m = right.views[stop];
  assert(!c.mist.length && m.mist.length && m.join.length);
  assert.deepEqual(c.eye, m.eye);
}
let visits = 0;
for (const key of Object.keys(b.runs)) {
  const records = b.runs[key];
  assert(records.every((x) => x.full));
  visits += records.length;
  if (key.startsWith("phone")) {
    assert(!a.runs[key][1].full);
    for (const i of [0, 1]) {
      assert(
        a.runs[key][i].eye.every(
          (v, j) => Math.abs(v - records[i].eye[j]) < 1e-8,
        ),
      );
      assert(Math.abs(a.runs[key][i].span - records[i].span) < 1e-8);
    }
  }
}
const summary = {
  pre,
  current,
  fullPoses: visits,
  dropEvents: [a.down.length, b.down.length],
  gaps: [a.gaps.length, b.gaps.length],
  orbitMin: [from(a), from(b)],
  ground,
  still,
  gestures: gestures.tests.map((t) => [
    t.id,
    t.touch,
    t.ratio,
    t.pivotDrift,
    t.returnError,
  ]),
  terrain: gorges.summary,
};
const text = (str, x, y, size, ink = "#204139", weight = "normal") =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  ink +
  '" font-size="' +
  size +
  '" font-weight="' +
  weight +
  '">' +
  str +
  "</text>";
const canvas = async (name, w, h, ink, parts) => {
  const svg =
    '<svg width="' +
    w +
    '" height="' +
    h +
    '" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f4ecd8"/><g font-family="Microsoft YaHei, SimSun, sans-serif">' +
    ink +
    "</g></svg>";
  const output = await sharp(Buffer.from(svg))
    .composite(parts)
    .jpeg({ quality: 97, chromaSubsampling: "4:4:4" })
    .toBuffer();
  fs.writeFileSync(root + name + ".jpg", output);
  if (w > 1100)
    await sharp(output)
      .resize(1040)
      .jpeg({ quality: 94 })
      .toFile(root + name + "-small.jpg");
};
let labels =
  text("千里江山图    /    缩放复验", 22, 40, 24, "#244637", "bold") +
  text("M-0803    ·    390 × 844    ·    原尺寸局部", 497, 40, 16, "#805333");
labels += text("第十版", 22, 85, 21) + text("第十一版", 423, 85, 21);
assert(read("pair").passed);
const cells = [];
for (const i of [0, 1]) {
  labels += text(
    i ? "轻推滚轮，放大约 1.3%" : "放大前，两版都加载精细山体",
    22,
    117 + i * 418,
    17,
    "#815334",
  );
  labels += text(
    i ? "左图切回简化山体，右图保留山脊与皴纹" : "同一观察点与镜头角度",
    423,
    117 + i * 418,
    17,
    "#50634c",
  );
  for (const [j, v] of ["before", "after"].entries()) {
    const clip = await sharp(root + v + "/settled-" + i + ".jpg")
      .extract({ left: 0, top: 318, width: 390, height: 365 })
      .png()
      .toBuffer();
    cells.push({ input: clip, top: 131 + i * 418, left: 22 + 401 * j });
  }
}
await canvas("zoom", 835, 936, labels, cells);
async function sheet(name, rows) {
  const W = 1140,
    H = 778;
  const parts = [];
  let mark =
    text("第十版", 32, 52, 33, "#1e423c", "bold") +
    text("第十一版", 1190, 52, 33, "#1e423c", "bold");
  for (const [i, [id, label]] of rows.entries()) {
    mark += text(label, 32, 107 + i * (H + 69), 28, "#7c5137");
    for (const [j, v] of ["before", "after"].entries()) {
      const input = await sharp(root + v + "/" + id + ".jpg")
        .resize(W, H, {
          fit: "contain",
          background: "#f4ecd8",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer();
      parts.push({ input, left: 32 + j * (W + 18), top: 129 + i * (H + 69) });
    }
  }
  await canvas(name, W * 2 + 82, 93 + rows.length * (H + 69), mark, parts);
}
await sheet("valley", [
  ["peak", "主峰背坡    /    两版同机位"],
  ["side", "山脚交界    /    两版同机位"],
  ["backrange", "远山与谷间云气    /    两版同机位"],
]);
await sheet("rock", [
  [
    "orbit-6",
    "M-0801    /    同一起点、相同滚轮输入，右图在山壁前改用镜头放大",
  ],
  ["orbit-8", "M-0801    /    再放大两档，观察细皴和青绿颗粒"],
]);
fs.writeFileSync(
  root + "proof.json",
  JSON.stringify({ summary, passed: true }, null, 1),
);
console.log(summary);
