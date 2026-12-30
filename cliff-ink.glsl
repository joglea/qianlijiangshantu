// Signed pigment and fracture fields are evaluated in a periodic local
// world frame. Octaves use integer cycles in 16 units so no seam moves
// with the eye. LOD is derived from the projected footprint in two axes.
uniform highp sampler3D strataField;
uniform float detailBoost;
vec4 stratum(vec3 at,float frequency,float footprint){
 return textureLod(strataField,at*frequency,max(0.,log2(124.*frequency*footprint)))-.5;
}
// Local control comes from the measured pixel footprint, not camera speed.

vec3 incise(vec3 c,vec3 t,float pitch,float fade){
  vec3 axis=vec3(2.*t.x+t.z, t.y-t.x,2.*t.z-t.x);
  vec4 a=stratum(t,.5,pitch);
  vec4 b=stratum(axis,.375,pitch*1.7);
  vec4 d=stratum(t.zxy+vec3(b.g,a.r,b.r)*.027,2.,pitch);
  vec4 f=stratum(axis.yzx+vec3(b.a,d.g,a.r)*.021,3.125,pitch*1.65);
  float face=.63*a.r+.55*b.r+.33*d.r-.22*a.g;
  float load=smoothstep(-.19,.12,b.a+.55*d.b);
  float width=clamp(.032+pitch*2.1,.035,.105);
  float edge=smoothstep(-.16,-width,face)*(1.-smoothstep(-width,.016,face));
  float lift=smoothstep(-.045,.047,face)*(1.-smoothstep(.063,.16,face));
  float cut=load*(.115*lift-.166*edge);
  float ink=dot(d,vec4(.13,.11,.085,.05))+dot(f,vec4(.152,.106,.074,.075));
  float block=.15*face+.123*b.g+.106*a.b+.5*cut;
  return max(vec3(0.),c+fade*(block+ink+.006+vec3(.026,.007,-.014)*b.r));
}
vec3 cliffInk(vec3 c,vec4 w){
  // Samples stay in the tangent plane of each contributing ellipsoid.
  // Do not average 3D positions across overlapping walls.
  vec3 t=rockLocal;
  float pitch=max(1./brushDensity,max(length(dFdx(t)),length(dFdy(t))));
  float reach=smoothstep(.5,2.2,brushDensity);
  vec4 base=stratum(t,.0625,pitch);
  float ink=dot(base,vec4(.174,.135,.115,.094));
  if(brushDensity>3.){
    vec3 q=vec3(t.x+t.z,t.y-t.x,t.z-t.y+t.x);
    vec4 bed=stratum(q,.1875,pitch*1.46);
    float cut=bed.r+.47*base.b;
    float dark=smoothstep(-.23,-.099,cut)*(1.-smoothstep(-.093,-.005,cut));
    float lift=smoothstep(-.068,.04,cut)*(1.-smoothstep(.059,.167,cut));
    ink+=smoothstep(3.,12.,brushDensity)*(dot(bed,vec4(.195,.145,.126,.08))+
      (.115*lift-.135*dark)*smoothstep(-.28,.24,bed.b+.35*base.g));
    if(brushDensity>13.){
      vec4 tooth=stratum(t.zxy,.875,pitch);
      ink+=smoothstep(13.,34.,brushDensity)*dot(tooth,vec4(.245,.225,.19,.153));
      if(brushDensity>54.){
        vec4 mica=stratum(q.zxy,2.125,pitch*1.5);
        ink+=smoothstep(54.,110.,brushDensity)*dot(mica,vec4(.21,.148,.136,.12));
        if(brushDensity>127.){
          vec4 chip=stratum(t,6.375,pitch);
          ink+=smoothstep(127.,225.,brushDensity)*dot(chip,vec4(.18,.15,.12,.145));
        }
      }
    }
  }
  return max(vec3(0.),c+reach*(.45+.55*smoothstep(.046,.32,c.g))*
     (ink*(.56+1.06*smoothstep(2.,19.,brushDensity)+.25*detailBoost)+vec3(.039,.013,-.026)*base.g));
}
