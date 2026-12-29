// Inspect the exact bank used by both the single-object and flight loaders.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { DataUtils } from "three";

const source = fs.readFileSync("public/strata16.gsz");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file + ".json"));
const book = read("peaks"),
  reverse = read("reverse14"),
  stats = read("checks/v16/strata");
assert.deepEqual(source, fs.readFileSync("dist/strata16.gsz"));
assert.equal(digest(source), stats.summary.sha256);
const compiled = await build({
  entryPoints: ["strata.js"],
  format: "esm",
  bundle: true,
  write: false,
});
const { prepareStrata, profileTextures, profileIndex } = await import(
  "data:text/javascript;base64," +
    Buffer.from(compiled.outputFiles[0].contents).toString("base64")
);
let loads = 0;
const load = async (path) => {
  assert.equal(path, "../strata16.gsz");
  loads++;
  return gunzipSync(source);
};
const [bank, again] = await Promise.all([
  prepareStrata(load),
  prepareStrata(load),
]);
assert(bank === again && loads === 1);
const table = profileTextures.sections16.value.image;
const {
  data,
  width: w,
  height: h,
  depth: n,
} = profileTextures.pigments16.value.image;
assert.equal(n, 128);
assert.equal(table.width, w + 1);
assert.equal(table.height, n);
assert.equal(bank.size, n);
let dabs = 0,
  peakRatio = 0;
for (const [code, k] of profileIndex) {
  const meta = stats.peaks[code],
    peak = book[code],
    record = reverse[peak.key];
  assert.equal(record.front, meta.frontHash);
  assert.equal(meta.front, peak.front);
  assert.equal(meta.rear, peak.shell - peak.front);
  assert.equal(
    digest(data.subarray(w * h * k * 4, w * h * (k + 1) * 4)),
    meta.fieldHash,
  );
  const row = table.data.subarray((w + 1) * 4 * k, (w + 1) * 4 * (k + 1));
  assert(row.every(Number.isFinite));
  assert.equal(row[3], Number(code));
  for (let i = 4; i < row.length; i += 4)
    assert(row[i + 2] >= 2 && row[i + 3] >= 1);
  const strokes = bank.get(peak.key);
  assert(strokes.length > 0 && strokes.length === meta.nibs * 16);
  const bits = new Uint16Array(
    strokes.buffer,
    strokes.byteOffset,
    strokes.length / 2,
  );
  for (let j = 0; j < strokes.length; j += 16) {
    for (let a = 2; a <= 4; a++)
      assert(Number.isFinite(DataUtils.fromHalfFloat(bits[j / 2 + a])));
    assert(
      strokes[j + 3] && strokes[j + 12] && strokes[j + 13] && strokes[j + 14],
    );
    peakRatio = Math.max(
      peakRatio,
      Math.exp(((strokes[j + 12] - strokes[j + 13]) * 21) / 254),
    );
    dabs++;
  }
}
assert(peakRatio < 3.5);
assert.equal(dabs, stats.summary.nibs);
const result = { peaks: bank.size, loads, dabs, peakRatio, passed: true };
fs.writeFileSync(
  (process.env.QIANLI_CHECK_DIR || "checks/v16/") + "field.json",
  JSON.stringify(result, null, 1),
);
console.log(result);
