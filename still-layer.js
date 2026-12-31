// The previous colour target is reusable only at the identical camera,
// clock, material state and completed scene. A new pose always draws all
// the visible 3D Gaussians again, including subpixel camera changes.
export function stillLayer(scene, spark, layer, material) {
  let previous = null;
  const meshes = [];
  const uniforms = Object.values(material.uniforms).filter(
    (u) => typeof u.value === "number" || typeof u.value === "boolean",
  );
  return (camera, eligible, time, water, subject) => {
    if (
      !eligible ||
      spark.sorting ||
      spark.sortDirty ||
      spark.current !== spark.display ||
      !spark.display.numSplats ||
      spark.display.mappingChanged()
    ) {
      previous = null;
      meshes.length = 0;
      return false;
    }
    const state = [
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
      layer.width,
      layer.height,
      spark.display.mappingVersion,
      spark.display.version,
      time,
      water,
      subject,
      material.uniforms.meeting.value,
    ];
    for (const u of uniforms) state.push(u.value);
    let same =
      !!previous &&
      previous.length === state.length &&
      state.every((v, i) => v === previous[i]) &&
      meshes.length === scene.children.length;
    previous = state;
    meshes.length = scene.children.length;
    for (let j = 0; j < scene.children.length; j++) {
      const m = scene.children[j];
      const row = (meshes[j] ??= {});
      if (
        row.node !== m ||
        row.version !== m.version ||
        row.visible !== m.visible ||
        row.n !== m.numSplats ||
        row.map !== m.mappingVersion ||
        !row.q?.equals(m.quaternion) ||
        !row.scale?.equals(m.scale) ||
        row.x !== m.position.x ||
        row.y !== m.position.y ||
        row.z !== m.position.z
      )
        same = false;
      row.node = m;
      row.version = m.version;
      row.visible = m.visible;
      row.n = m.numSplats;
      row.map = m.mappingVersion;
      if (!row.q) {
        row.q = m.quaternion.clone();
        row.scale = m.scale.clone();
      } else {
        row.q.copy(m.quaternion);
        row.scale.copy(m.scale);
      }
      row.x = m.position.x;
      row.y = m.position.y;
      row.z = m.position.z;
    }
    return same;
  };
}
