// The old hold consumed an extra one or two callbacks *after* a late
// waterfall draw completed. A live view must resume on the first free slot.
import assert from "node:assert/strict";
import { flightOrder } from "../../flight-order.js";
const clock = globalThis.performance;
try {
  let t = 0,
    done = false;
  globalThis.performance = { now: () => t };
  const q = flightOrder({
    TIMEOUT_EXPIRED: 37147,
    fenceSync: () => ({}),
    clientWaitSync: (_, flag, timeout) => {
      assert.equal(timeout, 0);
      return done ? 37146 : 37147;
    },
    deleteSync() {},
  });
  q.end(true, false, false, true, true);
  for (t of [16, 32, 49, 65, 81]) assert.equal(q.ready(), false);
  done = true;
  t = 92;
  assert(q.ready(), "lost a presentable waterfall callback at 92 ms");
  q.end(true, false, false, true, true);
  done = false;
  t += 6;
  assert(!q.ready(), "do not stack an extra draw on a late GPU");
  done = true;
  t += 24;
  assert(q.ready());
  q.end(true, true);
  t += 60;
  assert(q.ready());
  q.end(true, true);
  done = false;
  t += 23;
  assert(
    !q.ready(),
    "do not pair two expensive submissions at the start of a sprint",
  );
  t += 17;
  assert(q.ready(), "still permit overlap after a measured lead");
  q.end(true, true);
  t += 110;
  assert(!q.ready(), "never admit a third pending frame after a slow start");
  const flight = flightOrder({
    TIMEOUT_EXPIRED: 37147,
    fenceSync: () => ({}),
    deleteSync() {},
    clientWaitSync: () => 37147,
  });
  flight.end(true, true, false, false, false, true);
  t += 17;
  assert(
    !flight.ready(true),
    "avoid back-to-back submissions during a pending sort",
  );
  t += 34;
  assert(flight.ready(true), "allow overlap while still awaiting the sort");
  assert(flight.ready(false), "keep the normal fast path without a sort");
  console.log("Late waterfall resumes immediately, single submission retained");
} finally {
  globalThis.performance = clock;
}
