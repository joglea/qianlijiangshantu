import * as T from "three";
import assert from "node:assert/strict";
import * as order from "../../flight-order.js";
const eye = new T.Vector3(10150, 174.96, 41.79),
  dir = new T.Vector3(1.22e-16, -0.325568, 0.945519);
const matches = (centre, axis) =>
  order.sameFlightDepth?.(centre, axis, eye, dir) ?? false;
const move = eye.clone().add(new T.Vector3(-1100, 0, 0));
assert(
  matches(move, dir),
  "a lateral translation should preserve every projected depth",
);
assert(!matches(move.clone().addScaledVector(dir, 0.002), dir));
assert(
  !matches(move, dir.clone().applyAxisAngle(new T.Vector3(0, 1, 0), 0.00001)),
);
assert(!matches(eye, new T.Vector3()));
assert(!matches(eye.clone().setScalar(-Infinity), dir));
assert(!matches(eye.clone().add(new T.Vector3(0, 0.01, 0)), dir));
console.log(
  "Sideways flight preserves depth only for an unchanged axis and plane",
);
const view = {
  yaw: Math.PI,
  tilt: (19 * Math.PI) / 180,
  span: 64,
  radius: 150.4,
};
const ridge = (x, z) => (z > 156 && z < 204 ? 136 : 0);
assert.equal(
  order.overlapsRelief?.(view, eye, 1.54, ridge),
  true,
  "a reverse view enters stacked relief",
);
assert.equal(
  order.overlapsRelief?.(view, new T.Vector3(9182, 228, 42), 1.54, () => 91),
  false,
  "do not prepass empty space above the valley",
);
assert.equal(
  order.overlapsRelief?.({ ...view, yaw: 0 }, eye, 1.54, () => 240),
  false,
  "no front prepass",
);
