import { stillLayer } from "../../still-layer.js";
import { PerspectiveCamera, Object3D } from "three";
import assert from "node:assert/strict";
const camera = new PerspectiveCamera(),
  node = new Object3D();
const spark = { display: { numSplats: 1, mappingChanged: () => false } };
spark.current = spark.display;
const material = { uniforms: { meeting: { value: null }, gain: { value: 0 } } };
const layer = { width: 1560, height: 1014 };
const reused = stillLayer({ children: [node] }, spark, layer, material);
let t = 0,
  active = true,
  mask = 15;
const check = (b) => {
  camera.updateMatrixWorld();
  assert.equal(reused(camera, active, t, mask, "V-0802"), b);
};
check(false);
check(true);
for (const change of [
  () => camera.rotateY(0.000001),
  () => {
    camera.zoom = 1.01;
    camera.updateProjectionMatrix();
  },
  () => (t += 0.001),
  () => (mask = 7),
  () => material.uniforms.gain.value++,
  () => (node.position.x += 0.00001),
  () => node.rotateY(0.1),
  () => (node.scale.x += 0.01),
  () => layer.height++,
  () => (spark.display.version = 12),
  () => (node.visible = false),
  () => (material.uniforms.meeting.value = {}),
]) {
  change();
  check(false);
  check(true);
}
spark.sortDirty = true;
check(false);
check(false);
spark.sortDirty = false;
check(false);
check(true);
active = false;
check(false);
check(false);
console.log(
  "Stationary reuse invalidated on pose, projection, motion, layer, material and scene changes",
);
