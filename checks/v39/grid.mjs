import assert from "node:assert/strict";
import fs from "node:fs";
import { DataUtils } from "three";
import { indexCentres, visibleBins } from "../../order-grid.js";
import { closeFlight } from "../../lens.js";
const opts = { span: 64, flight: true };
assert(closeFlight(opts, 1200));
assert(!closeFlight({ ...opts, objectKey: "V-0802" }, 1200));
assert(!closeFlight({ ...opts, span: 110 }, 1200));
assert(!closeFlight({ ...opts, flight: false }, 1200));
assert(!closeFlight(opts, 390));
// A brute-force point/plane check independent of the enclosing spheres.
// Include negative coordinates, wrapped bucket indices and the spray margin.
const n = 56000,
  data = new Uint8Array(n * 16),
  h = new Uint16Array(data.buffer);
let seed = 451;
const rand = () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < n; i++)
  for (let j = 0; j < 3; j++)
    h[i * 8 + 2 + j] = DataUtils.toHalfFloat(
      (rand() - 0.5) * [1280, 420, 2060][j],
    );
const grid = indexCentres(data, n),
  origin = [9933, 107, -33];
let checked = 0;
for (let angle = 0; angle < 360; angle += 15)
  for (const pad of [2, 23]) {
    const a = (angle * Math.PI) / 180,
      b = 0.6 * Math.cos(a * 3),
      sa = Math.sin(a),
      ca = Math.cos(a),
      sb = Math.sin(b),
      cb = Math.cos(b);
    const eye = [10150 - angle, 127, 84],
      right = [ca, 0, -sa],
      up = [-sa * sb, cb, -ca * sb],
      back = [sa * cb, sb, ca * cb];
    const tan = 0.21 + rand() * 0.41,
      aspect = 0.5 + rand() * 1.4;
    const keep = new Uint8Array(n);
    visibleBins(
      grid,
      origin,
      { eye, right, up, back, tan, aspect },
      pad,
      (l, r) => {
        for (let j = l; j < r; j++) keep[grid.ids[j]] = 1;
      },
    );
    for (let i = 0; i < n; i++) {
      const x = origin[0] + DataUtils.fromHalfFloat(h[i * 8 + 2]) - eye[0],
        y = origin[1] + DataUtils.fromHalfFloat(h[i * 8 + 3]) - eye[1],
        z = origin[2] + DataUtils.fromHalfFloat(h[i * 8 + 4]) - eye[2];
      const dot = (v) => x * v[0] + y * v[1] + z * v[2],
        d = -dot(back);
      if (
        d + pad > 0 &&
        Math.abs(dot(right)) <=
          d * tan * aspect + pad * Math.hypot(1, tan * aspect) &&
        Math.abs(dot(up)) <= d * tan + pad * Math.hypot(1, tan)
      ) {
        assert(keep[i]);
        checked++;
      }
    }
  }
assert(checked > 100000);
console.log(checked, "centres inside guard");
const root = process.env.QIANLI_CHECK_DIR || "checks/v39/";
for (const tag of process.argv.slice(2)) {
  const run = JSON.parse(fs.readFileSync(root + tag + "-rapid.json"));
  assert(run.passed && run.water && run.delay === 350);
  for (const { rows, stats } of run.tests) {
    assert(
      stats.draws > 30 && stats.travel > 1100 && stats.settled && !stats.gaps,
    );
    for (const row of rows) {
      assert.equal(row.grid, row.span < 110);
      if (row.grid) assert(row.submitted > 0 && row.submitted <= row.splats);
      assert(
        row.order.width === 1560 &&
          row.order.height === 1014 &&
          row.order.depth <= 2,
      );
    }
    console.log(tag, stats.start, stats.draws, stats.drawP95, stats.drawWorst);
  }
}
