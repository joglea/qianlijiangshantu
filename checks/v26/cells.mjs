// Exercise the real worker partitioner with all 128 original, packed peaks.
import { partition } from "../../stone-cells.js";
import { packSplats } from "../../splat-pack.js";
import { DataUtils, Vector3 } from "three";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import fs from "node:fs";
const peaks = Object.values(JSON.parse(fs.readFileSync("peaks.json")));
const output = {
  peaks: 0,
  active: 0,
  tiers: [0, 0, 0],
  highest: 0,
  smallest: Infinity,
  children: 0,
};
for (const p of peaks) {
  const { key: name, front, origin, count, center, size, crest } = p;
  const data = gunzipSync(fs.readFileSync("public/atlas/" + name + ".gsp"));
  const pack = packSplats({ key: name, data, range: { offset: 0, count } });
  const bytes = pack.bytes.subarray(0, count * 16);
  const copy = bytes.slice();
  const sources = [{ name, bytes, origin, front }];
  const target = new Vector3(
    0.6 * crest[0] + 0.4 * center[0],
    crest[1] - 0.327 * size[1],
    crest[2] - 0.183 * size[2],
  );
  const yaw = 2.95,
    tilt = 0.49;
  const back = new Vector3(
    Math.cos(tilt) * Math.sin(yaw),
    Math.sin(tilt),
    Math.cos(tilt) * Math.cos(yaw),
  );
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = back.clone().cross(right);
  const radius = 1.28 * Math.hypot(...size);
  const span = Math.max(14, size[1] * 0.375, size[0] * 0.113) * 0.8 ** 9;
  const view = {
    eye: target.addScaledVector(back, radius).toArray(),
    right: right.toArray(),
    up: up.toArray(),
    back: back.toArray(),
    pixels: 506,
    budget: 28672,
    aspect: 1.5,
    ortho: false,
    span,
    tan: (span * 0.5) / radius,
  };
  const rock = partition(sources, view);
  const { buffer, tiers, spans } = rock;
  assert(rock.count <= view.budget);
  assert(rock.count === tiers[0] * 8 + tiers[1] * 20 + tiers[2] * 44);
  const indices = new Set();
  let last = 0;
  for (const group of spans) {
    assert(group.lo === last && group.hi > group.lo);
    for (const id of group.ids) {
      assert(!indices.has(id) && id < count);
      assert.equal(id < front, group.front);
      indices.add(id);
    }
    last = group.hi;
  }
  assert(
    last === rock.count && indices.size === tiers.reduce((a, b) => a + b, 0),
  );
  const raw = new Uint8Array(buffer),
    bits = new Uint16Array(buffer);
  for (let i = 0; i < rock.count; i++) {
    assert(raw[i * 16 + 3] > 0);
    for (let j = 0; j < 3; j++) {
      assert(Number.isFinite(DataUtils.fromHalfFloat(bits[8 * i + 2 + j])));
      assert(raw[16 * i + 12 + j] > 0);
    }
  }
  if (name === "peak0803" || name === "peak0413") {
    assert.deepEqual(partition(sources, view), rock);
    const onlyFront = partition(sources, { ...view, ortho: true });
    assert(onlyFront.spans.every((t) => t.front));
  }
  assert.deepEqual(bytes, copy);
  output.peaks++;
  if (rock.count) output.active++;
  output.children += rock.count;
  output.highest = Math.max(output.highest, rock.count);
  output.smallest = Math.min(output.smallest, rock.count);
  tiers.forEach((v, i) => (output.tiers[i] += v));
}
assert.equal(output.peaks, 128);
output.passed = true;
console.log(output);
fs.writeFileSync((process.env.QIANLI_CHECK_DIR || "checks/v26/") + "cells.json", JSON.stringify(output));
