// Three complete patches can be in flight on steady turns. Accept only
// a match for the current view and source set. Unpredictable motion and
// zooms keep the original parent-local geometry and pigment forecast.
export class StoneForecast {
  constructor() {
    this.known = new Set();
    this.pending = new Map();
    this.ready = new Map();
  }
  clear() {
    this.worker?.terminate();
    this.worker = null;
    this.task = null;
    this.pending.clear();
    this.ready.clear();
    this.known.clear();
  }
  take(tag) {
    const result = this.ready.get(tag);
    this.ready.delete(tag);
    return result;
  }
  plan(sources, meshes, view, old, stats, exact = null) {
    if (
      this.task ||
      (exact
        ? this.pending.size >= 3 ||
          this.pending.has(exact.tag) ||
          this.ready.has(exact.tag)
        : this.pending.size > 0) ||
      this.disabled ||
      view.ortho ||
      typeof Worker === "undefined"
    )
      return;
    let predicted = exact?.predicted;
    if (!predicted) {
      const scale = old
        ? Math.max(0.6, Math.min(1.42, view.span / old.span))
        : 0.8;
      predicted = { ...view, span: view.span * scale };
      for (const key of ["right", "up", "back"]) {
        const v = view[key].map((x, i) => (old ? 2 * x - old[key][i] : x));
        const norm = Math.hypot(...v);
        if (norm > 1.18) return;
        predicted[key] = v.map((x) => x / norm);
      }
      const distance = view.span / (2 * view.tan);
      predicted.eye = view.eye.map(
        (x, i) => x + distance * (scale * predicted.back[i] - view.back[i]),
      );
    }
    try {
      if (!this.worker) {
        this.worker = new Worker(
          new URL("./forecast.worker.js", import.meta.url),
          { type: "module" },
        );
        this.worker.onmessage = ({ data }) => this.receive(data, stats);
        this.worker.onerror = (e) => {
          e.preventDefault();
          this.fail(e.message);
        };
      }
      const transfer = [];
      const rows = sources.map((s, i) => {
        const id = meshes[i].uuid;
        if (this.known.has(id)) return { id };
        const bytes = s.bytes.slice();
        transfer.push(bytes.buffer);
        return {
          id,
          bytes,
          name: s.name,
          origin: s.origin,
          front: s.front,
          terrain: s.terrain,
        };
      });
      this.known = new Set(rows.map((s) => s.id));
      if (exact) this.pending.set(exact.tag, sources);
      else this.task = sources;
      this.worker.postMessage(
        { rows, view: predicted, tag: exact?.tag },
        transfer,
      );
    } catch (e) {
      this.fail(e.message);
    }
  }
  fail(reason) {
    this.clear();
    this.disabled = true;
    console.warn("Rock preview unavailable", reason);
  }
  receive({ index, centres, paint, error, tag, result }, stats) {
    if (error) return this.fail(error);
    const task = tag ? this.pending.get(tag) : this.task;
    if (!task) return;
    if (tag) {
      this.pending.delete(tag);
      if (this.ready.size >= 3)
        this.ready.delete(this.ready.keys().next().value);
      this.ready.set(tag, result);
    } else this.task = null;
    // Also retain the intrinsic child geometry. Even when a sharp turn
    // invalidates the forecast, shared parents then need only a rebase.
    let n = 0;
    for (let i = 0; i < index.length; i += 4) {
      const { memory } = task[index[i]];
      const j = index[i + 1],
        tier = index[i + 2],
        lo = index[i + 3];
      if (memory.get(j)?.tier >= tier) continue;
      const end = lo + [8, 20, 44][tier];
      // Don't retain a whole transfer slab for the last surviving fleck.
      if (memory.size >= 8192) memory.delete(memory.keys().next().value);
      memory.set(j, {
        tier,
        paint: paint.slice(lo * 16, end * 16),
        centres: centres.slice(lo * 3, end * 3),
        prepared: true,
      });
      n += end - lo;
    }
    stats.prepared = (stats.prepared || 0) + n;
  }
}
