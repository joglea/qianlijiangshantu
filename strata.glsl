// Per-peak profiles indexed by Spark's unpermuted mountain ID. All lookups
// happen at ellipsoid centres in world space, independent of the view ray.
uniform highp sampler2D sections16;
uniform highp sampler2DArray pigments16;
uniform bool infer16;
vec3 applyStrata(int layer, vec3 p, inout vec4 rgba, bool surface) {
  vec4 bounds=texelFetch(sections16,ivec2(0,layer),0);
  float u=clamp((p.x-bounds.x)*bounds.y,0.,1.);
  float cell=u*float(textureSize(sections16,0).x-2);
  int col=1+int(cell);
  vec4 a=texelFetch(sections16,ivec2(col,layer),0);
  vec4 b=texelFetch(sections16,ivec2(min(col+1,textureSize(sections16,0).x-1),layer),0);
  vec4 section=mix(a,b,fract(cell));
  vec2 decline=section.xy-p.yz;
  float run=decline.y/section.w;
  float level=dot(decline,vec2(.9143156,.405))/section.z;
  float gain=reverseGain*smoothstep(.0,.105,run)*(1.-smoothstep(.89,1.03,level))
    *smoothstep(1.,9.,section.z);
  if(gain<.001) return vec3(0.);
  // Bend each reflected shoulder around its own hidden spur. Run is
  // measured along Z, independently from the vertical drop and width.
  float t=clamp(level,0.,1.);
  float turn=t*(1.-t)*4.;
  float side=sin(6.7*u+2.43*run+.09*bounds.w);
  float undulation=sin(.094*p.y+.028*p.x+.058*p.z+1.33*side);
  float v=t+turn*(.084*(run-t)+.023*side+.011*undulation);
  float across=u+turn*u*(1.-u)*(.105*side+.037*undulation);
  vec2 wh=vec2(textureSize(pigments16,0).xy);
  vec2 q=(vec2(across,v)*(wh-1.)+.5)/wh;
  vec4 swatch=textureLod(pigments16,vec3(q,float(layer)),0.);
  float lift=2.*swatch.a-1.;
  float luma=dot(rgba.rgb,vec3(.26,.6,.14));
  float stone=smoothstep(.13,.25,luma);
  float clay=smoothstep(.09,.29,swatch.r-swatch.b);
  float mineral=1.-clay*(1.-smoothstep(.4,.88,t))*.88;
  vec3 colour=swatch.rgb*(1.015+.086*lift+.037*undulation);
  float soft=smoothstep(.065,.245,dot(colour,vec3(.26,.60,.14)));
  float amount=gain*(.696*mineral+.081)*(.07+.93*stone)*(.54+.46*soft);
  if(surface) rgba.rgb=mix(rgba.rgb,colour,amount);
  // Only a shallow relief is inferred, returning to zero at crest and foot.
  // The original flight envelope and registered front are retained.
  return vec3(0.,.28,-.49)*gain*turn*lift*clamp(bounds.z*.008,.25,1.);
}
