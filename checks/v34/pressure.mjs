import assert from "node:assert/strict";
import { flightOrder } from "../../flight-order.js";

const original = globalThis.performance;
let time = 0;
const pending = [];
const gl = {
  TIMEOUT_EXPIRED: 37147,
  fenceSync() {
    const sync = { done: false };
    pending.push(sync);
    return sync;
  },
  clientWaitSync(sync, _flags, timeout) {
    assert.equal(timeout, 0);
    return sync.done ? 37146 : 37147;
  },
  deleteSync(sync) {
    assert.equal(pending.shift(), sync);
  },
};
try {
  globalThis.performance = { now: () => time };
  const q = flightOrder(gl);
  q.end(true, false, false, true, true);
  time = 16;
  assert(!q.ready(), "No second stationary pass before the fence");
  pending[0].done = true;
  assert(q.ready(), "Do not delay the first free slot");
  q.end(true, false, true);
  time += 16;
  assert(q.ready(), "Orbit sort and draw may overlap");
  q.end(true, false, true);
  time += 160;
  pending[0].done = true;
  assert(q.ready(), "Second draw already in progress for 160ms");
  q.end(true, false, true);
  pending[0].done = true;
  time += 8;
  assert(!q.ready(), "No adjacent burst when both fences took over 100ms");
  time += 50;
  assert(q.ready(), "Do not serialize all rotations under load");
  q.end(true, false, true);
  assert(!q.ready(), "Never queue a third draw");
  pending.forEach((s) => (s.done = true));
  assert(q.ready());
  assert.equal(pending.length, 0);
  console.log("Waterfall backpressure and heavy orbit spacing passed");
} finally {
  globalThis.performance = original;
}
