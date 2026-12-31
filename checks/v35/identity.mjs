import { build } from "vite";
const modes = process.argv.slice(2);
for (const mode of modes) {
  await build({
    build: { copyPublicDir: false, outDir: "checks/v35/" + mode + "-js" },
    logLevel: "warn",
    plugins: [
      {
        name: "shoulder-layers",
        enforce: "pre",
        transform(code, id) {
          if (id.endsWith("/motion.js"))
            return code.replace(
              "if(actor==65529u ||",
              "bool collar=actor==65529u; if(actor==65529u ||",
            );
          if (!id.endsWith("/renderer.js")) return;
          const expr = {
            masks:
              "rgba.rgb=collar?vec3(.98,.05,.92):actor==1u?(wp.y>2.?vec3(.99,.12,.18):vec3(.18)):actor==65535u?vec3(.05,.92,.18):actor==65534u?(sourceFace?vec3(.99,.95,.72):vec3(.13,.2,.98)):actor==65531u?vec3(.15,.76,.97):actor==65532u?vec3(.96,.74,.08):vec3(.04);",
            location:
              "rgba.rgb=vec3((wp.x-4600.)/1700.,wp.y/275.,(wp.z+540.)/1120.);",
            bed: "if(actor==1u && wp.y>4.)return;",
            halo: "if(collar)return;",
            bare: "if(actor==65535u && !collar)return;",
          }[mode];
          if (!expr) throw Error("Unknown mode");
          return code.replace(
            "if(rgba.a<.002) return;\n   vRgba",
            "if(rgba.a<.002) return;\n   " + expr + "\n   vRgba",
          );
        },
      },
    ],
  });
}
