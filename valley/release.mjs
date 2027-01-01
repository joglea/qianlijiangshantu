// Rebuild only the valley, with no reference to the full installation.
import { build } from "vite";
import { mkdir, readFile, writeFile, copyFile, rename } from "node:fs/promises";
const out = "dist-valley";
await build({
  configFile: false,
  base: "./",
  build: {
    target: "es2022",
    outDir: out,
    copyPublicDir: false,
    rollupOptions: { input: ["valley.html"] },
    chunkSizeWarningLimit: 900,
  },
});
const html = await readFile(out + "/valley.html", "utf8");
const local = html.replace(/<a href="\.\/index\.html">[^<]*<\/a>/u, "");
if (local === html) throw Error("Check valley help link");
await writeFile(out + "/valley.html", local);
await rename(out + "/valley.html", out + "/index.html");
await mkdir(out + "/valley", { recursive: true });
for (const file of [
  "ridge.jpg",
  "bank.jpg",
  "marks.jpg",
  "model.json",
  "registry.gz",
  "floor.gz",
  "valley.gz",
]) {
  await copyFile("public/valley/" + file, out + "/valley/" + file);
}
for (const file of [
  "brush.woff2",
  "THREE-LICENSE.txt",
  "BRUSH-LICENSE.txt",
  "FFLATE-LICENSE.txt",
]) {
  await copyFile("public/" + file, out + "/" + file);
}
await copyFile("LICENSE", out + "/LICENSE");
const source = (await readFile("public/credits.txt", "utf8"))
  .split("此为独立")[0]
  .replace("三维高斯的画心取色依据", "画心取色依据");
await writeFile(
  out + "/credits.txt",
  source +
    "云起千峰是独立的数字空间演绎。侧背面、遮挡区和极近处的笔触根据可见部分推演。原画对照显示原卷局部。\nThree.js r182 / fflate / Ma Shan Zheng 题名子集\n",
);
