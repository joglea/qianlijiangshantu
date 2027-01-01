// Local instrumented build. Each layer contributes to a separate channel
// with the real Gaussian opacity, camera, sorting and occlusion.
import { build } from "vite";
await build({
  build: { copyPublicDir: false, outDir: "checks/v41/layers-js" },
  logLevel: "warn",
  plugins: [
    {
      name: "visible-minerals",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/renderer.js")) return;
        const point = "if(rgba.a<.002) return;\n   vRgba";
        if (!code.includes(point)) throw Error("Check layer marker");
        return code
          .replace(
            point,
            "if(rgba.a<.002) return;\n   rgba.rgb=actor==65535u?vec3(1.,0.,0.):(sourceFace||(actor==1u&&wp.y>9.))?vec3(0.,1.,0.):actor==65534u?vec3(0.,0.,1.):vec3(0.);\n   vRgba",
          )
          .replace(
            "fragmentShader: silk,",
            "fragmentShader: silk.replace('vec4(color,1.)','vec4(a.rgb,1.)'),",
          );
      },
    },
  ],
});
