import { flightOrder } from "../../flight-order.js";
import assert from "node:assert/strict";
let time = 0,
  retired = 0;
const gl = {
  TIMEOUT_EXPIRED: 37147,
  SYNC_GPU_COMMANDS_COMPLETE: 37143,
  fenceSync: () => ({ ready: false }),
  clientWaitSync: (sync, flags, timeout) => {
    assert.equal(flags, 0);
    assert.equal(timeout, 0);
    return sync.ready ? 37146 : 37147;
  },
  deleteSync: () => retired++,
};
const clock = globalThis.performance;
try {
  globalThis.performance = { now: () => time };
  const order = flightOrder(gl);
  let issued;
  gl.fenceSync = () => (issued = { ready: false });
  assert(order.ready());
  order.end(true, false, false, true);
  time += 50;
  issued.ready = true;
  assert(order.ready());
  order.end(true, false, false, true);
  time += 32;
  assert(
    !order.ready(),
    "Do not queue another complete object scene under pressure",
  );
  issued.ready = true;
  assert(order.ready());
  order.end(true, false, true, false);
  time += 8;
  assert(order.ready(), "An orbit can overlap one queued draw");
  order.end(true, false, true, false);
  assert(!order.ready(), "No third draw");
  time += 490;
  assert(order.ready(), "Allow recovery from an abandoned fence");
  assert.equal(retired, 4);
  console.log("Subject, orbit, and expired GPU fences passed");
} finally {
  globalThis.performance = clock;
}
