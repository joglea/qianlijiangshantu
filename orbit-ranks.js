// Addresses only. No rendered frame, depth buffer, colour or occlusion
// result is cached. Revisiting a pose reuses the global bin order; Spark
// still projects every visible ellipsoid and refines ranks on the GPU.
export function orbitRanks(byteLimit) {
  const ids = new WeakMap();
  let uid = 0,
    cursor = 0,
    arena;
  const cache = new Map();
  function id(obj) {
    if (!ids.has(obj)) ids.set(obj, ++uid);
    return ids.get(obj);
  }
  return {
    key(batches, camera, clip) {
      if (
        !camera.userData.terrainOrbit ||
        batches.some((row) => row.base % 2048)
      )
        return;
      const values = [
        clip,
        camera.userData.projectionOffset || 0,
        ...camera.matrixWorld.elements,
        ...camera.projectionMatrix.elements,
      ];
      // The same tolerance as the stone patch key. It is far below the
      // float32 precision of the world-space accumulator.
      const pose = values.map((x) => Math.round(x * 1e10)).join(",");
      const parts = [];
      for (const { base, count, node } of batches) {
        if (
          !node.packedSplats?.packedArray?.byteLength ||
          node.quaternion.w !== 1 ||
          node.scale.x !== 1 ||
          node.scale.y !== 1 ||
          node.scale.z !== 1
        )
          return;
        const { cellsOf, buckets } = node.userData;
        // Patch arrays are rewritten in place. Their parent spans are
        // immutable and shared only by copies of the exact same patch.
        const token = cellsOf ? id(cellsOf) : id(node.packedSplats.packedArray);
        parts.push(
          node.name,
          token,
          cellsOf ? 0 : node.mappingVersion,
          base % 2048,
          count,
          buckets ? id(buckets) : 0,
          node.position.x,
          node.position.y,
          node.position.z,
        );
      }
      return pose + "|" + parts.join(",");
    },
    get(key, batches) {
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key);
        cache.set(key, hit);
      }
      if (!hit) return;
      const delta = new Int32Array(Math.ceil(hit.end / 2048));
      let shifted = false;
      for (let i = 0; i < batches.length; i++) {
        const { base, count } = batches[i],
          from = hit.bases[i];
        if (base === from) continue;
        if ((base | from) & 2047) return;
        shifted = true;
        delta.fill(base - from, from >>> 11, Math.ceil((from + count) / 2048));
      }
      return { list: hit.list, delta: shifted ? delta : null };
    },
    save(key, list, n, batches) {
      if (!key || !n || n * 4 > byteLimit / 3) return;
      // Write into one bounded ring; evict every intersecting range
      // before touching it. Avoid a stream of multi-megabyte allocations.
      arena ??= new Uint32Array(byteLimit >>> 2);
      if (cursor + n > arena.length) cursor = 0;
      for (const [name, row] of cache) {
        if (row.offset < cursor + n && row.offset + row.list.length > cursor)
          cache.delete(name);
      }
      if (cache.size >= 16) cache.delete(cache.keys().next().value);
      const copy = arena.subarray(cursor, cursor + n);
      copy.set(list.subarray(0, n));
      // Spark packs sources in 2048-record rows. Rebase only when
      // the very same sources have moved to different rows.
      const bases = batches.map((row) => row.base);
      const end = batches.reduce(
        (end, row) => Math.max(end, row.base + row.count),
        0,
      );
      cache.set(key, { list: copy, bases, end, offset: cursor });
      cursor += n;
    },
    clear() {
      cache.clear();
      cursor = 0;
      arena = null;
    },
  };
}
