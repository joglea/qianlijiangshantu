import * as T from "three";

// A light first pass accumulates the first two moments of visible depth
// and the fraction contributed by dense Gaussian cores. Only the pigment
// cost is reduced in occluded tails. All splats retain their opacity and
// baked radiance. This pass does not use a previous frame.
export function coverPass(renderer, spark, layer) {
  // Keep the travel, overview and registered front shader identical to
  // the single-pass shader. Share Spark's live uniform objects, including
  // the animation and parent/child maps, between the two programs.
  const primary = spark.material;
  const mat = primary.clone();
  mat.uniforms = { ...primary.uniforms };
  const atlas = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const stage = { value: 0 },
    field = { value: null },
    limits = { value: new T.Vector2() };
  Object.assign(mat.uniforms, {
    occlusionStage: stage,
    occlusionField: field,
    inkDepth: limits,
  });
  const marker = "rgba.rgb=pigment(brushWorld,rgba.rgb,brushWeights);";
  if (!mat.fragmentShader.includes(marker))
    throw Error("Missing pigment stage");
  // gl_FragCoord.w is the reciprocal clip W, constant across a splat.
  mat.fragmentShader = mat.fragmentShader
    .replace(
      "void main() {",
      "uniform int occlusionStage; uniform vec2 inkDepth; uniform sampler2D occlusionField;\nvoid main() {",
    )
    .replace(
      marker,
      `
   float show=1.;
   if(occlusionStage!=0){
     float z=clamp(1./(gl_FragCoord.w*inkDepth.y),0.,2.);
     float core=smoothstep(.072,.145,rgba.a);
     if(occlusionStage==1){
       fragColor=vec4(z,z*z,core,1.)*rgba.a;
       return;
     }
     vec4 cov=texelFetch(occlusionField,ivec2(gl_FragCoord.xy),0);
     float deviation=sqrt(max(.00001,cov.g-cov.r*cov.r));
     float dz=(z-cov.r)/(deviation+.002);
     float share=cov.b/max(.001,cov.a);
     float front=1.-smoothstep(.96,.99,cov.a)*smoothstep(.9,1.9,dz);
     float weight=mix(1.,core/mix(.25,1.,share),smoothstep(.42,.73,share));
     show=mix(1.,front*weight,inkDepth.x);
   }
   if(show>.001)rgba.rgb=mix(rgba.rgb,pigment(brushWorld,rgba.rgb,brushWeights),show);
 `,
    );
  let enabled = false;
  return {
    setup(on, radius, span) {
      enabled =
        on && span < 34 && renderer.extensions.has("EXT_color_buffer_float");
      limits.value.set(1 - T.MathUtils.smoothstep(span, 24, 34), radius);
    },
    render(scene, camera) {
      if (!enabled) {
        renderer.render(scene, camera);
        return;
      }
      atlas.setSize(layer.width, layer.height);
      spark.material = mat;
      const update = spark.autoUpdate,
        blend = mat.blending,
        src = mat.blendSrc,
        dst = mat.blendDst;
      try {
        renderer.setRenderTarget(atlas);
        mat.blending = T.CustomBlending;
        mat.blendSrc = T.OneFactor;
        mat.blendDst = T.OneMinusSrcAlphaFactor;
        stage.value = 1;
        renderer.render(scene, camera);
      } finally {
        mat.blending = blend;
        mat.blendSrc = src;
        mat.blendDst = dst;
        stage.value = 0;
        renderer.setRenderTarget(layer);
        spark.material = primary;
      }
      try {
        spark.material = mat;
        spark.autoUpdate = false;
        stage.value = 2;
        field.value = atlas.texture;
        renderer.render(scene, camera);
      } finally {
        spark.material = primary;
        spark.autoUpdate = update;
        stage.value = 0;
        field.value = null;
      }
    },
  };
}
