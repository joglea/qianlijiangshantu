import { build } from "vite";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
// Restore the last release for pressure tests. Swap both page and
// worker code, keep the same public assets and installed Spark version.
const source = new Map();
for (const name of [
  "main.js",
  "rock-detail.js",
  "stone-forecast.js",
  "forecast.worker.js",
  "cover-pass.js",
  "probe-history.js",
  "renderer.js",
  "shoulders.js",
  "view-order.js",
  "opacity-bands.js",
]) {
  source.set(
    resolve(name).replaceAll("\\", "/"),
    execFileSync(
      "git",
      [
        "-c",
        "safe.directory=" + process.cwd().replaceAll("\\", "/"),
        "show",
        "932ac26:" + name,
      ],
      { encoding: "utf8" },
    ).replaceAll("\r\n", "\n"),
  );
}
const seen = new Set();
const plugins = () => [
  {
    name: "release-36",
    enforce: "pre",
    load(id) {
      const path = id.split("?")[0];
      if (source.has(path)) {
        seen.add(path);
        return source.get(path);
      }
    },
  },
];
await build({
  build: { copyPublicDir: false, outDir: "checks/v37/previous" },
  plugins: plugins(),
  worker: { plugins },
  logLevel: "warn",
});
for (const file of source.keys())
  if (!seen.has(file)) throw Error("Missing baseline source " + file);
