import { build } from "vite";
// Classify the topmost contributing splats. Green is the shared rock bed,
// coral the continuous registered surface, blue the rear models, cream
// the mountain fronts. The render order and alpha are unchanged.
const coords = process.env.WORLD_COORDS === "1";
await build({
  build: {
    outDir: coords ? "checks/v33/xyz" : "checks/v33/id",
    copyPublicDir: false,
  },
  logLevel: "warn",
  plugins: [
    {
      name: "materials",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/motion.js"))
          return code.replace(
            "if(actor==65529u ||",
            "bool fill33=actor==65529u; if(actor==65529u ||",
          );
        if (id.endsWith("/renderer.js"))
          return code.replace(
            "if(rgba.a<.002) return;\n   vRgba",
            `if(rgba.a<.002) return;
   ${coords ? "rgba.rgb=vec3((wp.x-4400.)/1800.,wp.y/355.,(wp.z+650.)/1250.);" : "rgba.rgb=fill33?vec3(.94,.12,.93):actor==1u?(wp.y>2.?vec3(.99,.12,.18):vec3(.18)):actor==65535u?vec3(.05,.92,.18):actor==65534u?(sourceFace?vec3(.99,.95,.72):vec3(.13,.2,.98)):actor==65531u?vec3(.15,.76,.97):actor==65532u?vec3(.96,.74,.08):vec3(.04);"}
   vRgba`,
          );
      },
    },
  ],
});
