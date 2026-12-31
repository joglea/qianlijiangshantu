import { partition } from "./stone-cells.js";
import { indexCentres } from "./order-grid.js";
const cache = new Map();
self.onmessage = ({ data: { rows, view, tag } }) => {
  try {
    const wanted = new Set(rows.map((r) => r.id));
    for (const id of cache.keys()) if (!wanted.has(id)) cache.delete(id);
    const centres = new Float64Array(view.budget * 3),
      paint = new Uint8Array(view.budget * 16);
    const index = [];
    let count = 0;
    const inputs = rows.map((row, i) => {
      if (row.bytes) {
        const buckets = indexCentres(row.bytes, row.bytes.length / 16);
        delete buckets.xyz;
        cache.set(row.id, { ...row, buckets, memory: new Map() });
      }
      const input = cache.get(row.id);
      // Only send newly subdivided parents. Packs are keyed by source
      // UUID, not names that can survive a tile unload.
      input.memory.set = function (j, value) {
        index.push(i, j, value.tier, count);
        centres.set(value.centres, count * 3);
        paint.set(value.paint, count * 16);
        count += value.paint.length / 16;
        Map.prototype.set.call(this, j, value);
      };
      return input;
    });
    const result = partition(inputs, view);
    const headers = Uint32Array.from(index);
    const transfer = [headers.buffer, centres.buffer, paint.buffer];
    if (tag)
      transfer.push(result.buffer, ...result.spans.map((s) => s.ids.buffer));
    self.postMessage(
      { tag, result: tag ? result : null, index: headers, centres, paint },
      transfer,
    );
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
