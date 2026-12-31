import { PackedSplats, SplatMesh } from "@sparkjsdev/spark";
import { MathUtils, PerspectiveCamera } from "three";
import { eye } from "./timeline";
import { partition } from "./stone-cells";
import { StoneForecast } from "./stone-forecast";
import peaks from "./peaks.json";

// One bounded patch shared by orbit, slow flight and the object cabinet.
// Worker source copies persist only while their corresponding tile is wanted.
export class RockDetail {
  constructor(scene, spark) {
    this.scene = scene;
    this.spark = spark;
    this.known = new Set();
    this.forecast = new StoneForecast();
    this.geometry = new Map();
    this.patches = new Map();
    this.current = null;
    this.pending = false;
    this.count = 0;
  }
  clear() {
    if (this.patch) {
      this.scene.remove(this.patch);
      this.patch.dispose();
      this.patch = null;
    }
    this.forecast.clear();
    this.geometry.clear();
    this.patches.clear();
    this.count = 0;
    this.current = null;
    this.done = null;
    this.pending = false;
  }
  reset() {
    this.clear();
    this.worker?.terminate();
    this.worker = null;
    this.job = null;
    this.known.clear();
  }
  fail(error) {
    console.warn("Rock subdivision unavailable", error);
    this.reset();
    this.disabled = true;
  }
  update(s, state, camera, height, direct = false) {
    if (direct !== !!this.direct) {
      this.reset();
      this.direct = direct;
    }
    const ortho = camera.isOrthographicCamera;
    const close = state.isolated
      ? state.fit && s.span / state.fit < 0.68
      : s.mist !== undefined &&
        !s.canonical &&
        !s.objectId &&
        (s.span < 49 || (s.flight && s.span < 88));
    const enabled = !this.disabled && close && !state.flat && !state.raw;
    if (!enabled) {
      if (this.current) this.clear();
      return 0;
    }
    const gain = state.isolated
      ? 1 - MathUtils.smoothstep(s.span / state.fit, 0.36, 0.68)
      : 1 -
        MathUtils.smoothstep(s.span, s.flight ? 52 : 32, s.flight ? 88 : 49);
    // Even an opaque parent gives a child alpha <= 0.64 * gain.
    // If every child falls below the shader cutoff there is nothing to
    // transfer, upload or sort. Re-evaluate this on every camera change.
    if (gain * 0.64 < 0.002) {
      if (this.current) this.clear();
      return 0;
    }
    const sources = [];
    for (const m of this.scene.children) {
      if (!m.userData.cells) continue;
      const p = peaks[m.name.slice(4)];
      let score;
      if (p) {
        const gap = p.center.map((a, i) =>
          Math.max(0, Math.abs(a - s.target.getComponent(i)) - 0.5 * p.size[i]),
        );
        score =
          (s.mountain === m.name ? -1000 : 0) +
          Math.hypot(...gap) +
          0.1 * s.target.distanceTo(m.position);
        if (score > 160 && !state.isolated) continue;
      } else {
        const d = Math.min(
          Math.abs(s.target.x - m.position.x),
          Math.abs(camera.position.x - m.position.x),
        );
        if (d > 236) continue;
        score = 16 + 0.09 * d;
      }
      sources.push([score, m]);
    }
    sources.sort((a, b) => a[0] - b[0]);
    const small = innerWidth < 700;
    const meshes = sources.slice(0, small ? 3 : 4).map((x) => x[1]);
    if (!meshes.length) {
      this.clear();
      return 0;
    }
    const e = camera.matrixWorld.elements;
    const view = {
      eye: camera.position.toArray(),
      right: e.slice(0, 3),
      up: e.slice(4, 7),
      back: e.slice(8, 11),
      ortho,
      span: s.span,
      tan: (0.5 * s.span) / s.radius,
      pixels: height,
      aspect: camera.aspect,
      budget: small ? 28672 : 65536,
    };
    const key =
      meshes
        .map((m) => m.uuid)
        .sort()
        .join() +
      "/" +
      ortho +
      "/" +
      height;
    const old = this.current;
    const same = old && old.key === key;
    const unchanged =
      same &&
      Math.abs(Math.log(old.view.span / s.span)) < 0.105 &&
      Math.abs(old.view.aspect - view.aspect) < 0.04 &&
      view.eye.every(
        (v, i) => Math.abs(v - old.view.eye[i]) < 0.068 * s.span,
      ) &&
      view.back.every(
        (v, i) => Math.abs(v - old.view.back[i]) < 0.06 * view.tan,
      );
    // If the periphery changes, keep the previous 3D patch over the
    // shared sources while the worker resolves the new footprint.
    if (
      !same &&
      this.patch &&
      !this.patch.userData.cellsOf.every(({ name }) =>
        this.done?.meshes.some(
          (m) => m.name === name && m.parent === this.scene,
        ),
      )
    )
      this.clear();
    if (!unchanged) this.current = { meshes, view, key };
    if (!this.job && this.done !== this.current) {
      if (direct) {
        const start = performance.now();
        const job = (this.job = this.current);
        const caches = new Map();
        const sources = job.meshes.map((m) => {
          const memory = this.geometry.get(m) || new Map();
          caches.set(m, memory);
          return {
            name: m.name,
            memory,
            buckets: m.userData.buckets,
            bytes: m.userData.cells,
            origin: m.position.toArray(),
            front: m.userData.frontCount || 0,
            terrain: !m.name.startsWith("peak"),
          };
        });
        this.geometry = caches;
        // A direct, synchronous orbit can fill the existing packed
        // array in place. The worker and flight paths retain ownership
        // of their separate buffers during asynchronous sorting.
        const capacity = job.view.budget * 16;
        const current =
          !this.spark.sorting && this.patch?.packedSplats.packedArray;
        const destination =
          current && current.byteLength === capacity
            ? new Uint8Array(current.buffer)
            : new Uint8Array(capacity);
        // When retracing a turn, reuse geometry only for the same source
        // sequence and projection. Screen coordinates and colours are still
        // evaluated by Spark. Never display a predicted or nearby pose.
        const identify = (view) =>
          [
            ...job.meshes.map((m) => m.uuid),
            view.ortho,
            view.pixels,
            view.budget,
            ...[
              ...view.eye,
              ...view.right,
              ...view.up,
              ...view.back,
              view.span,
              view.tan,
              view.aspect,
            ].map((x) => x.toFixed(10)),
          ].join("|");
        const stamp = identify(view);
        const cached = this.patches.get(stamp);
        const stats = this.spark.orbitOrder;
        const prepared = this.forecast.take(stamp);
        if (!cached && s.nextOrbit && !ortho && same) {
          const probe = (this.probe ??= new PerspectiveCamera());
          for (const angle of s.nextOrbit) {
            const next = { ...s, ...angle };
            eye(probe, next);
            const u = probe.matrixWorld.elements;
            const predicted = {
              ...view,
              eye: probe.position.toArray(),
              right: u.slice(0, 3),
              up: u.slice(4, 7),
              back: u.slice(8, 11),
              tan: (0.5 * s.span) / next.radius,
            };
            const tag = identify(predicted);
            if (!this.patches.has(tag))
              this.forecast.plan(sources, job.meshes, view, old.view, stats, {
                tag,
                predicted,
              });
          }
        }
        let result;
        if (cached) {
          this.patches.delete(stamp);
          this.patches.set(stamp, cached);
          destination.set(cached.bytes);
          result = {
            ...cached,
            buffer: destination.buffer,
            forecast: 0,
            reused: cached.count,
          };
          stats.returns = (stats.returns || 0) + 1;
        } else {
          if (prepared) {
            destination.set(
              new Uint8Array(prepared.buffer, 0, 16 * prepared.count),
            );
            result = {
              ...prepared,
              buffer: destination.buffer,
              forecast: prepared.count,
              reused: prepared.count,
            };
            stats.predicted = (stats.predicted || 0) + 1;
          } else result = partition(sources, job.view, destination);
          if (this.patches.size >= (small ? 6 : 16))
            this.patches.delete(this.patches.keys().next().value);
          const { buffer, ...meta } = result;
          this.patches.set(stamp, {
            ...meta,
            bytes: destination.slice(0, 16 * result.count),
          });
        }
        stats.reused = result.reused;
        stats.hits = (stats.hits || 0) + result.forecast;
        if (!cached && !s.nextOrbit)
          this.forecast.plan(
            sources,
            job.meshes,
            job.view,
            same ? old.view : null,
            stats,
          );
        this.accept(result).catch((e) => this.fail(e));
        this.spark.orbitOrder.chipMs = +(performance.now() - start).toFixed(1);
      } else this.start(this.current);
    }
    if (this.disabled) return 0;
    this.pending =
      this.done !== this.current ||
      (!!this.patch &&
        !this.spark.display.mapping.some((r) => r.node === this.patch));
    return gain;
  }
  start(job) {
    this.job = job;
    try {
      if (!this.worker) {
        this.worker = new Worker(
          new URL("./stone.worker.js", import.meta.url),
          { type: "module" },
        );
        this.worker.onmessage = ({ data }) =>
          this.accept(data).catch((err) => this.fail(err));
        this.worker.onerror = (e) => {
          e.preventDefault();
          this.fail(e.message);
        };
      }
      const transfers = [];
      const sources = job.meshes.map((m) => {
        if (this.known.has(m.name)) return { name: m.name };
        const bytes = m.userData.cells.slice();
        transfers.push(bytes.buffer);
        return {
          name: m.name,
          bytes,
          origin: m.position.toArray(),
          front: m.userData.frontCount || 0,
          terrain: !m.name.startsWith("peak"),
        };
      });
      this.known = new Set(sources.map((s) => s.name));
      this.worker.postMessage({ sources, view: job.view }, transfers);
    } catch (e) {
      this.fail(e);
    }
  }
  async accept(result) {
    const job = this.job;
    if (result.error) throw Error(result.error);
    if (!job) return;
    if (job.key === this.current?.key) {
      let m = null;
      if (result.count) {
        const prior = this.patch?.packedSplats;
        if (this.direct && prior?.packedArray.buffer === result.buffer) {
          m = this.patch;
          prior.numSplats = result.count;
          prior.needsUpdate = true;
          // Rebuild the split mask even when the total count is identical.
          m.updateMappingVersion();
        } else {
          m = new SplatMesh({
            packedSplats: new PackedSplats({
              packedArray: new Uint32Array(result.buffer),
              numSplats: result.count,
              maxSplats: result.buffer.byteLength / 16,
            }),
            enableLod: false,
            raycastable: false,
            editable: false,
          });
          if (!m.isInitialized) await m.initialized;
          if (this.job !== job || job.key !== this.current?.key) {
            m.dispose();
            if (this.job === job) this.job = null;
            return;
          }
        }
        m.position.fromArray(result.anchor);
        m.name = "stone-cells";
        m.userData = {
          cellsOf: result.spans,
          tiers: result.tiers,
          size: result.count,
        };
        if (m !== this.patch) this.scene.add(m);
      }
      if (this.patch && m !== this.patch) {
        this.scene.remove(this.patch);
        this.patch.dispose();
      }
      this.patch = m;
      this.count = result.count;
      this.done = job;
    }
    this.job = null;
  }
}
