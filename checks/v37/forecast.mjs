// Replay a miss, an early response and a reversal using the actual worker
// algorithm. A wrong camera may share pigment, never the projected patch.
import { strict as assert } from "node:assert";
import { DataUtils } from "three";
import { StoneForecast } from "../../stone-forecast.js";
import { partition } from "../../stone-cells.js";
const source = {
  name: "peak0906",
  bytes: new Uint8Array(16 * 24),
  origin: [4300, 110, 310],
  front: 9,
  terrain: false,
  memory: new Map(),
};
for (let i = 0; i < 24; i++) {
  const j = 16 * i;
  source.bytes.set([93, 108, 98, 220], j);
  const h = new Uint16Array(source.bytes.buffer, j + 4, 3);
  h.set(
    [(i % 6) - 3, Math.floor(i / 6) - 2, 0].map((x) =>
      DataUtils.toHalfFloat(x),
    ),
  );
  source.bytes.set([126, 138, 145, 138, 125, 31], j + 10);
}
const msgs = [],
  replies = [];
globalThis.self = {
  postMessage(data, list) {
    replies.push(structuredClone(data, { transfer: list }));
  },
};
await import("../../forecast.worker.js");
globalThis.Worker = class {
  postMessage(data, list) {
    msgs.push(structuredClone(data, { transfer: list }));
  }
  terminate() {}
};
const f = new StoneForecast(),
  stats = {},
  meshes = [{ uuid: "peak:one" }];
const view = {
  eye: [4300, 110, 331],
  right: [1, 0, 0],
  up: [0, 1, 0],
  back: [0, 0, 1],
  pixels: 1014,
  span: 17,
  tan: 0.35,
  aspect: 1.5,
  budget: 8192,
  ortho: false,
};
const plan = (tag) =>
  f.plan([source], meshes, view, null, stats, { tag, predicted: view });
for (const key of ["a", "a", "b", "c", "d"]) plan(key);
assert.deepEqual(
  msgs.map((t) => t.tag),
  ["a", "b", "c"],
);
assert.equal(f.take("a"), undefined);
for (const data of msgs) self.onmessage({ data });
for (const data of replies.reverse()) {
  assert(!data.error, data.error);
  f.receive(data, stats);
}
assert(stats.prepared > 0 && source.memory.size > 0);
assert.equal(f.take("other"), undefined);
const patch = f.take("b");
assert(patch.count > 0);
assert.equal(f.take("b"), undefined);
const fresh = (next) => partition([{ ...source, memory: new Map() }], next);
const same = fresh(view);
assert.equal(patch.count, same.count);
assert.deepEqual(patch.spans, same.spans);
assert.deepEqual(new Uint8Array(patch.buffer), new Uint8Array(same.buffer));
const turned = { ...view, eye: [4306, 110, 331] };
const actual = partition([source], turned),
  expected = fresh(turned);
assert(actual.reused > 0 && actual.count === expected.count);
assert.deepEqual(
  new Uint8Array(actual.buffer),
  new Uint8Array(expected.buffer),
);
plan("d");
f.clear();
f.receive(replies[0], stats);
assert(!f.pending.size && !f.ready.size && !f.known.size);
console.log(
  "Exact transfer, bounded queue, rebase and stale reply checks passed",
  same.count,
  actual.reused,
);
