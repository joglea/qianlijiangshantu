import * as T from "three";
// Refine each group of four contiguous depth ranks by the true centre
// stored in Spark's world-space RGBA32UI array. The global bin order is
// monotone. Groups can straddle bins, so compare all four lanes. No readback.
export function gpuRanks(renderer) {
  const target = new T.WebGLRenderTarget(4096, 1, {
    format: T.RGBAIntegerFormat,
    type: T.UnsignedIntType,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  target.texture.internalFormat = "RGBA32UI";
  const uniforms = {
    ranks: { value: null },
    points: { value: null },
    eye: { value: new T.Vector3() },
    axis: { value: new T.Vector3() },
    total: { value: 0 },
  };
  const mat = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    uniforms,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    vertexShader:
      "in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
 precision highp float;
 precision highp int;
 uniform highp usampler2D ranks;
 uniform highp usampler2DArray points;
 uniform vec3 axis,eye;
 uniform uint total;
 layout(location=0) out uvec4 result;
 float depthOf(uint id,uint index){
   if(index>=total)return -1.e30;
   ivec3 at=ivec3(id&2047u,(id>>11u)&2047u,id>>22u);
   return dot(uintBitsToFloat(texelFetch(points,at,0).xyz)-eye,axis);
 }
 void exchange(inout uint a,inout uint b,inout float p,inout float q){
   if(p<q||(p==q&&a>b)){
     uint u=a;a=b;b=u;
     float v=p;p=q;q=v;
   }
 }
 void main(){
   ivec2 k=ivec2(gl_FragCoord.xy);
   uint i=uint(k.y*4096+k.x)*4u;
   uvec4 x=texelFetch(ranks,k,0);
   vec4 z=vec4(depthOf(x.x,i),depthOf(x.y,i+1u),depthOf(x.z,i+2u),depthOf(x.w,i+3u));
   exchange(x.x,x.y,z.x,z.y); exchange(x.z,x.w,z.z,z.w);
   exchange(x.x,x.z,z.x,z.z); exchange(x.y,x.w,z.y,z.w);
   exchange(x.y,x.z,z.y,z.z);
   result=x;
 }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  let last = -1;
  return (camera, spark, stats) => {
    if (last !== stats.updates) {
      const previous = renderer.getRenderTarget(),
        auto = renderer.autoClear;
      const rows = Math.ceil(stats.count / 16384);
      if (target.height < rows) target.setSize(4096, Math.ceil(rows / 32) * 32);
      target.viewport.set(0, 0, 4096, rows);
      camera.getWorldPosition(uniforms.eye.value);
      camera.getWorldDirection(uniforms.axis.value);
      uniforms.points.value = spark.display.getTextures()[0];
      uniforms.ranks.value = spark.orderingTexture;
      uniforms.total.value = stats.count;
      try {
        renderer.autoClear = false;
        renderer.setRenderTarget(target);
        renderer.render(quad, camera);
        stats.gpu = (stats.gpu || 0) + 1;
        last = stats.updates;
      } finally {
        renderer.autoClear = auto;
        renderer.setRenderTarget(previous);
      }
    }
    return target.texture;
  };
}
