import assert from "node:assert/strict";
import * as T from "three";
import { orbitRanks } from "../../orbit-ranks.js";
import { probeHistory } from "../../probe-history.js";
const camera = new T.PerspectiveCamera(22, 1.5, 0.065, 16000);
camera.userData.terrainOrbit = true;
function batch(name, base) {
  const node = new T.Object3D();
  node.name = name;
  node.packedSplats = { packedArray: new Uint32Array(24), numSplats: 6 };
  node.mappingVersion = 1;
  return { base, node, count: 6 };
}
const x = batch("ridge0906", 0),
  y = batch("stone-cells", 2048);
y.node.userData.cellsOf = [{ name: "peak0906" }];
const ix = orbitRanks(160);
const batches = [x, y];
const key = () => ix.key(batches, camera, 1.12);
const initial = key();
const order = Uint32Array.from([0, 2048, 2051, 1, 4]);
ix.save(initial, order, 5, batches);
assert.deepEqual(ix.get(key(), batches).list, order);
[x.base, y.base] = [4096, 0];
const shifted = ix.get(key(), batches);
assert.deepEqual(
  Array.from(shifted.list, (n) => n + shifted.delta[n >>> 11]),
  [4096, 0, 3, 4097, 4100],
);
y.base = 1;
assert.equal(key(), undefined);
y.base = 0;
const original = y.node.userData.cellsOf;
y.node.userData.cellsOf = original.slice();
assert(!ix.get(key(), batches));
y.node.userData.cellsOf = original;
camera.position.x = 0.00001;
camera.updateMatrixWorld();
assert(!ix.get(key(), batches));
camera.position.x = 0;
camera.updateMatrixWorld();
assert.equal(key(), initial);
for (let j = 1; j < 16; j++) {
  x.node.mappingVersion++;
  ix.save(key(), order, 5, batches);
}
assert(!ix.get(initial, batches), "overwritten indices must be retired");
ix.clear();
assert(!ix.get(key(), batches));
const src = new T.WebGLRenderTarget(16, 16);
const history = probeHistory(src, 16 * 16 * 8 * 4);
const scene = new T.Scene();
scene.add(x.node, y.node);
const m = new Proxy(
  {},
  {
    get(o, name) {
      return (o[name] ??= { value: 0 });
    },
  },
);
function probe(w = 16, shell = true) {
  return history.select(scene, camera, m, w, 16, shell, 27);
}
assert(!probe().hit);
assert(probe().hit);
assert(!probe(16, false).hit);
m.cellGain.value = 0.1;
assert(!probe().hit);
assert(probe().hit);
m.movementGain.value = 1;
assert(!probe().hit);
assert(!probe().hit);
m.movementGain.value = 0;
assert(!probe().hit);
assert(probe().hit);
camera.updateProjectionMatrix();
camera.projectionMatrix.elements[0] += 0.001;
assert(!probe().hit);
x.node.mappingVersion++;
assert(!probe().hit);
y.node.userData.cellsOf = original.slice();
assert(!probe().hit);
assert(probe().hit);
assert(!probe(15).hit);
history.clear();
assert(!probe(15).hit);
history.clear();
src.dispose();
console.log(
  "Rebased order, bounded overwrite, projection, patch, animation, shell, resize and invalidation passed",
);
