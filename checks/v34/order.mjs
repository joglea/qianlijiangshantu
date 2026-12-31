import assert from "node:assert/strict";
import * as T from "three";
import { markRange, subjectOrder } from "../../subject-order.js";
import { half } from "../../order-grid.js";
const camera = new T.PerspectiveCamera(22, 1.2, 0.065, 16000),
  scene = new T.Scene(),
  node = new T.Object3D();
scene.add(node);
const count = 8192,
  packedArray = new Uint32Array(count * 4);
const h = new Uint16Array(packedArray.buffer);
node.packedSplats = { packedArray };
const row = { node, base: 0, count };
const clip = 1.12;
for (let i = 0; i < count; i++) {
  for (let j = 2; j < 5; j++)
    h[i * 8 + j] = T.DataUtils.toHalfFloat(200 * Math.sin(31.59 * i * (j + 1)));
}
node.position.set(5018, 14, 140);
camera.position.set(5055, 26, 84);
let examined = 0;
for (let j = 0; j < 32; j++) {
  camera.rotation.set(0.65 * Math.cos(j), (Math.PI * j) / 16, 0.08 * j);
  camera.updateMatrixWorld();
  const e = camera.matrixWorld.elements,
    p = camera.projectionMatrix.elements;
  const flags = new Uint8Array(count);
  const view = { e, tx: clip / p[0], ty: clip / p[5] };
  markRange(flags, row, view, 0, 137);
  markRange(flags, row, view, 137);
  for (let i = 0; i < count; i++) {
    const v = new T.Vector3(
      half[h[i * 8 + 2]],
      half[h[i * 8 + 3]],
      half[h[i * 8 + 4]],
    )
      .add(node.position)
      .applyMatrix4(camera.matrixWorldInverse);
    if (
      v.z > 13 ||
      Math.abs(v.x * p[0]) > 13 * (p[0] + clip) - clip * v.z ||
      Math.abs(v.y * p[5]) > 13 * (p[5] + clip) - clip * v.z
    )
      continue;
    assert.equal(flags[i], 1);
    examined++;
  }
}
assert(examined > 3000);
const flags = new Uint8Array(count);
node.scale.y = 0.96;
markRange(flags, row, {});
assert(flags.every(Boolean));
node.scale.y = 1;
camera.userData.fixedWater = true;
const layer = {},
  renderer = { getRenderTarget: () => layer };
const sorted = Uint32Array.from({ length: count }, (_, i) => count - i - 1);
const display = {
  mapping: [row],
  mappingChanged: () => false,
  version: 1,
  mappingVersion: 1,
  numSplats: count,
  extSplats: true,
};
// Model Spark's free list, including a defensive alias to the active
// target. Only an unused GPU target may be returned to the driver.
let releases = 0;
const spare = {
  target: {},
  staticRanges: new Map(),
  dispose() {
    releases++;
    this.target = null;
  },
};
display.target = {};
const spark = {
  accumulators: [spare, display],
  display,
  current: display,
  activeSplats: count,
  clipXY: clip,
  geometry: {},
  orderingTexture: { version: 0, image: { data: sorted } },
  uniforms: { ordering: {} },
  onBeforeRender() {
    this.uniforms.ordering.value = this.orderingTexture;
    this.geometry.instanceCount = this.activeSplats;
  },
};
subjectOrder(spark, layer);
const draw = () => {
  spark.onBeforeRender(renderer, scene, camera);
  return spark.geometry.instanceCount;
};
function full() {
  assert.equal(draw(), count);
  assert.equal(spark.uniforms.ordering.value, spark.orderingTexture);
}
async function stable() {
  for (let i = 0; i < 60 && draw() === count; i++)
    await new Promise((r) => setTimeout(r, 10));
  const n = draw();
  assert(n > 0 && n < count);
  const after = spark.uniforms.ordering.value.image.data;
  for (let i = 1; i < n; i++) assert(after[i] < after[i - 1]);
}
full();
assert.equal(releases, 0);
await stable();
assert.equal(releases, 1);
assert.equal(spare.staticRanges, null);
assert(display.target);
spark.material = { uniforms: { movementGain: { value: 0 } } };
full();
assert.equal(camera.userData.compactWater, false);
spark.material.uniforms.movementGain.value = 1;
assert(draw() < count);
assert.equal(camera.userData.compactWater, true);
spark.material.uniforms.movementGain.value = 0;
full();
spark.material.uniforms.movementGain.value = 1;
camera.matrixWorld.elements[12] += 0.00001;
full();
await stable();
camera.projectionMatrix.elements[0] *= 1.001;
full();
await stable();
spark.orderingTexture.version++;
full();
await stable();
display.mappingVersion++;
full();
await stable();
spark.sorting = true;
full();
spark.sorting = false;
await stable();
assert.equal(releases, 1);
camera.userData.fixedWater = false;
full();
console.log(
  examined,
  "visible centres retained, rank, mapping, pose and projection invalidation passed",
);
