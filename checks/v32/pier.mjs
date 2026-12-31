import assert from "node:assert/strict";
import { foundations } from "../../foundations.js";
import { half } from "../../order-grid.js";
import fs from "node:fs";
const plans = JSON.parse(fs.readFileSync("foundations.json")).detail12;
const index = plans.findIndex((t) => t[0] === "H-0806");
const [, x, y, z] = plans[index];
const origin = JSON.parse(fs.readFileSync("catalog.json")).find(
  (t) => t[0] === "detail12",
)[1];
const marks = foundations("detail12").parts[index],
  h = new Uint16Array(marks.buffer);
assert.deepEqual(marks, foundations("draftdetail12").parts[index]);
const pos = Array.from({ length: marks.length / 16 }, (_, i) =>
  origin.map((o, j) => o + half[h[i * 8 + j + 2]] - [x, y, z][j]),
);
for (const side of [-1, 1]) {
  for (let i = 0; i < 6; i++) {
    const foot = (i - 2.5) * 3.7;
    assert(
      pos.some(
        ([a, b, c]) =>
          Math.abs(a - foot) < 0.3 &&
          Math.abs(c - side * 5.75) < 0.3 &&
          b > 0.45 &&
          b < 1.2,
      ),
      "Missing stone shoe",
    );
  }
  for (let j = -9; j <= 9; j += 0.25)
    assert(
      pos.some(
        ([a, b, c]) =>
          Math.abs(a - j) < 0.3 &&
          Math.abs(c - side * 5.75) < 0.3 &&
          Math.abs(b - 4.7) < 0.26,
      ),
      "Missing lateral tie",
    );
}
console.log("H-0806: 12 bases and two connecting timbers checked");
