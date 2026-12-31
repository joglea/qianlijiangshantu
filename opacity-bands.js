import * as T from "three";

// Prefix opacity over the actual sorted draw, including motion. The last
// instances are in front. Never test a splat against its own depth band.
export function opacityBands(
  renderer,
  spark,
  layer,
  mat,
  spring,
  base,
  pigment,
  marker,
) {
  const cover = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  cover.userData = { opacity: true };
  const probe = mat.clone(),
    solid = mat.clone(),
    fall = spring.clone();
  const scale = { value: 0 };
  probe.uniforms =
    solid.uniforms =
    fall.uniforms =
      { ...mat.uniforms, bandScale: scale };
  const before = spark.onBeforeRender;
  spark.onBeforeRender = function (...args) {
    before.apply(this, args);
    scale.value = 1 / Math.max(1, this.geometry.instanceCount);
  };
  const index = "(float(gl_InstanceID)+.5)*bandScale";
  const place = "gl_Position = vec4(ndc.xy * clipCenter.w, clipCenter.zw);";
  if (
    !mat.vertexShader.includes(place) ||
    !mat.vertexShader.includes("ivec2 orderingCoord =")
  )
    throw Error("Unexpected Spark depth");
  probe.vertexShader =
    "uniform float bandScale; flat out float orderBand;\n" +
    mat.vertexShader.replace(
      "ivec2 orderingCoord =",
      "orderBand=" + index + "; if(orderBand<.55)return; ivec2 orderingCoord =",
    );
  // Add -log(1-alpha) in RGBA8. Round each contribution DOWN so
  // quantisation cannot exaggerate coverage. 253 / 25 optical depths
  // means transmission below 0.000041. The actual colour draw keeps
  // the original order, radii, animation and material on both sides.
  probe.fragmentShader = base
    .replace(pigment, "flat in float orderBand;")
    .replace(
      marker,
      `
   float optical=-log(max(1.-rgba.a,.00001));
   fragColor=(floor(optical*25.)/255.)*step(vec4(.55,.74,.87,.95),vec4(orderBand));
   return;`,
    );
  probe.blending = T.CustomBlending;
  probe.blendSrc = T.OneFactor;
  probe.blendDst = T.OneFactor;
  probe.depthWrite = probe.depthTest = false;
  // Use depth only as an instance-order gate. The real projected W
  // and all surface coordinates survive unchanged. A guard of 0.0001
  // keeps adjacent ranks on the visible side of every cutoff.
  solid.vertexShader =
    "uniform float bandScale;\n" +
    mat.vertexShader.replace(
      place,
      place + "gl_Position.z=(1.-2.*(" + index + "))*gl_Position.w;",
    );
  solid.depthWrite = false;
  solid.depthTest = true;
  fall.vertexShader = solid.vertexShader;
  fall.depthTest = true;
  fall.depthWrite = false;
  const seed = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      depthFunc: T.AlwaysDepth,
      uniforms: { optical: { value: cover.texture } },
      vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `uniform sampler2D optical;
    void main(){
      vec4 logDepth=texelFetch(optical,ivec2(gl_FragCoord.xy),0);
      float cut=logDepth.a>.99? .95:logDepth.b>.99? .87:logDepth.g>.99? .74:logDepth.r>.99? .55:0.;
      gl_FragDepth=min(1.,1.0001-cut);
    }`,
    }),
  );
  seed.frustumCulled = false;
  return (scene, camera, water = false) => {
    const update = spark.autoUpdate,
      primary = spark.material,
      clear = renderer.autoClear;
    try {
      cover.setSize(layer.width, layer.height);
      spark.material = probe;
      renderer.setRenderTarget(cover);
      renderer.render(scene, camera);
      spark.autoUpdate = false;
      renderer.setRenderTarget(layer);
      renderer.render(seed, camera);
      renderer.autoClear = false;
      spark.material = water ? fall : solid;
      renderer.render(scene, camera);
    } finally {
      spark.material = primary;
      spark.autoUpdate = update;
      renderer.autoClear = clear;
      renderer.setRenderTarget(layer);
    }
  };
}
