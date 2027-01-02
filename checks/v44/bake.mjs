import fs from "node:fs";
import { relief } from "../../scroll/relief.js";
import { row } from "../../valley/survey.js";
import assert from "node:assert/strict";
const model = JSON.parse(fs.readFileSync("public/scroll/model.json", "utf8"));
const { parts, plant, ground } = relief(model);
let vertices = 0,
  maxDrift = 0,
  total = 0,
  highest = 0,
  bad = [];
const named = parts.filter((x) => x.main);
assert.equal(new Set(named.map((x) => x.id)).size, 128);
for (const { id, n, m, p, info, indices, peak, cap, main, palette } of parts) {
  for (const a of [p, info]) assert(a.every(Number.isFinite));
  if (!main) continue;
  assert.equal(palette.length, 5);
  vertices += p.length / 3;
  highest = Math.max(highest, p[3 * peak + 1]);
  maxDrift = Math.max(
    maxDrift,
    Math.abs(row(p[3 * peak + 1], p[3 * peak + 2]) - cap),
  );
  let edges = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const x = indices[i + a],
        y = indices[i + ((a + 1) % 3)];
      assert(x !== y && x < p.length / 3);
      const k = Math.min(x, y) * 100000 + Math.max(x, y);
      const e = edges.get(k) || 0;
      edges.set(k, e + (x < y ? 1 : 3));
    }
  }
  for (const v of edges.values()) assert.equal(v, 4, id);
  for (let i = 0; i <= n; i++)
    assert(p[3 * i + 1] < 0 && p[3 * ((2 * m + 2) * (n + 1) + i) + 1] < 0);
  if (ground(p[3 * peak], p[3 * peak + 2]) > p[3 * peak + 1] + 0.5)
    bad.push(id);
  total += indices.length / 3;
}
console.log({ vertices, total, highest, maxDrift, overlap: bad });
assert(maxDrift < 0.001);
assert.deepEqual(bad, []);
for (let type of ["H", "T", "V", "Q"]) {
  let a = model.objects.filter((o) => o.type === type);
  console.log(type, a.length, a.filter((o) => plant(o.x, o.v)).length);
}
