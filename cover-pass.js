import { opacityBands } from "./opacity-bands.js";
import { probeHistory } from "./probe-history.js";
import * as T from "three";
import cliff from "./cliff-ink.glsl?raw";
import pigment from "./pigment.glsl?raw";
import pressure from "./rock-pressure.json" with { type: "json" };

// The 3D pigment fields serve all angles. Load them before the viewer
// becomes interactive so the first zoom cannot change a pending wash.
export function stonePass(renderer, spark, layer) {
  const primary = spark.material;
  const mat = primary.clone();
  function volume(url) {
    const map = new T.Data3DTexture(null, 128, 128, 128);
    map.format = T.RGBAFormat;
    map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.generateMipmaps = true;
    const ready = fetch(url).then(async (r) => {
      const data = new Uint8Array(await r.arrayBuffer());
      if (!r.ok || data.length !== 128 ** 3 * 4)
        throw Error("Incomplete stone pigment volume");
      map.image.data = data;
      map.needsUpdate = true;
      renderer.initTexture(map);
    });
    return { map, ready };
  }
  const strata = volume("./strata28.bin"),
    facets = volume("./facets29.bin");
  const loaded = Promise.all([strata.ready, facets.ready]);
  const boost = { value: 0 },
    inkLoad = { value: 0 },
    zBuffer = { value: null },
    occlusion = { value: new T.Vector2(0, 1) };
  mat.uniforms = {
    ...primary.uniforms,
    strataField: { value: strata.map },
    facetField: { value: facets.map },
    detailBoost: boost,
    inkLoad,
    occlusion,
    zBuffer,
  };
  const marker = "rgba.rgb=pigment(brushWorld,rgba.rgb,brushWeights);";
  const base = primary.fragmentShader;
  if (!base.includes(marker) || !base.includes(pigment))
    throw Error("Missing pigment stage");
  // Keep the original fine tree, timber and water program. Only stone
  // receives the mip-filtered field in the orbit viewer.
  const compact = base.replace(pigment, "#define ORBIT_STONE\n" + pigment);
  const solo = renderer.domElement.id === "solo";
  mat.fragmentShader = solo
    ? base.replace("void main() {", cliff + "\nvoid main() {").replace(
        marker,
        `vec3 plain=rgba.rgb;
      ${marker}
      float gain=detailBoost*smoothstep(10.,35.,brushDensity);
      if(brushWeights.w>.48&&gain>.001){
        float shadow=1.-smoothstep(.16,.39,plain.g);
        vec3 body=rgba.rgb+gain*(.24+inkLoad*(.33+.32*shadow))*(rgba.rgb-plain);
        rgba.rgb=incise(body,rockLocal,1./max(1.,brushDensity),gain*(1.28+.2*inkLoad));
        if(inkLoad>.001)rgba.rgb=rockCuts(rgba.rgb,plain,rockLocal,1./max(1.,brushDensity),gain*inkLoad);
      }else if(brushWeights.w>.48&&brushDensity<20.){
        rgba.rgb=flanks(brushWorld,rgba.rgb,brushDensity);
      }else if(brushWeights.w<-.5&&detailBoost>.001){
        rgba.rgb=sprigs(rgba.rgb,detailBoost*inkLoad);
      }`,
      )
    : compact
        .replace(
          "void main() {",
          cliff +
            "\nuniform vec2 occlusion;uniform sampler2D zBuffer;\nvoid main() {",
        )
        .replace(
          marker,
          `
   if(brushWeights.w>.48){
      // The faint tails still deposit their full colour and opacity.
      // Resolve mineral detail in the cores instead of repeating it
      // across the overlapping tails of distant ellipsoids.
      float weight=smoothstep(.025,.105,rgba.a);
      if(occlusion.x>.0){
        vec4 h=texelFetch(zBuffer,ivec2(gl_FragCoord.xy),0);
        float depth=1./(gl_FragCoord.w*occlusion.y);
        float dev=sqrt(max(.000006,h.g-h.r*h.r));
        float front=1.-smoothstep(.975,.994,h.a)*smoothstep(.67,1.6,(depth-h.r)/(dev+.001));
        float share=h.b/max(.001,h.a);
        float core=smoothstep(.098,.174,rgba.a);
        float amount=mix(1.,core/max(.38,share),smoothstep(.37,.67,share));
        weight=mix(weight,front*amount,occlusion.x);
      }
      if(weight>.001){
        vec3 body=cliffInk(rgba.rgb,brushWeights);
        rgba.rgb+=weight*(body-rgba.rgb);
      }
   }else rgba.rgb=pigment(brushWorld,rgba.rgb,brushWeights);`,
        );
  // Waterfall views keep the ordinary water, vegetation and timber
  // program. Specialise only the stone material at compile time, so
  // large overlapping falls need no procedural rock cuts per fragment.
  const spring = primary.clone();
  spring.uniforms = mat.uniforms;
  spring.fragmentShader = base.replace(
    pigment,
    "#define CASCADE_VIEW\n" + pigment,
  );
  const cover = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const history = probeHistory(
    cover,
    (globalThis.innerWidth < 700 ? 0 : 136) * 1024 * 1024,
  );
  renderer.domElement.addEventListener("webglcontextrestored", history.clear);
  const mask = primary.clone();
  // The first two moments saturate at two radii. For M-0906 only,
  // keep a further 0.7 radii of overlap in the occlusion probe.
  // Keep all depths in the colour pass and in every other mountain.
  const useShell = { value: false };
  const nearPlane = "if (viewCenter.z >= 0.0) {";
  if (!mask.vertexShader.includes(nearPlane))
    throw Error("Unexpected Spark projection");
  mask.vertexShader =
    "uniform bool useShell;\n" +
    mask.vertexShader.replace(
      nearPlane,
      "if(useShell && -viewCenter.z>distVeil*2.7)return; " + nearPlane,
    );
  mask.uniforms = { ...mat.uniforms, useShell };
  mask.blending = T.CustomBlending;
  mask.blendSrc = T.OneFactor;
  mask.blendDst = T.OneMinusSrcAlphaFactor;
  mask.fragmentShader = base
    .replace(pigment, "uniform vec2 occlusion;")
    .replace(
      marker,
      `
    float depth=clamp(1./(gl_FragCoord.w*occlusion.y),0.,2.);
    fragColor=vec4(depth,depth*depth,smoothstep(.098,.174,rgba.a),1.)*rgba.a;
    return;`,
    );

  // Seed full-resolution depth only behind fully covered, near rock.
  // The first two moments are premultiplied by coverage. Leave the whole
  // front surface and at least the calibrated clearance intact. Pixels
  // at silhouettes and high-variance layers keep the normal blend.
  // Minimum clearance in units of orbit radius. The short, surveyed
  // M-0906 shell has a separately checked envelope. For unknown and
  // larger shells keep the full default guard behind the mean.
  const clearance = { value: 2.6 };
  const depthSeed = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        moments: zBuffer,
        clearance,
        radius: occlusion,
        lens: { value: new T.Vector2() },
      },
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      depthFunc: T.AlwaysDepth,
      vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `uniform float clearance;uniform sampler2D moments; uniform vec2 radius,lens;
    void main(){
       vec4 h=texelFetch(moments,ivec2(gl_FragCoord.xy),0);
       float m=h.r/max(.001,h.a);
       float dev=sqrt(max(0.,h.g/max(.001,h.a)-m*m));
       float depth=(m+max(clearance,16.*dev))*radius.y;
       gl_FragDepth=h.a>=1. && m<1.55 && radius.x>=1.?
         .5*(1.-lens.x+lens.y/max(.01,depth)):1.;
    }`,
    }),
  );
  depthSeed.frustumCulled = false;
  mat.depthWrite = false;
  const bands = solo
    ? null
    : opacityBands(renderer, spark, layer, mat, spring, base, pigment, marker);
  let panoramic = false;
  let enabled = false;
  return {
    ready: bands ? Promise.all([loaded, bands.ready]) : loaded,
    setup(on, span, fit, radius, mountain) {
      inkLoad.value = pressure[mountain] ?? 0;
      useShell.value = mountain === "peak0906";
      clearance.value = mountain === "peak0906" ? 1.15 : 2.6;
      const depth =
        on &&
        !solo &&
        span < 45 &&
        renderer.extensions.has("EXT_color_buffer_float");
      occlusion.value.set(
        depth ? 1 - T.MathUtils.smoothstep(span, 30, 45) : 0,
        radius,
      );
      // Keep the near-field moments path for rock cuts. Both passes use
      // the actual drawing-buffer dimensions, including on mobile.
      panoramic =
        on &&
        !solo &&
        span >= 45 &&
        renderer.extensions.has("EXT_color_buffer_float");
      enabled = on;
      boost.value = fit
        ? 1 - T.MathUtils.smoothstep(span / fit, 0.06, 0.29)
        : 1 - T.MathUtils.smoothstep(span, 4, 23);
    },
    render(scene, camera) {
      const update = spark.autoUpdate;
      if (occlusion.value.x > 0) {
        const { target, hit } = history.select(
          scene,
          camera,
          primary.uniforms,
          layer.width,
          layer.height,
          useShell.value,
          occlusion.value.y,
        );
        if (!hit) {
          spark.material = mask;
          renderer.setRenderTarget(target);
          try {
            renderer.render(scene, camera);
          } finally {
            spark.material = primary;
            renderer.setRenderTarget(layer);
          }
          spark.autoUpdate = false;
        } else
          spark.orbitOrder.probeHits = (spark.orbitOrder.probeHits || 0) + 1;
        zBuffer.value = target.texture;
      } else history.clear();
      if (bands && camera.userData.freeFlight && !enabled)
        return bands(scene, camera, "flight");
      if (panoramic) return bands(scene, camera);
      if (bands && camera.userData.fixedWater)
        return bands(scene, camera, "water");
      if (enabled) spark.material = mat;
      else if (camera.userData.waterfall) spark.material = spring;
      const clear = renderer.autoClear;
      mat.depthTest = occlusion.value.x >= 1;
      if (mat.depthTest) {
        const e = camera.projectionMatrix.elements;
        depthSeed.material.uniforms.lens.value.set(e[10], e[14]);
        renderer.render(depthSeed, camera);
        renderer.autoClear = false;
      }
      try {
        renderer.render(scene, camera);
      } finally {
        spark.material = primary;
        spark.autoUpdate = update;
        renderer.autoClear = clear;
        zBuffer.value = null;
      }
    },
  };
}
