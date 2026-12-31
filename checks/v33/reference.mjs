import { build } from "vite";
// Remove only the depth seed. All model blobs, packing, motion and colours
// must match the production comparison, including the new shoulders.
await build({
  build: { copyPublicDir: false, outDir: "checks/v33/fullDepth" },
  logLevel: "warn",
  plugins: [
    {
      name: "full-depth",
      enforce: "pre",
      transform(source, id) {
        if (!id.endsWith("/cover-pass.js")) return;
        if (!source.includes("mat.depthTest = occlusion.value.x >= 1;"))
          this.error("Depth gate changed");
        return source.replace(
          "mat.depthTest = occlusion.value.x >= 1;",
          "mat.depthTest = false;",
        );
      },
    },
  ],
});
