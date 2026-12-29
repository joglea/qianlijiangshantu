import { build } from "esbuild";
import assert from "node:assert/strict";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { DataUtils } from "three";
import { packSplats } from "../../splat-pack.js";
const compiled = await build({
  entryPoints: ["cascade.js"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
});
const {
  addCascades,
  landings,
  streams,
  perPool,
  bankMarks,
  stride,
  effectStart,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
const json = (k) => JSON.parse(fs.readFileSync(k + ".json"));
const catalog = json("catalog"),
  falls = json("falls");
const stats = {
  streams: streams.length,
  contacts: landings.length,
  feet: landings.filter((p) => p.terminal).length,
  original: 0,
  extra: 0,
  stages: 0,
  minSpeedRatio: Infinity,
  tiles: {},
};
const emitted = new Set();
for (const [key, rows] of Object.entries(falls)) {
  const raw = gunzipSync(fs.readFileSync("public/atlas/" + key + ".gsp"));
  const origin = catalog.find((q) => q[0] === key)[1];
  const packed = packSplats({ key, data: raw });
  const initial = packed.bytes.slice(0, packed.total * 16);
  const spans = addCascades(key, origin, packed);
  assert.deepEqual(initial, packed.bytes.subarray(0, initial.length));
  const words = new Uint16Array(packed.bytes.buffer);
  let next = packed.n;
  for (const [lo, hi, id, start] of spans) {
    assert(lo === next && hi > lo && hi <= packed.total);
    assert(rows.some((r) => r[0] === start));
    const slot = Math.floor((id - effectStart) / stride);
    assert(landings[slot].start === start);
    emitted.add(slot);
    for (let i = lo; i < hi; i++) {
      for (let j = 0; j < 3; j++) {
        assert(Number.isFinite(DataUtils.fromHalfFloat(words[i * 8 + 2 + j])));
        assert(packed.bytes[i * 16 + 12 + j] > 0);
      }
    }
    next = hi;
  }
  assert(next === packed.total);
  stats.tiles[key] = packed.total - packed.n;
  stats.extra += stats.tiles[key];
  stats.original += rows.reduce((n, [lo, hi]) => n + hi - lo, 0);
}
for (const pool of landings) {
  const stream = streams[pool.stream];
  const c = stream.channels[pool.lane],
    j = pool.level + 1;
  const ref = stream.pools.find(
    (p) => p[6] === pool.level && p[7] === pool.lane,
  );
  assert.equal(pool.x, ref[0] + c.x[j]);
  assert.equal(pool.z, ref[2] + c.z[j]);
  assert.equal(pool.y, c.heights[j]);
  if (!pool.terminal) {
    const next = landings.find(
      (p) => p.stream === pool.stream && p.lane === pool.lane && p.level === j,
    );
    assert(next);
    const d = Math.hypot(next.lip[0] - pool.x, next.lip[1] - pool.z);
    assert(d < pool.width, stream.id + " dry shelf");
    stats.maxJoinRadius = Math.max(stats.maxJoinRadius || 0, d / pool.width);
  }
}
for (const { stops, cycles, channels } of streams) {
  assert(channels.length === 2 || channels.length === 3);
  for (const { x, y, z, heights, width } of channels) {
    assert(width > 0 && width < 1.2);
    assert.equal(x.length, stops.length);
    for (let i = 0; i < heights.length; i++) {
      if (i) assert(heights[i] < heights[i - 1]);
      assert(Math.hypot(x[i], y[i], z[i]) < 8);
    }
  }
  assert(Number.isInteger(cycles));
  for (const { heights } of channels)
    for (let i = 1; i < heights.length; i++) {
      const h = heights[i - 1] - heights[i];
      assert(h > 0);
      const time = (d) => (2 * d) / (Math.sqrt(9 + 50 * d) + 3);
      let dt = Infinity,
        last = 0;
      for (let j = 1; j <= 40; j++) {
        const d = (h * j) / 40,
          t = time(d);
        assert(Math.abs(3 * t + 12.5 * t * t - d) < 1e-6);
        assert(t - last < dt);
        dt = t - last;
        last = t;
      }
      stats.minSpeedRatio = Math.min(
        stats.minSpeedRatio,
        Math.sqrt(9 + 50 * h) / 3,
      );
      stats.stages++;
    }
}
assert.equal(stats.streams, 11);
assert.equal(stats.original, 93720);
assert.equal(stats.contacts, 46);
assert.equal(stats.feet, 28);
assert.equal(stats.stages, 46);
assert.equal(emitted.size, stats.contacts);
assert.equal(stats.extra, perPool * stats.contacts + bankMarks);
stats.passed = true;
console.log(stats);
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v20/") + "geometry.json",
  JSON.stringify(stats, null, 2),
);
