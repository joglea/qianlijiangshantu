// Exercise the same packed centres used in the interactive viewer. This
// checks index coverage, depth order, cold/warm chip equivalence and the
// return to the normal asynchronous Spark path, independent of GPU timing.
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3, Quaternion } from "three";
import { packSplats } from "../../splat-pack.js";
import { partition } from "../../stone-cells.js";
import { half } from "../../order-grid.js";
import { viewOrder } from "../../view-order.js";

const peaks = Object.values(JSON.parse(fs.readFileSync("peaks.json")));
const totals = {
  peaks: 0,
  poses: 0,
  visible: 0,
  children: 0,
  cached: 0,
  intersections: 0,
};
for (const peak of peaks) {
  const { key, origin, front, count, size, crest, center } = peak;
  const data = gunzipSync(fs.readFileSync("public/atlas/" + key + ".gsp"));
  const pack = packSplats({
    key,
    data,
    range: { offset: 0, count },
    indexed: true,
  });
  const { buckets, bytes } = pack;
  const h = new Uint16Array(bytes.buffer),
    node = {
      name: key,
      userData: { buckets },
      position: new Vector3(...origin),
      packedSplats: { packedArray: new Uint32Array(bytes.buffer) },
      quaternion: new Quaternion(),
      scale: new Vector3(1, 1, 1),
    };
  const display = {
    numSplats: pack.total,
    extSplats: true,
    mappingVersion: 1,
    mapping: [{ node, count: pack.total, base: 0 }],
    viewDirection: new Vector3(),
    viewOrigin: new Vector3(),
    mappingChanged: () => false,
  };
  let fallbacks = 0;
  const spark = {
    display,
    current: display,
    sortedDir: new Vector3(),
    sortedCenter: new Vector3(),
    clipXY: 1.12,
    sortDirty: true,
    latestMappingVersion: 1,
    setDirty() {},
    driveSort() {
      fallbacks++;
    },
  };
  const local = viewOrder(spark),
    cam = new PerspectiveCamera(24, 1.52, 0.065, 16000);
  const target = new Vector3(
    0.6 * crest[0] + 0.4 * center[0],
    crest[1] - 0.327 * size[1],
    crest[2] - 0.183 * size[2],
  );
  const source = {
    name: key,
    origin,
    front,
    bytes: bytes.subarray(0, count * 16),
  };
  const memory = new Map();
  for (const [angle, span] of [
    [0, 100],
    [1.54, 70],
    [2.95, 14],
    [3.018, 13],
    [4.8, 42],
  ]) {
    const x = Math.cos(0.49) * Math.sin(angle),
      y = Math.sin(0.49),
      z = Math.cos(0.49) * Math.cos(angle);
    const back = new Vector3(x, y, z);
    cam.position.copy(target).addScaledVector(back, 2.35 * span);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const view = {
      eye: cam.position.toArray(),
      right: e.slice(0, 3),
      up: e.slice(4, 7),
      back: e.slice(8, 11),
      tan: 1 / cam.projectionMatrix.elements[5],
      aspect: cam.aspect,
      span,
      ortho: false,
      budget: 28672,
      pixels: 506,
    };
    const X = origin[0] - e[12],
      Y = origin[1] - e[13],
      Z = origin[2] - e[14];
    spark.sortDirty = true;
    local.enable(cam);
    await spark.driveSort();
    assert(local.stats.active);
    const sorted = spark.orderingTexture.image.data;
    let last = Infinity;
    const seen = new Uint8Array(pack.total);
    for (let i = 0; i < spark.activeSplats; i++) {
      const id = sorted[i];
      assert(id < pack.total && !seen[id]);
      seen[id] = 1;
      const j = id * 8 + 2;
      const d =
        -(X + half[h[j]]) * x -
        (Y + half[h[j + 1]]) * y -
        (Z + half[h[j + 2]]) * z;
      const key = d <= 0 ? 0 : Math.floor((d * 131072) / (d + 110));
      assert(key <= last + 1);
      last = key;
    }
    for (let i = 0, j = 2; i < pack.total; i++, j += 8) {
      const a = X + half[h[j]],
        b = Y + half[h[j + 1]],
        c = Z + half[h[j + 2]];
      const d = -a * x - b * y - c * z;
      if (
        d > 0 &&
        Math.abs(e[0] * a + e[1] * b + e[2] * c) <
          d * view.tan * view.aspect * 1.12 &&
        Math.abs(e[4] * a + e[5] * b + e[6] * c) < d * view.tan * 1.12
      ) {
        assert(seen[i], key + " missing " + i);
        totals.visible++;
      }
    }
    if (span < 20) {
      const ref = partition([source], view);
      const fast = partition([{ ...source, buckets, memory }], view);
      const repeat = partition([{ ...source, buckets, memory }], view);
      assert.deepEqual(fast.spans, ref.spans, key);
      assert.deepEqual(repeat.spans, ref.spans, key);
      assert(
        Buffer.from(fast.buffer).equals(Buffer.from(ref.buffer)),
        key + " changed cached geometry",
      );
      assert(
        Buffer.from(repeat.buffer).equals(Buffer.from(ref.buffer)),
        key + " changed repeated geometry",
      );
      totals.children += ref.count;
      totals.cached += repeat.reused;
      totals.intersections += fast.reused;
    }
    totals.poses++;
  }
  local.enable(false);
  await spark.driveSort();
  assert.equal(fallbacks, 1);
  spark.orderingTexture.dispose();
  totals.peaks++;
}
assert.equal(totals.peaks, 128);
assert(totals.cached > 0 && totals.intersections > 0);
console.log(totals);
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v27/") + "summits.json",
  JSON.stringify({ ...totals, passed: true }),
);
