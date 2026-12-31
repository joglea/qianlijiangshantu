import * as T from "three";

// Normalized rank cutoffs for the four optical channels. Densely
// layered falls concentrate coverage in a smaller part of the draw.
// Only the work split changes. The optical depth test stays identical.
const defaultCuts = [0.55, 0.74, 0.87, 0.95];
// High ridge overlaps at the back of M-0801 put most of the opaque
// samples in the nearest quarter. Vary only the probe, never the alpha.
const ridgeCuts = [0.76, 0.855, 0.924, 0.958];
const waterfallCuts = {
  "V-0302": [0.68, 0.82, 0.883, 0.945],
  "V-0304": [0.68, 0.82, 0.883, 0.945],
  "V-0401": [0.76, 0.855, 0.924, 0.958],
  "V-0403": [0.33, 0.52, 0.71, 0.88],
  "V-0801": [0.61, 0.78, 0.865, 0.91],
  "V-0802": [0.74, 0.82, 0.86, 0.908],
};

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
  const thresholds = { value: new T.Vector4() };
  const scale = { value: 0 },
    start = { value: 0 };
  probe.uniforms =
    solid.uniforms =
    fall.uniforms =
      { ...mat.uniforms, bandScale: scale, bandStart: start, thresholds };
  let section = 0;
  const before = spark.onBeforeRender;
  spark.onBeforeRender = function (...args) {
    before.apply(this, args);
    const total = this.geometry.instanceCount;
    scale.value = 1 / Math.max(1, total);
    if (this.material === probe) {
      // Drop the unmeasured prefix before instancing. Keep a guard
      // record for float32 rounding at the first optical threshold.
      start.value = Math.max(0, Math.floor(total * thresholds.value.x) - 1);
      this.geometry.instanceCount = total - start.value;
    } else if (this.material === solid) {
      const far = Math.floor(total * 0.56);
      const middle = Math.floor(total * 0.86);
      start.value = section === 3 ? middle : section === 2 ? far : 0;
      this.geometry.instanceCount =
        (section === 1 ? far : section === 2 ? middle : total) - start.value;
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
    "uniform vec4 thresholds; uniform highp int bandStart; uniform float bandScale; flat out float orderBand;\n" +
    mat.vertexShader
      .replace(
        "ivec2 orderingCoord =",
        "orderBand=" +
          index +
          "; if(orderBand<thresholds.x)return; ivec2 orderingCoord =",
      )
      .replaceAll("gl_InstanceID", "(gl_InstanceID+bandStart)");
  // Add -log(1-alpha) in RGBA8. Round each contribution DOWN so
  // quantisation cannot exaggerate coverage. 253 / 32 optical depths
  // means transmission below 0.00037. The actual colour draw keeps
  // the original order, radii, animation and material on both sides.
  probe.fragmentShader = base
    .replace(pigment, "uniform vec4 thresholds; flat in float orderBand;")
    .replace(
      marker,
      `
   float optical=-log(max(1.-rgba.a,.00001));
   fragColor=(floor(optical*32.)/255.)*step(thresholds,vec4(orderBand));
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
  // Keep global order and the same depth on both sides of the split.
  solid.vertexShader =
    "uniform highp int bandStart;\n" +
    solid.vertexShader.replaceAll("gl_InstanceID", "(gl_InstanceID+bandStart)");
  const seed = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      depthFunc: T.AlwaysDepth,
      uniforms: { thresholds, optical: { value: cover.texture } },
      vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `uniform vec4 thresholds;uniform sampler2D optical;
    void main(){
      vec4 logDepth=texelFetch(optical,ivec2(gl_FragCoord.xy),0);
      float cut=logDepth.a>.99?thresholds.w:logDepth.b>.99?thresholds.z:logDepth.g>.99?thresholds.y:logDepth.r>.99?thresholds.x:0.;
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
    // Reset on every draw. Film scrubbing, free flight and static plates
    // must never inherit the rank profile from a previous waterfall.
    let cuts;
    if (mode === "water" && mat.uniforms.movementGain.value > 0)
      cuts = waterfallCuts[camera.userData.waterfallId];
    if (mode === "orbit" && camera.userData.layeredRidge) cuts = ridgeCuts;
    thresholds.value.fromArray(cuts ?? defaultCuts);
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
      if (mode === "orbit" && camera.userData.layeredRidge) {
        // The near ranks cover more pixels than the far ranks. Leave two
        // submission boundaries so an animated view can share the driver.
        for (section = 1; section <= 2; section++) {
          renderer.render(scene, camera);
          renderer.getContext().flush();
        }
      }
      renderer.render(scene, camera);
    } finally {
      section = 0;
      spark.material = primary;
      spark.autoUpdate = update;
      renderer.autoClear = clear;
      renderer.setRenderTarget(layer);
    }
  };
  draw.ready = ready;
  return draw;
}
