import { partition } from "./stone-cells.js";
const loaded = new Map();
self.onmessage = ({ data: { sources, view } }) => {
  try {
    const keep = new Set(sources.map((s) => s.name));
    for (const k of loaded.keys()) if (!keep.has(k)) loaded.delete(k);
    for (const s of sources) if (s.bytes) loaded.set(s.name, s);
    const result = partition(
      sources.map((s) => loaded.get(s.name)),
      view,
    );
    self.postMessage(result, [
      result.buffer,
      ...result.spans.map((g) => g.ids.buffer),
    ]);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
