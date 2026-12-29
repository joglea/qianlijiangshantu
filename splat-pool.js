import { packSplats } from "./splat-pack.js";

// Let Spark's sort worker keep a core. Restrict the total number of
// unpackers on phones, where parallel allocations can exhaust memory.
const pool = [];
let serial = 0,
  disabled = false;
export const packingStats = { jobs: 0, finished: 0, fallbacks: 0 };
function start() {
  const worker = new Worker(
    new URL("./splat-pack.worker.js", import.meta.url),
    { type: "module" },
  );
  const lane = { worker, busy: 0, pending: new Map() };
  worker.onmessage = ({ data: { id, packed, error } }) => {
    const task = lane.pending.get(id);
    if (!task) return;
    lane.pending.delete(id);
    lane.busy -= task.cost;
    if (error) task.reject(new Error(error));
    else {
      packingStats.finished++;
      task.resolve(packed);
    }
  };
  // A failed worker transfers ownership of no output. An affected job
  // reacquires its inputs only if its buffers have already been detached.
  worker.onerror = worker.onmessageerror = (event) => {
    event.preventDefault?.();
    disabled = true;
    worker.terminate();
    for (const task of lane.pending.values()) task.resolve(null);
    lane.pending.clear();
    lane.busy = 0;
  };
  pool.push(lane);
  return lane;
}
function submit(records) {
  const capacity =
    navigator.hardwareConcurrency >= 6 && innerWidth >= 700 ? 2 : 1;
  const arrays = Object.values(records).filter((a) => a instanceof Uint8Array);
  const cost = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  let lane = pool.reduce(
    (best, q) => (!best || q.busy < best.busy ? q : best),
    null,
  );
  try {
    if (!lane || (lane.busy && pool.length < capacity)) lane = start();
  } catch {
    disabled = true;
    return null;
  }
  return new Promise((resolve, reject) => {
    const id = ++serial;
    lane.pending.set(id, { resolve, reject, cost });
    lane.busy += cost;
    try {
      lane.worker.postMessage(
        { id, records },
        arrays.map((a) => a.buffer),
      );
      packingStats.jobs++;
    } catch {
      lane.pending.delete(id);
      lane.busy -= cost;
      resolve(null);
    }
  });
}
export async function prepareRecords(records, reload) {
  const n = records.range?.count ?? records.data.byteLength / 16;
  if (disabled || typeof Worker === "undefined" || n < 32768)
    return packSplats(records);
  const result = await submit(records);
  if (result) return result;
  packingStats.fallbacks++;
  return packSplats(records.data.byteLength ? records : await reload());
}
