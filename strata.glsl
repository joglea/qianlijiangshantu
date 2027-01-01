// Per-peak profiles indexed by Spark's unpermuted mountain ID. All lookups
// happen at ellipsoid centres in world space, independent of the view ray.
uniform highp sampler2D sections16;
uniform highp sampler2DArray pigments16;
uniform bool infer16;
uniform bool infer17;
uniform highp sampler2D slopeBands;

vec3 temperFoot(int layer,vec3 base,vec3 colour,float t,float lift,float turn,
                float undulation,float run,float gain,float stone,float clay){
  vec4 top=texelFetch(slopeBands,ivec2(0,layer),0);
  if(top.w==0.)return base;
  vec4 middle=texelFetch(slopeBands,ivec2(1,layer),0);
  vec4 foot=texelFetch(slopeBands,ivec2(2,layer),0);
  // Vary the boundary with local run, shoulder pressure and small folds.
  // There is no single horizontal waterline or illumination dependency.
  float bed=t+turn*(.076*(run-t)-.05*lift+.034*undulation);
  float low=smoothstep(.45,.87,bed);
  vec3 adj=mix(mix(top.xyz,middle.xyz,smoothstep(.13,.52,bed)),foot.xyz,low);
  float warmth=top.w*clay*(1.-smoothstep(.46,.88,bed));
  float body=gain*stone;
  base=mix(base,colour,body*warmth*.53);
  // Retain both tails of the palette. Changing only the mean would
  // replace the darkest azurite ribs and dry ochre edges with grey.
  float density=dot(base,vec3(.26,.6,.14));
  float difference=base.b-base.r;
  adj.y+=middle.w*clamp(difference*255.,-58.,56.);
  adj.x+=foot.w*clamp((density-.41)*255.,-45.,45.);
  adj.z+=middle.w*.52*clamp((base.g-.5*(base.r+base.b)-.095)*255.,-20.,20.);
  float halfDiff=.5*adj.y;
  float neutral=adj.x+.06*adj.y-.6*adj.z;
  vec3 delta=vec3(neutral-halfDiff,neutral+adj.z,neutral+halfDiff)/255.;
  return clamp(base+body*delta,0.,1.);
}

// A registered front supplies each local palette. Follow its pigment
// ridges with a second, broken mineral band on the unobserved shoulder.
// The weights use only source colour, section coordinates and world relief.
vec3 stainRidge(int layer,vec3 base,vec4 swatch,float u,float t,float run,
                float lift,float side,float wobble,float gain,float body){
  vec4 crest=texelFetch(slopeBands,ivec2(3,layer),0);
  vec3 azurite=crest.rgb;
  float narrow=crest.a;
  vec3 leaves=texelFetch(slopeBands,ivec2(4,layer),0).rgb;
  vec3 mineral=texelFetch(slopeBands,ivec2(5,layer),0).rgb;
  vec3 earth=texelFetch(slopeBands,ivec2(6,layer),0).rgb;
  vec3 ink=texelFetch(slopeBands,ivec2(7,layer),0).rgb;
  float hue=swatch.b-swatch.r;
  float l=dot(base,vec3(.26,.60,.14));
  float spur=sin(21.*u+3.75*t+2.1*side+1.6*lift+.34*wobble);
  float flute=sin(37.*u-4.2*run+1.7*spur+.46*wobble);
  float pocket=.42*spur+.23*flute+.33*lift+.16*side;
  float high=smoothstep(-.07,.23,hue+.20*pocket+.10*(.53-t));
  float bank=smoothstep(.49,.93,t-.13*pocket+.08*side-.16*max(0.,-hue));
  float light=smoothstep(-.28,.58,lift-.26*flute+.24*pocket);
  vec3 pigment=mix(leaves*vec3(.81,1.02,1.02),mineral*vec3(.86,1.08,1.18),light);
  pigment=mix(pigment,azurite*vec3(.69,.97,1.13),high);
  pigment=mix(pigment,earth*vec3(1.09,1.02,.98),bank);
  pigment=mix(pigment,ink,.56*(1.-smoothstep(-.76,-.1,pocket))*(1.-.41*bank));
  vec3 accent=base+(base-vec3(l))*(vec3(.27,.21,.29)+.47*narrow);
  float shade=clamp(1.+1.51*(l-.39)+.15*pocket+.078*wobble,.53,1.32);
  vec3 bodyColour=mix(accent,pigment*shade,(.39+.19*abs(spur))*(1.-.6*narrow));
  // Broken azurite margins run along the folded pigment field. The
  // paired dry edge and undercut remain attached to the same splats.
  float edge=lift+.26*flute+.17*spur+.20*wobble;
  float broken=smoothstep(-.45,.52,flute-.41*side+.31*spur);
  float dark=1.-smoothstep(.045,.19,abs(edge+.11));
  float chalk=1.-smoothstep(.02,.21,abs(edge-.14));
  // Carry some of this very peak's front ochre across its lower
  // reverse flank. Keep the local tonal relief and the existing ink.
  float dryFoot=smoothstep(.55,.91,t-.085*pocket+.048*side);
  float dryValue=dot(bodyColour,vec3(.26,.60,.14));
  vec3 clay=earth*clamp(.97+1.84*(dryValue-.38),.57,1.28);
  bodyColour=mix(bodyColour,clay,.52*dryFoot*(1.-.6*high));
  bodyColour*=1.+(.13*chalk-.24*dark)*broken+.044*flute;
  return mix(base,clamp(bodyColour,0.,1.),gain*body);
}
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
  if(surface && infer17)
    rgba.rgb=temperFoot(layer,rgba.rgb,colour,t,lift,turn,undulation,run,gain,stone,clay);
  if(surface && infer17)
    rgba.rgb=stainRidge(layer,rgba.rgb,swatch,u,t,run,lift,side,undulation,gain,stone);
  // Only a shallow relief is inferred, returning to zero at crest and foot.
  // The original flight envelope and registered front are retained.
  return vec3(0.,.28,-.49)*gain*turn*lift*clamp(bounds.z*.008,.25,1.);
}
