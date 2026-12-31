import { build } from "esbuild";
import assert from "node:assert/strict";
import { Vector3, Scene, Object3D } from "three";
import { test } from "node:test";
const b = await build({
  entryPoints: ["atlas.js"],
  bundle: true,
  write: false,
  format: "esm",
  platform: "browser",
});
const { Atlas } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
globalThis.innerWidth = 1200;
const atlas = new Atlas();
function survey(x) {
  const scene = {
    target: new Vector3(x, 126, 184),
    span: 64,
    radius: 150.4,
    yaw: Math.PI,
    tilt: (19 * Math.PI) / 180,
    flight: true,
    mist: true,
    fineShore: true,
    showEstimates: true,
  };
  return [...atlas.plan(scene, 1200 / 780, true, false).keys()]
    .filter((t) => /^(peak|ridge)/.test(t))
    .map((s) => s.slice(-4));
}
const initial = survey(10150);
console.log(initial);
for (const key of ["0512", "0511"])
  assert(initial.includes(key), "nearby ridge missing before launch " + key);

test("preload the approaching far section before the first lateral step", () => {
  const pose = {
    target: new Vector3(10150, 126, 184),
    span: 64,
    radius: 150.4,
    yaw: Math.PI,
    tilt: (19 * Math.PI) / 180,
    flight: true,
    mist: true,
    fineShore: true,
  };
  const keys = atlas.plan(pose, 1200 / 780, true, false);
  assert(keys.has("far23"));
  // A symmetric extra tile in the opposite direction was immediately
  // retired after one or two frames, forcing a second full remapping.
  const strafe = {
    ...pose,
    target: pose.target.clone().add(new Vector3(-48, 0, 0)),
  };
  const after = atlas.plan(strafe, 1200 / 780, true, false);
  const banks = (m) => [...m.keys()].filter((t) => t.startsWith("far")).sort();
  assert.deepEqual(banks(after), banks(keys), "unstable far banks on launch");
  assert(!keys.has("near23") && !keys.has("shore23"));
});
test("reserve GPU rows once when a full peak is already covering a pending ridge", () => {
  const a = new Atlas(new Scene());
  const put = (k, n) => {
    const mesh = new Object3D();
    mesh.userData.size = n;
    a.live.set(k, { mesh, used: performance.now() });
  };
  for (const filler of [6400000, 5530000]) {
    put("peak0801", 1200000);
    put("peak0811", 301000);
    put("ridge0811", 26000);
    put("shore13", filler);
    a.predictMoving = true;
    a.onDeck = ["peak0801", "peak0811"];
    a.upcoming = new Set(a.onDeck);
    a.fetch = () => Promise.resolve();
    a.sync(
      new Map([
        ["ridge0801", null],
        ["ridge0811", null],
        ["shore13", null],
      ]),
      true,
    );
    assert(a.keys.has("peak0801"));
    assert(a.keys.has("peak0811"));
    assert(!a.keys.has("ridge0811"));
    assert(a.count === filler + 1501000);
    a.keys.clear();
  }
});
