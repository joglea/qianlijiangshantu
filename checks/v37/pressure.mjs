// Run from the project root against the local preview with its full public/
// assets. Alternate launch order and leave previous measurements intact.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { build } from "vite";

const root = "checks/v37/";
const trials = [
  ["baseA", "previous"],
  ["newA", "candidate"],
  ["newB", "candidate"],
  ["baseB", "previous"],
  ["baseC", "previous"],
  ["newC", "candidate"],
];
export function timing(runs) {
  const stats = (a) => {
    const sorted = a.toSorted((x, y) => x - y);
    return {
      n: a.length,
      median: sorted[Math.floor(a.length * 0.5)],
      p95: sorted[Math.ceil(a.length * 0.95) - 1],
      max: sorted.at(-1),
      above100: a.filter((t) => t > 100).length,
    };
  };
  const dt = stats(runs.flatMap((s) => s.rows.map((r) => r.dt)));
  const water = stats(
    runs.flatMap((s) =>
      s.water.slice(1).map((v, i) => +(v - s.water[i]).toFixed(2)),
    ),
  );
  return { ...dt, water, draws: runs.map((s) => s.concurrent) };
}
async function main() {
  if (!process.argv.includes("--existing")) {
    execFileSync(process.execPath, [root + "baseline.mjs"], {
      stdio: "inherit",
    });
    await build({
      build: { copyPublicDir: false, outDir: root + "candidate" },
      logLevel: "warn",
    });
  }
  if (process.argv.includes("--build-only")) return;
  const dir = fs.mkdtempSync(root + "rerun-") + "/";
  console.log("Saving pressure controls in", dir);
  const runs = { previous: [], candidate: [] };
  for (const [label, bundle] of trials) {
    const ref = path.resolve(root, bundle);
    assert(fs.existsSync(path.join(ref, "index.html")));
    execFileSync(process.execPath, [root + "load.mjs", label, "0801"], {
      stdio: "inherit",
      env: {
        ...process.env,
        QIANLI_CHECK_DIR: dir,
        QIANLI_REFERENCE_BUNDLE: ref,
        WATER_BUILD: ref,
        LIVE_WATER: "1",
        LOAD: "1",
        MEASURE_GPU: "0",
      },
    });
    const trace = JSON.parse(fs.readFileSync(dir + label + "/trace.json"))[
      "0801"
    ];
    runs[bundle].push(trace);
  }
  const old = timing(runs.previous),
    now = timing(runs.candidate);
  console.table({ previous: old, candidate: now });
  fs.writeFileSync(dir + "result.json", JSON.stringify({ old, now }, null, 2));
  assert(
    now.p95 < old.p95 &&
      now.median < old.median &&
      now.max < old.max &&
      now.max < 144.8,
    "Pressure regression",
  );
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename)
  await main();
