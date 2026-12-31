import * as T from "three";
import { half } from "./order-grid.js";

// Match the guard before the first displacement in motion.js. Extra slack
// covers GPU position rounding. An unknown transform keeps its full range.
export function markRange(
  flags,
  { node, base, count },
  view,
  first = 0,
  end = count,
) {
  const src = node.packedSplats?.packedArray;
  if (
    !src?.byteLength ||
    src.byteLength < count * 16 ||
    node.quaternion.w !== 1 ||
    node.scale.x !== 1 ||
    node.scale.y !== 1 ||
    node.scale.z !== 1 ||
    node.parent?.isScene !== true
  ) {
    flags.fill(1, base + first, base + end);
    return;
  }
  const h = new Uint16Array(src.buffer, src.byteOffset, count * 8);
  const { e, tx, ty } = view;
  const offsetX = node.position.x - e[12],
    offsetY = node.position.y - e[13],
    offsetZ = node.position.z - e[14];
  // These terrain batches have no spray or actors. The strata offset
  // is bounded by length(0,.28,-.49), plus .019 of tree sway. Match
  // the second guard in motion.js and leave float conversion slack.
  const terrain = /^(?:peak|ridge|join|arc)\d{4}$|^(?:rock|distant)\d{2}$/.test(
    node.name,
  );
  const pad = terrain && !node.userData.cascades ? 1.1 : 13.1;
  const px = pad * (1 + tx),
    py = pad * (1 + ty);
  for (let i = first, j = 2 + first * 8; i < end; i++, j += 8) {
    const x = half[h[j]] + offsetX,
      y = half[h[j + 1]] + offsetY,
      z = half[h[j + 2]] + offsetZ;
    const d = -(x * e[8] + y * e[9] + z * e[10]);
    if (
      d < -pad ||
      Math.abs(x * e[0] + y * e[1] + z * e[2]) > tx * d + px ||
      Math.abs(x * e[4] + y * e[5] + z * e[6]) > ty * d + py
    )
      continue;
    flags[base + i] = 1;
  }
}

// Never compact a moving camera. Build an ordered subsequence of the
// completed Spark sort in short tasks. The unfiltered GPU order remains
// authoritative throughout the build and on the very first changed frame.
export function subjectOrder(spark, layer) {
  let cache, texture;
  const before = spark.onBeforeRender;
  function matches(job, camera) {
    return (
      job &&
      job.display === spark.display &&
      job.sorted.byteLength &&
      job.sorted === spark.orderingTexture?.image.data &&
      job.rank === spark.orderingTexture.version &&
      job.length === spark.activeSplats &&
      job.version === spark.display.version &&
      job.mapping === spark.display.mappingVersion &&
      job.clip === spark.clipXY &&
      job.eye.equals(camera.matrixWorld) &&
      job.projection.equals(camera.projectionMatrix)
    );
  }
  function* filter(job) {
    const { display, sorted, length, eye, clip } = job;
    const p = job.projection.elements;
    const view = { e: eye.elements, tx: clip / p[0], ty: clip / p[5] };
    // Fall back to the full sort if any index lies outside this display.
    const flags = new Uint8Array(display.numSplats);
    const chunk = 32768;
    for (const row of display.mapping) {
      if (row.base + row.count > flags.length) return;
      for (let first = 0; first < row.count; first += chunk) {
        markRange(flags, row, view, first, Math.min(row.count, first + chunk));
        yield;
      }
    }
    let n = 0;
    for (let k = 0; k < length; k += chunk) {
      const end = Math.min(k + chunk, length);
      for (let i = k; i < end; i++) {
        if (sorted[i] >= flags.length) return;
        n += flags[sorted[i]];
      }
      yield;
    }
    if (!n || n >= length) return;
    const rows = Math.ceil(n / 16384);
    if (!texture || texture.image.height < rows) {
      texture?.dispose();
      texture = new T.DataTexture(
        new Uint32Array(rows * 16384),
        4096,
        rows,
        T.RGBAIntegerFormat,
        T.UnsignedIntType,
      );
      texture.internalFormat = "RGBA32UI";
    }
    let j = 0;
    const data = texture.image.data;
    for (let k = 0; k < length; k += chunk) {
      const end = Math.min(k + chunk, length);
      for (let i = k; i < end; i++) if (flags[sorted[i]]) data[j++] = sorted[i];
      yield;
    }
    texture.needsUpdate = true;
    job.count = j;
  }
  function prepare(camera) {
    const display = spark.display;
    const job = (cache = {
      display,
      sorted: spark.orderingTexture.image.data,
      rank: spark.orderingTexture.version,
      length: spark.activeSplats,
      version: display.version,
      mapping: display.mappingVersion,
      clip: spark.clipXY,
      eye: camera.matrixWorld.clone(),
      projection: camera.projectionMatrix.clone(),
    });
    const work = filter(job);
    function step() {
      if (cache !== job) return;
      if (
        !matches(job, camera) ||
        spark.sorting ||
        spark.sortDirty ||
        spark.current !== display ||
        display.mappingChanged()
      ) {
        cache = null;
        return;
      }
      const start = performance.now();
      do {
        if (work.next().done) return;
      } while (performance.now() - start < 2.2);
      setTimeout(step, 0);
    }
    setTimeout(step, 72);
  }
  spark.onBeforeRender = function (...args) {
    before.apply(this, args);
    const [renderer, , camera] = args;
    if (
      renderer.getRenderTarget() !== layer &&
      !renderer.getRenderTarget()?.userData?.opacity
    )
      return;
    camera.userData.compactWater = false;
    const p = camera.projectionMatrix.elements;
    if (
      !camera.userData.fixedWater ||
      p[8] ||
      p[9] ||
      this.sorting ||
      this.sortDirty ||
      this.current !== this.display ||
      !this.orderingTexture?.image.data?.byteLength ||
      !this.display.extSplats ||
      !this.activeSplats ||
      this.uniforms.ordering.value !== this.orderingTexture ||
      this.display.mappingChanged()
    ) {
      cache = null;
      return;
    }
    if (!matches(cache, camera)) return prepare(camera);
    // Use a deterministic full ordering on both sides of a pause/reset.
    // Optical bands depend on list length. Do not switch a still image
    // between native and compact ranks when the async filter finishes.
    // Keep preparing the compact list above for the next animated frame.
    if (this.material?.uniforms?.movementGain?.value === 0) return;
    if (cache.count) {
      camera.userData.compactWater = true;
      // A locked subject is already sorted. Return unused high-water-mark
      // targets to WebGL while another window may be orbiting the scroll.
      for (const spare of this.accumulators) {
        if (spare.target && spare !== this.display && spare !== this.current) {
          spare.dispose();
          spare.staticRanges = null;
        }
      }
      this.uniforms.ordering.value = texture;
      this.geometry.instanceCount = cache.count;
    }
  };
}
