// Standard 3D Gaussian Splatting PLY with DC coefficients only.
// Keep the same Y-up axes as the scene. Each object is local to its own bounding box.
import { PackedSplats } from "@sparkjsdev/spark";
import { gunzipSync } from "node:zlib";
import fs from "node:fs";
import assert from "node:assert/strict";
const data = JSON.parse(fs.readFileSync("public/register/items.json"));
const dir = "checks/ply/";
fs.mkdirSync(dir, { recursive: true });
const fields =
  "x y z nx ny nz f_dc_0 f_dc_1 f_dc_2 opacity scale_0 scale_1 scale_2 rot_0 rot_1 rot_2 rot_3".split(
    " ",
  );
const transform = [],
  c0 = 0.28209479177387814;
for (const o of data.items.filter((o) => o.type === "M")) {
  const m = o.model,
    n = m.count,
    cap = Math.ceil(n / 2048) * 2048;
  const bytes = gunzipSync(fs.readFileSync("public/atlas/" + m.key + ".gsp"));
  assert.equal(bytes.length, 16 * n);
  const raw = new Uint8Array(cap * 16);
  for (let k = 0; k < 16; k++)
    for (let i = 0; i < n; i++) raw[i * 16 + k] = bytes[k * n + i];
  const gs = new PackedSplats({
    packedArray: new Uint32Array(raw.buffer),
    numSplats: n,
    maxSplats: cap,
  });
  const header = [
    "ply",
    "format binary_little_endian 1.0",
    "comment " + o.id + " 3DGS Y-up, local space",
    "element vertex " + n,
    ...fields.map((f) => "property float " + f),
    "end_header",
    "",
  ].join("\n");
  const floats = new Float32Array(17 * n);
  const [ox, oy, oz] = m.origin.map((x, k) => x - m.center[k]);
  gs.forEachSplat((i, p, s, q, alpha, color) => {
    let k = i * 17;
    floats[k++] = p.x + ox;
    floats[k++] = p.y + oy;
    floats[k++] = p.z + oz;
    k += 3;
    floats[k++] = (color.r - 0.5) / c0;
    floats[k++] = (color.g - 0.5) / c0;
    floats[k++] = (color.b - 0.5) / c0;
    floats[k++] = Math.log(alpha / (1 - alpha));
    floats[k++] = Math.log(s.x);
    floats[k++] = Math.log(s.y);
    floats[k++] = Math.log(s.z);
    floats[k++] = q.w;
    floats[k++] = q.x;
    floats[k++] = q.y;
    floats[k++] = q.z;
  });
  const file = o.id + ".ply";
  fs.writeFileSync(dir + file, header);
  fs.appendFileSync(dir + file, new Uint8Array(floats.buffer));
  transform.push({
    id: o.id,
    name: o.name,
    scope: o.scope,
    file,
    translation: m.center,
    extent: m.size,
    gaussians: n,
    sourceBox: o.box,
  });
  gs.dispose();
}
assert.equal(transform.length, 128);
fs.writeFileSync(dir + "positions.json", JSON.stringify(transform, null, 2));
console.log(transform.length, "PLY objects");
