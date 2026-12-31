import assert from "node:assert/strict";
import { flightOrder } from "../../flight-order.js";
let t = 0,
  ready = false,
  flush = 0;
const original = globalThis.performance;
const gl = {
  TIMEOUT_EXPIRED: 37147,
  fenceSync() {
    return {};
  },
  clientWaitSync(_a, _b, ms) {
    assert.equal(ms, 0);
    return ready ? 37146 : this.TIMEOUT_EXPIRED;
  },
  deleteSync() {},
  flush() {
    flush++;
  },
};
try {
  globalThis.performance = { now: () => t };
  const queue = flightOrder(gl);
  queue.end(true, false, false, true, true);
  t = 48;
  ready = true;
  assert(queue.ready(), "normal waterfall pace");
  queue.end(true, false, false, true, true);
  ready = false;
  t += 64;
  assert(!queue.ready());
  t += 16;
  ready = true;
  assert(!queue.ready(), "allow a late waterfall frame to be presented");
  t += 16;
  assert(queue.ready(), "resume on the next tick");
  queue.end(true, false, true, false);
  t += 97;
  assert(queue.ready(), "no delay on an interactive turn");
  assert.equal(flush, 3);
  queue.end(true, false, false, true, true);
  ready = false;
  t += 500;
  assert(queue.ready(), "lost fence recovery");
  console.log("Stationary waterfall pacing, orbit and fence recovery passed");
} finally {
  globalThis.performance = original;
}
