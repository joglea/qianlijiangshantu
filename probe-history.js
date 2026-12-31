// Recent full-resolution depth moments, never colour or composited
// frames. Only a motionless scene with an identical pose can reuse one.
// The live colour pass still projects and blends all current Gaussians.
export function probeHistory(source, limit) {
  let next = 0;
  const ids = new WeakMap(),
    cache = new Map();
  function id(o) {
    if (!ids.has(o)) ids.set(o, ++next);
    return ids.get(o);
  }
  function clear() {
    for (const t of cache.values()) t.dispose();
    cache.clear();
  }
  function key(scene, camera, m, shell, radius) {
    if (!camera.userData.terrainOrbit || m.movementGain.value !== 0) return;
    const k = [
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
    ].map((v) => Math.round(v * 1e10));
    k.push(shell, Math.round(radius * 1e10));
    for (const name of [
      "projectionOffset",
      "cellGain",
      "detailPixels",
      "distVeil",
      "reverseGain",
      "banks",
      "guardDepth",
      "infer16",
      "sceneBlend",
      "away",
      "art",
      "scrollBounds",
    ])
      k.push(
        typeof m[name].value === "number"
          ? Math.round(m[name].value * 1e10)
          : m[name].value,
      );
    const nodes = scene.children
      .filter((n) => n.visible && n.packedSplats)
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const node of nodes) {
      if (!node.visible || node.isSparkRenderer) continue;
      const p = node.packedSplats;
      if (!p) continue;
      if (
        !p.packedArray?.byteLength ||
        node.quaternion.w !== 1 ||
        node.scale.x !== 1 ||
        node.scale.y !== 1 ||
        node.scale.z !== 1
      )
        return;
      const cells = node.userData.cellsOf;
      k.push(
        node.name,
        cells ? id(cells) : id(p.packedArray),
        cells ? 0 : node.mappingVersion,
        p.numSplats,
        node.position.x,
        node.position.y,
        node.position.z,
      );
    }
    return k.join("|");
  }
  return {
    clear,
    select(scene, camera, m, w, h, shell, radius) {
      if (w !== source.width || h !== source.height) {
        clear();
        source.setSize(w, h);
      }
      const size = Math.min(12, Math.floor(limit / (w * h * 8)));
      const tag = size >= 3 && key(scene, camera, m, shell, radius);
      if (!tag) {
        clear();
        return { target: source, hit: false };
      }
      const prior = cache.get(tag);
      if (prior) {
        cache.delete(tag);
        cache.set(tag, prior);
        return { target: prior, hit: true };
      }
      let target;
      if (cache.size >= size) {
        const first = cache.keys().next().value;
        target = cache.get(first);
        cache.delete(first);
      } else target = source.clone();
      cache.set(tag, target);
      return { target, hit: false };
    },
  };
}
