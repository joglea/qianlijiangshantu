import { utils } from "@sparkjsdev/spark";
import { orbitRanks } from "./orbit-ranks.js";
import { gpuRanks } from "./gpu-ranks.js";
import * as T from "three";
// The accumulator uses world-space centres. All survey nodes are translated,
// unscaled PackedSplats. Read the original half floats once per visible centre,
// keeping the accumulator address for Spark's material and motion tables.
import { hiddenRanges } from "./visibility.js";
import { half, visibleBins } from "./order-grid.js";
// Bound z monotonically. The bins are finest near the eye; no frame-to-frame
// min/max normalisation or camera-driven changes to the source ellipsoids.
const levels = 1 << 17;
export function viewOrder(spark) {
  const stats = { count: 0, ms: 0, active: false, updates: 0 };
  let tex,
    keys,
    ids,
    size = 0,
    mapping = -1,
    pose = new T.Matrix4(),
    projection = new T.Matrix4();
  const bin = new Uint32Array(levels);
  const recent = orbitRanks(
    (globalThis.innerWidth < 700 ? 6 : 36) * 1024 * 1024,
  );
  let enabled = false;
  function sort(cam, display) {
    if (!display.numSplats || !display.extSplats) return false;
    if (
      tex &&
      tex === spark.orderingTexture &&
      mapping === display.mappingVersion &&
      pose.equals(cam.matrixWorld) &&
      projection.equals(cam.projectionMatrix)
    )
      return true;
    const start = performance.now();
    const e = cam.matrixWorld.elements,
      p = cam.projectionMatrix.elements;
    const kx = spark.clipXY / p[0],
      ky = spark.clipXY / p[5];
    // Keep depth precision near the pivot even under the long opening lens.
    const focus = 110 + (cam.userData?.projectionOffset || 0);
    const view = {
      eye: [e[12], e[13], e[14]],
      right: e.slice(0, 3),
      up: e.slice(4, 7),
      back: e.slice(8, 11),
      tan: ky,
      aspect: kx / ky,
    };
    if (!size || size < display.numSplats) {
      size = Math.ceil(display.numSplats / 524288) * 524288;
      keys = new Uint32Array(size);
      ids = new Uint32Array(size);
    }
    bin.fill(0);
    let used = 0;
    // Scene insertion order changes as zoom evicts and restores tiles.
    // Break equal-depth ties in model order, keeping Spark's base addresses.
    const batches = display.mapping
      .slice()
      .sort((a, b) =>
        a.node.name < b.node.name ? -1 : a.node.name > b.node.name ? 1 : 0,
      );
    // Reserve history for detailed orbits. A panoramic turn changes
    // the active set almost every frame, often between two cache hits.
    const key = cam.userData.detailOrbit
      ? recent.key(batches, cam, spark.clipXY)
      : undefined;
    const hit = recent.get(key, batches);
    if (hit) {
      used = hit.list.length;
      stats.rankHits = (stats.rankHits || 0) + 1;
    } else {
      if (cam.userData?.terrainOrbit) view.hidden = hiddenRanges(batches, view);
      for (const { node, base, count } of batches) {
        const src = node.packedSplats?.packedArray;
        if (
          !src?.byteLength ||
          !node.quaternion.equals(identity) ||
          !node.scale.equals(unit)
        )
          return false;
        const h = new Uint16Array(src.buffer, src.byteOffset, count * 8);
        const ox = node.position.x - e[12],
          oy = node.position.y - e[13],
          oz = node.position.z - e[14];
        // Includes motion of water and spray. Reuse the vertex shader's
        // conservative margin of 13 along each camera axis for impact ranges.
        const bound = node.userData.cascades ? 23 : 2;
        const grid = node.userData.buckets;
        if (grid) {
          const addresses = grid.ids,
            xyz = grid.xyz;
          const z0 = -ox * e[8] - oy * e[9] - oz * e[10],
            a = -e[8],
            b = -e[9],
            c = -e[10];
          let next = used;
          const indices = ids,
            depthKeys = keys;
          const append = (start, end) => {
            for (let i = start; i < end; i++) {
              const id = addresses[i],
                j = i * 3;
              const depth = z0 + a * xyz[j] + b * xyz[j + 1] + c * xyz[j + 2];
              const k =
                depth > 0 ? ((levels * depth) / (depth + focus)) | 0 : 0;
              depthKeys[next] = k;
              indices[next++] = base + id;
              bin[k]++;
            }
          };
          visibleBins(grid, node.position.toArray(), view, bound, append);
          used = next;
          for (let id = addresses.length; id < count; id++) {
            const j = id * 8 + 2;
            const depth =
              z0 + a * half[h[j]] + b * half[h[j + 1]] + c * half[h[j + 2]];
            const k = depth > 0 ? ((levels * depth) / (depth + focus)) | 0 : 0;
            keys[used] = k;
            ids[used++] = base + id;
            bin[k]++;
          }
          continue;
        }
        const padx = bound * (1 + kx),
          pady = bound * (1 + ky);
        for (let i = 0, j = 2; i < count; i++, j += 8) {
          const x = ox + half[h[j]],
            y = oy + half[h[j + 1]],
            z = oz + half[h[j + 2]];
          const depth = -(x * e[8] + y * e[9] + z * e[10]);
          if (
            depth < -bound ||
            Math.abs(x * e[0] + y * e[1] + z * e[2]) > kx * depth + padx ||
            Math.abs(x * e[4] + y * e[5] + z * e[6]) > ky * depth + pady
          )
            continue;
          const k = Math.max(
            0,
            Math.min(levels - 1, ((depth * levels) / (depth + focus)) | 0),
          );
          keys[used] = k;
          ids[used++] = base + i;
          bin[k]++;
        }
      }
      let n = 0;
      for (let k = levels - 1; k >= 0; k--) {
        const count = bin[k];
        bin[k] = n;
        n += count;
      }
    }
    if (tex !== spark.orderingTexture || !tex || used > tex.image.data.length) {
      const rows = Math.ceil(Math.max(1, used) / 131072) * 8;
      tex = new T.DataTexture(
        new Uint32Array(rows * 16384),
        4096,
        rows,
        T.RGBAIntegerFormat,
        T.UnsignedIntType,
      );
      tex.internalFormat = "RGBA32UI";
    }
    const data = tex.image.data;
    if (hit) {
      if (!hit.delta) data.set(hit.list);
      else
        for (let i = 0; i < used; i++) {
          const address = hit.list[i];
          data[i] = address + hit.delta[address >>> 11];
        }
    } else {
      for (let i = 0; i < used; i++) data[bin[keys[i]]++] = ids[i];
      recent.save(key, data, used, batches);
    }
    // Spark consumes whole RGBA32UI rows. Keep the backing store at the
    // high-water mark while streaming only rows referenced by this draw.
    const rows = Math.ceil(used / 16384);
    const renderer = spark.renderer;
    if (
      rows &&
      rows < tex.image.height &&
      renderer?.properties?.get(tex)?.__webglTexture
    ) {
      utils.uploadU32DataTextureRows(renderer, tex, 4096, rows, data);
      stats.savedRows = (stats.savedRows || 0) + tex.image.height - rows;
    } else tex.needsUpdate = true;
    mapping = display.mappingVersion;
    pose.copy(cam.matrixWorld);
    projection.copy(cam.projectionMatrix);
    stats.count = used;
    stats.ms = +(performance.now() - start).toFixed(2);
    stats.updates++;
    return true;
  }
  const identity = new T.Quaternion(),
    unit = new T.Vector3(1, 1, 1);
  // Spark 2.4 calls driveSort from updateInternal, before binding the
  // display's textures. Commit addresses and accumulator in one operation,
  // exactly like the worker completion, without reading GPU depth back.
  if (spark.renderer) {
    const refine = gpuRanks(spark.renderer),
      before = spark.onBeforeRender;
    spark.onBeforeRender = function (...args) {
      before.apply(this, args);
      if (
        enabled &&
        args[2] === enabled &&
        stats.active &&
        stats.count &&
        this.orderingTexture === tex
      ) {
        this.uniforms.ordering.value = refine(enabled, this, stats);
      }
    };
  }
  // The direct orbit sort commits synchronously before the colour draw.
  // Move the previous GPU target together with its valid static ranges.
  // Never borrow textures being displayed while a worker sort is running.
  if (spark.renderer)
    spark.renderer.claimOrbitTarget = (next) => {
      const front = spark.current;
      if (
        !enabled ||
        spark.sorting ||
        spark.isDisposed ||
        front !== spark.display ||
        !front?.target ||
        front === next ||
        !next.numSplats ||
        next.mappingChanged()
      )
        return;
      for (const { node } of next.mapping) {
        if (
          !node.packedSplats?.packedArray?.byteLength ||
          !node.quaternion.equals(identity) ||
          !node.scale.equals(unit)
        )
          return;
      }
      next.dispose();
      next.target = front.target;
      next.maxSplats = front.maxSplats;
      next.staticRanges = front.staticRanges;
      front.target = null;
      front.staticRanges = null;
      stats.transfers = (stats.transfers || 0) + 1;
    };
  const drive = spark.driveSort;
  spark.driveSort = function () {
    const compatible =
      enabled &&
      !this.sorting &&
      !this.isDisposed &&
      this.latestMappingVersion === this.current.mappingVersion &&
      !this.current.mappingChanged();
    if (!compatible || !sort(enabled, this.current)) {
      stats.active = false;
      mapping = -1;
      return drive.call(this);
    }
    if (this.orderingTexture !== tex) this.orderingTexture?.dispose();
    this.orderingTexture = tex;
    this.activeSplats = stats.count;
    if (this.current !== this.display) {
      this.accumulators.push(this.display);
      this.display = this.current;
    }
    enabled.getWorldDirection(this.sortedDir);
    enabled.getWorldPosition(this.sortedCenter);
    if (this.sortDirty) this.setDirty();
    this.sortDirty = false;
    stats.active = true;
    return Promise.resolve();
  };
  return {
    stats,
    enable(camera) {
      if (enabled && !camera) {
        // A culled list cannot be reused by an unrelated overview camera.
        spark.sortedDir.set(0, 0, 0);
        mapping = -1;
        recent.clear();
        keys = ids = null;
        size = 0;
        tex = null;
      }
      enabled = camera;
      if (spark.renderer)
        spark.renderer.staticOrder = !!camera && !spark.sorting;
    },
  };
}
