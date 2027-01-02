// Produce a static standalone site without links to sibling installations.
import { build } from "vite";
import { mkdir, readFile, writeFile, copyFile, rename } from "node:fs/promises";
const full = process.argv.includes("--scroll");
const name = full ? "scroll" : "valley";
const out = "dist-" + name;
const entry = name + ".html";
await build({
  configFile: false,
  base: "./",
  build: {
    target: "es2022",
    outDir: out,
    copyPublicDir: false,
    rollupOptions: { input: [entry] },
    chunkSizeWarningLimit: 900,
  },
});
const html = await readFile(out + "/" + entry, "utf8");
const local = full
  ? html.replace(/<a href="\.\/valley\.html">[\s\S]*?(?=<\/dialog>)/u, "")
  : html.replace(/<a href="\.\/index\.html">[^<]*<\/a>/u, "");
if (local === html) throw Error("Check valley help link");
await writeFile(out + "/" + entry, local);
await rename(out + "/" + entry, out + "/index.html");
await mkdir(out + "/" + name, { recursive: true });
for (const file of full
  ? [
      ...Array.from({ length: 10 }, (_, i) => i + ".jpg"),
      "ribbon.jpg",
      "marks.jpg",
      "model.json",
    ]
  : [
      "ridge.jpg",
      "bank.jpg",
      "marks.jpg",
      "model.json",
      "registry.gz",
      "floor.gz",
      "valley.gz",
    ]) {
  await copyFile("public/" + name + "/" + file, out + "/" + name + "/" + file);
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
    (full
      ? "全卷入画包含 128 座山峰模型。原卷局部用于表面取色和对照，隐蔽山势与附属景物为三维推演。\nThree.js r182 / Ma Shan Zheng 题名子集\n"
      : "云起千峰是独立的数字空间演绎。侧背面、遮挡区和极近处的笔触根据可见部分推演。原画对照显示原卷局部。\nThree.js r182 / fflate / Ma Shan Zheng 题名子集\n"),
);
