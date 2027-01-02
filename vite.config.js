import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  // Spark 2.4 allocates its order texture by capacity. Only the active
  // prefix is consumed by an instanced draw. Preserve that capacity and
  // the full sorted result, but avoid copying several million unused
  // indices whenever a new mountain enters. Keep the last CPU image
  // attached to Three, and transfer only the spare to the next sort.
  optimizeDeps: { exclude: ["@sparkjsdev/spark"] },
  plugins: [
    {
      name: "spark-active-order",
      enforce: "pre",
      transform(source, id) {
        if (
          !id
            .replaceAll("\\", "/")
            .endsWith("/@sparkjsdev/spark/dist/spark.module.js")
        )
          return;
        const allocate = "const ordering = new Uint32Array(this.maxSplats);";
        const upload =
          "else uploadU32DataTextureRows(renderer, this.orderingTexture, 4096, rows, result.ordering);";
        if (
          source.split(allocate).length !== 2 ||
          source.split(upload).length !== 2
        )
          this.error("Check the Spark 2.4 order buffer contract");
        // With local ordering there is no readback of Spark's view-dependent
        // distances. Ext splat data for static world-space nodes survives
        // camera changes. Cache per accumulator, not per scene or view.
        const block = "this.ensureGenerate({ maxSplats });";
        if (source.split(block).length !== 2)
          this.error("Check the Spark 2.4 generator contract");
        // Preserve Spark's generator/version checks and every sort on a
        // camera turn. Suppress only a pure side-step on a full depth list.
        const moved =
          "center.distanceTo(this.sortedCenter) > .001 || dir.dot(this.sortedDir) < .999";
        if (source.split(moved).length !== 2)
          this.error("Check the Spark 2.4 flight camera contract");
        const code = source
          .replace(
            moved,
            `(${moved}) &&
          (this.sortRadial !== false || !camera.userData.sameFlightDepth?.(center,dir,this.sortedCenter,this.sortedDir))`,
          )
          .replace(
            block,
            `
          const local=renderer.staticOrder && this.extSplats && !this.covSplats;
          if(local)renderer.claimOrbitTarget?.(this);
          const reset=this.ensureGenerate({maxSplats});
          const previous=local && !reset ? this.staticRanges : null;
          this.staticRanges=null;
          if(local){
            const spans=new Map();
            for(const row of this.mapping){
              const old=previous?.get(row.base);
              if(!old || row.node!==old.node || row.version!==old.version ||
                 row.count!==old.count || row.generator!==old.generator ||
                 row.mappingVersion!==old.mappingVersion || row.covGenerator!==old.covGenerator){
                this.generate({generator:row.generator,covGenerator:row.covGenerator,base:row.base,count:row.count,renderer});
              }
              spans.set(row.base,row);
            }
            this.staticRanges=spans;
            return;
          }`,
          )
          .replace(
            allocate,
            `
        const ordering = this.spareOrdering?.length === this.maxSplats
          ? this.spareOrdering : new Uint32Array(this.maxSplats);
        this.spareOrdering = undefined;
      `,
          )
          .replace(
            upload,
            `
        else {
          const usedRows = Math.ceil(this.activeSplats / 16384);
          if (usedRows > rows) throw Error("Spark order exceeds reserved rows");
          if (usedRows) uploadU32DataTextureRows(renderer, this.orderingTexture, 4096, usedRows, result.ordering);
        }
        const oldImage = this.orderingTexture.image.data;
        if (oldImage !== result.ordering) {
          this.orderingTexture.image.data = result.ordering;
          this.spareOrdering = oldImage;
        }
      `,
          );
        return { code, map: null };
      },
    },
  ],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: [
        "index.html",
        "valley.html",
        "scroll.html",
        "folio.html",
        "mountains.html",
        "review.html",
        "forms.html",
      ],
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5190,
    strictPort: true,
    fs: { allow: [".."] },
  },
  preview: { host: "127.0.0.1", port: 4190, strictPort: true },
});
