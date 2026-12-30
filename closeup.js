import { PackedSplats, SplatMesh } from "@sparkjsdev/spark";
import entries from "./close-index.json";
export const hasDetail = (key) => Boolean(entries[key]);
// Source ranges are looked up on the packed assembly after loading. The
// worker receives only a copy of one part, never the whole forest tile.
export class Closeup {
  constructor(scene) {
    this.scene = scene;
    this.cache = new Map();
    this.wanted = new Map();
    this.ahead = new Map();
    this.failed = new Set();
    this.task = null;
    this.worker = null;
    this.count = 0;
  }
  get pending() {
    return [...this.wanted.keys()].some(
      (k) => !this.cache.has(k) && !this.failed.has(k),
    );
  }
  get sets() {
    return Array.from(this.cache)
      .filter(([, m]) => m.parent)
      .map(([key]) => key);
  }
  reset() {
    this.wanted.clear();
    this.ahead.clear();
    this.task = null;
    this.worker?.terminate();
    this.worker = null;
    for (const mesh of this.cache.values()) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    this.cache.clear();
    this.count = 0;
  }
  update(s, sources, subjectId = null, solo = false, velocity = null) {
    const request = new Map();
    this.ahead.clear();
    const upcoming = [];
    const speed = velocity?.length() ?? 0;
    const lead = s.flight && speed > 7;
    const flight = s.flight && !s.anchored;
    const eligible = solo || (!s.canonical && (flight || s.span < 96));
    if (eligible) {
      const { x, y, z } = s.target;
      const ax = Math.cos(s.tilt) * Math.sin(s.yaw),
        ay = Math.sin(s.tilt),
        az = Math.cos(s.tilt) * Math.cos(s.yaw);
      const options = [];
      for (const mesh of sources) {
        if (!mesh.userData.strokes) continue;
        const start = mesh.userData.motionOffset || 0,
          end = start + mesh.userData.size;
        for (const entry of entries[mesh.name]) {
          const [id, offset, n, cx, cy, cz, w, h, d] = entry;
          if (offset < start || offset + n > end || this.failed.has(id))
            continue;
          const chosen =
            subjectId === id &&
            (!flight ||
              Math.hypot(cx - x, cy - y, cz - z) < Math.hypot(w, h, d) + 42);
          if (
            solo &&
            subjectId &&
            !chosen &&
            entries[mesh.name].some((r) => r[0] === subjectId)
          )
            continue;
          const a = cx - x,
            b = cy - y,
            c = cz - z;
          const nearAxis = a * ax + b * ay + c * az;
          const depth = s.radius - nearAxis;
          const radius = 0.5 * Math.hypot(w, h, d);
          if (lead && !this.failed.has(id)) {
            const dx = a - ax * s.radius,
              dy = b - ay * s.radius,
              dz = c - az * s.radius;
            const time =
              (dx * velocity.x + dy * velocity.y + dz * velocity.z) /
              (speed * speed);
            if (time > 0 && time < 0.76) {
              const near =
                Math.hypot(
                  dx - time * velocity.x,
                  dy - time * velocity.y,
                  dz - time * velocity.z,
                ) - radius;
              if (near < 28)
                upcoming.push({ entry, mesh, score: near + time * 22 });
            }
          }
          const height =
            solo && s.canonical
              ? s.span
              : (Math.max(0, depth - radius) * s.span) / s.radius;
          const miss = Math.sqrt(
            Math.max(0, a * a + b * b + c * c - nearAxis * nearAxis),
          );
          if (
            !chosen &&
            (depth < -radius ||
              height > 79 ||
              miss > radius + Math.min(18, s.span * 0.72))
          )
            continue;
          if (!chosen && Math.hypot(a, b, c) > radius + 55 && !flight) continue;
          if (!chosen && flight && depth > radius + 84) continue;
          const score = chosen
            ? -1
            : miss + Math.abs(nearAxis - (flight ? s.radius * 0.58 : 0)) * 0.35;
          options.push({
            entry,
            mesh,
            score: score - (flight && this.wanted.has(id) ? 2.2 : 0),
          });
        }
      }
      options.sort((a, b) => a.score - b.score);
      const max = solo ? 2 : innerWidth < 700 ? 2 : 3;
      for (const item of options.slice(0, max))
        request.set(item.entry[0], item);
      for (const item of upcoming.sort((a, b) => a.score - b.score)) {
        const id = item.entry[0];
        if (!request.has(id)) this.ahead.set(id, item);
        if (this.ahead.size >= (innerWidth < 700 ? 1 : 2)) break;
      }
    }
    this.wanted = request;
    for (const [k, m] of this.cache) {
      if (request.has(k)) {
        if (!m.parent) this.scene.add(m);
        m.userData.last = performance.now();
      } else if (m.parent) {
        // During zoom, orbit and translation retain the previous strokes
        // briefly while their replacement is being generated.
        if (!(
          !solo &&
          request.size > 0 &&
          this.pending &&
          performance.now() - m.userData.last < (lead ? 300 : 450)
        ))
          this.scene.remove(m);
      }
    }
    this.count = 0;
    for (const [k, m] of this.cache) {
      if (m.parent) this.count += m.userData.size;
      else if (
        !this.ahead.has(k) &&
        (this.cache.size > 5 || performance.now() - m.userData.last > 5500)
      ) {
        m.dispose();
        this.cache.delete(k);
      }
    }
    this.pump();
  }
  pump() {
    if (this.task) return;
    for (const [id, obj] of [...this.wanted, ...this.ahead]) {
      if (this.cache.has(id) || this.failed.has(id)) continue;
      if (!this.worker) {
        this.worker = new Worker(
          new URL("./craft-worker.js", import.meta.url),
          { type: "module" },
        );
        this.worker.onmessage = (e) =>
          this.receive(e.data).catch((e) => this.fail(e));
        this.worker.onerror = (e) => {
          this.worker?.terminate();
          this.worker = null;
          this.fail(e.message);
        };
      }
      const { entry, mesh } = obj;
      const begin = entry[1] - (mesh.userData.motionOffset || 0);
      const data = mesh.userData.strokes.slice(
        begin * 16,
        (begin + entry[2]) * 16,
      );

      this.task = obj;
      this.worker.postMessage(
        { entry, origin: mesh.position.toArray(), data },
        [data.buffer],
      );
      break;
    }
  }
  fail(e) {
    if (this.task) this.failed.add(this.task.entry[0]);
    console.warn("Close study", e);
    this.task = null;
  }
  async receive(result) {
    if (result.error) throw Error(result.error);
    const task = this.task;
    if (this.wanted.has(result.id) || this.ahead.has(result.id)) {
      const detail = new SplatMesh({
        packedSplats: new PackedSplats({
          packedArray: new Uint32Array(result.buffer),
          numSplats: result.count,
          maxSplats: result.buffer.byteLength / 16,
        }),
        enableLod: false,
        raycastable: false,
        editable: false,
      });
      await detail.initialized;
      if (
        task !== this.task ||
        (!this.wanted.has(result.id) && !this.ahead.has(result.id))
      ) {
        detail.dispose();
        if (task !== this.task) return;
      } else {
        detail.name = "ink-" + result.id;
        detail.position.fromArray(task.entry, 3);
        detail.userData = {
          size: result.count,
          actor: result.actor,
          last: performance.now(),
          fine: true,
        };
        this.cache.set(result.id, detail);
        if (this.wanted.has(result.id)) this.scene.add(detail);
      }
    }
    this.task = null;
    this.pump();
  }
}
