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
  const scale = { value: 0 },
    start = { value: 0 };
  probe.uniforms =
    solid.uniforms =
    fall.uniforms =
      { ...mat.uniforms, bandScale: scale, bandStart: start };
  const before = spark.onBeforeRender;
  spark.onBeforeRender = function (...args) {
    before.apply(this, args);
    const total = this.geometry.instanceCount;
    scale.value = 1 / Math.max(1, total);
    if (this.material === probe) {
      // Drop the unmeasured prefix before instancing. Keep a guard
      // record for float32 rounding at the first optical threshold.
      start.value = Math.max(0, Math.floor(total * 0.55) - 1);
      this.geometry.instanceCount = total - start.value;
    }
  };
  const index = "(float(gl_InstanceID)+.5)*bandScale";
  const place = "gl_Position = vec4(ndc.xy * clipCenter.w, clipCenter.zw);";
  if (
    !mat.vertexShader.includes(place) ||
    !mat.vertexShader.includes("ivec2 orderingCoord =")
  )
    throw Error("Unexpected Spark depth");
  probe.vertexShader =
    "uniform highp int bandStart; uniform float bandScale; flat out float orderBand;\n" +
    mat.vertexShader
      .replace(
        "ivec2 orderingCoord =",
        "orderBand=" +
          index +
          "; if(orderBand<.55)return; ivec2 orderingCoord =",
      )
      .replaceAll("gl_InstanceID", "(gl_InstanceID+bandStart)");
  // Add -log(1-alpha) in RGBA8. Round each contribution DOWN so
  // quantisation cannot exaggerate coverage. 253 / 32 optical depths
  // means transmission below 0.00037. The actual colour draw keeps
  // the original order, radii, animation and material on both sides.
  probe.fragmentShader = base
    .replace(pigment, "flat in float orderBand;")
    .replace(
      marker,
      `
   float optical=-log(max(1.-rgba.a,.00001));
   fragColor=(floor(optical*32.)/255.)*step(vec4(.55,.74,.87,.95),vec4(orderBand));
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
  // Keep the full free-flight pigment program and the original ranks.
  // Only depth testing is shared with the fixed-camera views.
  const flight = solid.clone();
  flight.uniforms = solid.uniforms;
  flight.fragmentShader = base;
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
  // Compile on the same offscreen format while the atlas is loading.
  // Leaving the first link to the first sprint draw can block one frame.
  const programs = new T.Scene();
  programs.add(new T.Mesh(spark.geometry, [probe, flight]), seed.clone());
  const target = renderer.getRenderTarget();
  let ready;
  try {
    renderer.setRenderTarget(layer);
    ready = renderer.compileAsync(programs, new T.PerspectiveCamera());
  } finally {
    renderer.setRenderTarget(target);
  }
  const draw = (scene, camera, mode = "orbit") => {
    const update = spark.autoUpdate,
      primary = spark.material,
      clear = renderer.autoClear;
    try {
      // Do not link a new program when emerging over an open valley.
      // The layer clears to depth 1, so every valid rank passes here.
      if (mode === "flight" && !camera.userData.route) {
        spark.material = flight;
        renderer.render(scene, camera);
        return;
      }
      cover.setSize(layer.width, layer.height);
      spark.material = probe;
      renderer.setRenderTarget(cover);
      renderer.render(scene, camera);
      spark.autoUpdate = false;
      renderer.setRenderTarget(layer);
      renderer.render(seed, camera);
      renderer.autoClear = false;
      spark.material =
        mode === "flight" ? flight : mode === "water" ? fall : solid;
      renderer.render(scene, camera);
    } finally {
      spark.material = primary;
      spark.autoUpdate = update;
      renderer.autoClear = clear;
      renderer.setRenderTarget(layer);
    }
  };
  draw.ready = ready;
  return draw;
}
