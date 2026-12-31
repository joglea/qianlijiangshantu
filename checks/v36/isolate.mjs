// One change at a time, starting from the exact release-35 sources.
// The worker build must receive the same transform as the page.
import { build } from "vite";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const swaps = {
  previous: [],
  geometry: ["shoulders.js"],
  wash: ["renderer.js", "motion.js"],
  queue: ["flight-order.js"],
  order: ["view-order.js", "cover-pass.js", "stone-cells.js"],
  guard: ["subject-order.js"],
};
const read = (hash, name) =>
  execFileSync(
    "git",
    [
      "-c",
      "safe.directory=" + process.cwd().replaceAll("\\", "/"),
      "show",
      hash + ":" + name,
    ],
    { encoding: "utf8" },
  ).replaceAll("\r\n", "\n");
// Use the original Spark transform as well, including its worker setup.
const configFile = "checks/v36/previous-sources/vite.config.mjs";
fs.mkdirSync("checks/v36/previous-sources", { recursive: true });
fs.writeFileSync(configFile, read("7fa9876", "vite.config.js"));
for (const group of process.argv.slice(2)) {
  if (!swaps[group]) throw Error(group);
  const map = new Map();
  for (const file of new Set([
    ...Object.values(swaps).flat(),
    "orbit-ranks.js",
    "probe-history.js",
  ])) {
    map.set(
      file,
      read(swaps[group].includes(file) ? "7b039ed" : "7fa9876", file),
    );
  }
  // renderer.js sets both water flags in v34 too.
  const applied = new Set();
  const plugins = () => [
    {
      name: "component-swap",
      enforce: "pre",
      load(id) {
        const file = id.split("/").at(-1).replace("?raw", "");
        if (!map.has(file)) return;
        applied.add(file);
        return map.get(file);
      },
    },
  ];
  await build({
    configFile,
    build: { copyPublicDir: false, outDir: "checks/v36/" + group },
    plugins: plugins(),
    worker: { plugins },
    logLevel: "warn",
  });
  for (const file of swaps[group])
    if (!applied.has(file)) throw Error("missing " + file);
  console.log(group);
}
