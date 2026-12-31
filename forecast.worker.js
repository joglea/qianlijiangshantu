import { partition } from "./stone-cells.js";
import { indexCentres } from "./order-grid.js";
const cache = new Map();
self.onmessage = ({ data: { rows, view, tag } }) => {
  try {
    const wanted = new Set(rows.map((r) => r.id));
    for (const id of cache.keys()) if (!wanted.has(id)) cache.delete(id);
    const centres = tag ? null : new Float64Array(view.budget * 3),
      paint = tag ? null : new Uint8Array(view.budget * 16);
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
      if (tag) {
        delete input.memory.set;
        return input;
      }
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
    if (tag) {
      self.postMessage({ tag, result }, [
        result.buffer,
        ...result.spans.map((s) => s.ids.buffer),
      ]);
      return;
    }
    const headers = Uint32Array.from(index);
    self.postMessage({ index: headers, centres, paint }, [
      headers.buffer,
      centres.buffer,
      paint.buffer,
    ]);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
