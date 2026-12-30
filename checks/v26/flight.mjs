// Exercise the flight scheduler without assuming a particular GPU's speed.
// The paired browser tests independently measure actual submission intervals.
import { flightOrder } from "../../flight-order.js";
import assert from "node:assert/strict";
import fs from "node:fs";
let now = 0;
const outstanding = new Set();
const gpu = {
  SYNC_GPU_COMMANDS_COMPLETE: 1,
  TIMEOUT_EXPIRED: 2,
  fenceSync(kind, flags) {
    assert.equal(kind, this.SYNC_GPU_COMMANDS_COMPLETE);
    assert.equal(flags, 0);
    const s = { status: this.TIMEOUT_EXPIRED };
    outstanding.add(s);
    return s;
  },
  clientWaitSync(s, flags, timeout) {
    assert(outstanding.has(s));
    assert.equal(flags, 0);
    assert.equal(timeout, 0);
    return s.status;
  },
  deleteSync(s) {
    assert(outstanding.delete(s));
  },
};
const saved = Object.getOwnPropertyDescriptor(globalThis, "performance");
try {
  Object.defineProperty(globalThis, "performance", {
    value: { now: () => now },
    configurable: true,
  });
  const q = flightOrder(gpu);
  q.end(false, false);
  assert.equal(outstanding.size, 0);
  q.end(true, true);
  assert(q.ready());
  now = 15;
  q.end(true, true);
  assert(!q.ready());
  now = 80;
  assert(!q.ready());
  const [first, second] = outstanding;
  first.status = 3; // signaled
  assert(q.ready());
  assert.equal(outstanding.size, 1);
  assert.equal(q.stats.age, 80);
  q.end(true, false);
  second.status = 3;
  assert(!q.ready()); // high latency before another launch
  assert.equal(outstanding.size, 1);
  now = 561;
  assert(q.ready()); // timed out
  assert.equal(outstanding.size, 0);
  q.end(true, true);
  [...outstanding][0].status = 4; // wait failed
  assert(q.ready());
  assert.equal(outstanding.size, 0);
  for (const tick of [1000 / 60, 1000 / 90, 1000 / 120]) {
    const fast = flightOrder(gpu);
    for (let i = 0; i < 20; i++) {
      now += tick;
      assert(fast.ready());
    }
    fast.end(true, true);
    now += tick;
    assert(fast.ready());
    fast.end(true, true);
    now += tick;
    assert(!fast.ready()); // even with credit the queue never grows to three
    const head = [...outstanding][0];
    now += tick;
    head.status = 3;
    assert(fast.ready());
    fast.end(true, true);
    now += tick;
    [...outstanding][0].status = 3;
    assert(fast.ready()); // the next tick is within the measured cadence
    for (const fence of outstanding) fence.status = 3;
    assert(fast.ready());
    assert.equal(outstanding.size, 0);
  }
  gpu.fenceSync = () => null;
  q.end(true, true);
  assert(q.ready());
  assert.equal(q.stats.issued, 4);
  assert.equal(q.stats.blocked, 3);
  fs.writeFileSync(
    (process.env.QIANLI_CHECK_DIR || "checks/v26/") + "flight.json",
    JSON.stringify({ passed: true, stats: q.stats }),
  );
} finally {
  Object.defineProperty(globalThis, "performance", saved);
}
console.log("Flight fences passed");
