import { orbitPose } from "../../lens.js";
import { gunzipSync } from "node:zlib";
import fs from "node:fs";
import { build } from "esbuild";
const bytes = gunzipSync(fs.readFileSync("public/atlas/ground.gsz"));
const b = await build({
  entryPoints: ["atlas.js"],
  format: "esm",
  platform: "browser",
  bundle: true,
  write: false,
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
const atlas = new Atlas();
atlas.ground = new Uint16Array(
  bytes.buffer,
  bytes.byteOffset,
  bytes.length / 2,
);
const all = JSON.parse(fs.readFileSync("public/register/items.json")).items;
const rad = Math.PI / 180;
function test([x, y, z], span, yaw, tilt, subjectSize) {
  const s = {
    radius: span * 2.35,
    span,
    target: { x, y, z },
    yaw: yaw * rad,
    tilt: tilt * rad,
    subjectSize,
  };
  const a = orbitPose(s, atlas);
  const d = a.radius * Math.cos(a.tilt);
  const eye = [
    x + Math.sin(s.yaw) * d,
    y + a.radius * Math.sin(a.tilt),
    z + Math.cos(s.yaw) * d,
  ];
  const margin = subjectSize
    ? Math.min(3.6, Math.max(0.68, span * 0.069))
    : 3.6;
  const h = Math.max(1.1, atlas.height(eye[0], eye[2]) + margin);
  const jump = Math.max(0, h - eye[1]);
  return {
    yaw,
    r: a.radius,
    tilt: a.tilt / rad,
    eye,
    jump,
    ratio: jump / span,
  };
}
const peaks = JSON.parse(fs.readFileSync("peaks.json"));
const rows = [];
for (const [code, m] of Object.entries(peaks)) {
  let record = { code, delta: 0 },
    prev,
    maxRatio = 1;
  const span = 24;
  for (let yaw = 0; yaw <= 360; yaw++) {
    const s = test(m.center, span, yaw, 22);
    if (prev) {
      const delta = Math.abs(prev.r - s.r);
      const ratio = Math.max(prev.r, s.r) / Math.min(prev.r, s.r);
      maxRatio = Math.max(maxRatio, ratio);
      if (delta > record.delta) record = { code, delta, ratio, prev, s };
    }
    prev = s;
  }
  rows.push({ ...record, maxRatio });
}
const objects = [];
for (const o of all) {
  if (o.scope !== "单件" || !"THB".includes(o.type) || !o.model) continue;
  const [w, h, d] = o.model.size;
  const span =
    Math.max(((w + 0.29 * d) * 1.19) / 1.455, (h + 0.32 * d) * 1.32, 3.5) *
    0.26914;
  const state = test(o.world, span, 12, 18, o.model.size);
  objects.push({ id: o.id, span, ...state });
}
const observed = objects.sort((a, b) => b.ratio - a.ratio);
const biggest = rows.sort((a, b) => b.delta - a.delta);
const summary = {
  count: objects.length,
  below: observed.filter((q) => q.jump > 0.01).length,
  overSpan: observed.filter((q) => q.ratio > 1).length,
  overTwo: observed.filter((q) => q.ratio > 2).length,
  largeChanges: biggest.filter((v) => v.delta > 30).length,
};
const details = { summary, biggest, observed };
summary.largeRatios = biggest.filter((q) => q.maxRatio > 2).length;
console.log(summary, observed.slice(0, 2), biggest.slice(0, 2));
console.log(
  observed.filter((o) =>
    ["H-0704-04", "T-0302-34", "B-0503", "B-0607"].includes(o.id),
  ),
);
fs.writeFileSync((process.env.QIANLI_CHECK_DIR || "checks/v14/") + "scan.json", JSON.stringify(details, null, 1));
