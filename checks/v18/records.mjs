// Compare full buffers and every index boundary against the V17 loader.
// In a release archive we can replay the checks from the stored digests.
import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { packSplats } from "../../splat-pack.js";
const root = "checks/v18/",
  legacy = !fs.existsSync(root + "records.json") && fs.existsSync(root + "legacy.txt");
const baseline = legacy
  ? {}
  : JSON.parse(fs.readFileSync(root + "records.json")).rows;
const source = fs.readFileSync("atlas.js", "utf8");
const old = legacy
  ? fs
      .readFileSync(root + "legacy.txt", "utf8")
      .replace("function read(", "function original(")
  : "export const original=null;";
const b = await build({
  stdin: {
    contents: source + "\n" + old + '\nimport {ends} from "./rock-grain";',
    resolveDir: process.cwd(),
  },
  write: false,
  platform: "browser",
  format: "esm",
  bundle: true,
});
const { loadRecords, original } = await import(
  "data:text/javascript;base64," +
    Buffer.from(b.outputFiles[0].contents).toString("base64")
);
globalThis.fetch = async (name) =>
  new Response(
    fs.readFileSync(
      new URL(String(name), new URL("../../public/", import.meta.url)),
    ),
  );
const book = JSON.parse(fs.readFileSync("peaks.json"));
const cases = [];
for (const [code, m] of Object.entries(book)) {
  cases.push([m.key], [m.key, m], ["face" + code], ["ridge" + code]);
}
for (let i = 0; i < 36; i++)
  for (const group of ["shore", "rock", "near", "far"])
    cases.push([group + String(i).padStart(2, "0")]);
const signature = ({ bytes, n, total, baseEnd }) => ({
  n,
  total,
  baseEnd,
  hash: createHash("sha256").update(bytes).digest("hex"),
});
let count = 0;
for (const [key, range] of cases) {
  const name = key + (range ? "-solo" : "");
  const now = packSplats(await loadRecords(key, range));
  if (legacy) baseline[name] = signature(await original(key, null, range));
  assert.deepEqual(signature(now), baseline[name], name);
  count += now.total;
}
assert.equal(cases.length, 656);
if (legacy)
  fs.writeFileSync(
    root + "records.json",
    JSON.stringify({
      passed: true,
      cases: cases.length,
      count,
      rows: baseline,
    }),
  );
console.log("Byte-identical buffers", cases.length, "records", count);
