// Signed pigment and fracture fields are evaluated in a periodic local
// world frame. Octaves use integer cycles in 16 units so no seam moves
// with the eye. LOD is derived from the projected footprint in two axes.
uniform highp sampler3D strataField;
uniform float detailBoost;
vec4 stratum(vec3 at,float frequency,float footprint){
 return textureLod(strataField,at*frequency,max(0.,log2(124.*frequency*footprint)))-.5;
}
// Local control comes from the measured pixel footprint, not camera speed.

// A period divides the 16-unit floating origin. The large, slowly
// varying ridges use world coordinates. Finer strokes use rockLocal.
uniform highp sampler3D facetField;
uniform float inkLoad;
vec4 facetAt(vec3 p,float scale,float pitch){
  float lod=max(0.,log2(max(.001,99.*scale*pitch)));
  return textureLod(facetField,p*scale,lod)-.5;
}
vec3 flanks(vec3 p,vec3 c,float density){
  // Low-contrast wash still needs a shoulder, a light lip and a dark side.
  float px=1./max(.2,density);
  vec4 a=facetAt(p,.019,px);
  vec4 b=facetAt(vec3(p.x+p.z,p.y,p.z-p.x),.037,1.37*px);
  float load=dot(a,vec4(.094,.097,.084,.04))+
             dot(b,vec4(.083,.07,.081,.045));
  if(density>1.8){
    vec4 tip=facetAt(p.zxy,.125,px);
    load+=smoothstep(1.8,5.,density)*dot(tip,vec4(.066,.061,.066,.054));
  }
  float gain=smoothstep(.45,1.23,density)*(1.-smoothstep(6.,20.,density));
  return c+gain*(.56+.44*smoothstep(.09,.32,c.g))*(1.-.38*smoothstep(.045,.22,c.r-c.b))*(load+vec3(.015,.006,-.018)*a.r);
}
vec3 rockCuts(vec3 c,vec3 original,vec3 p,float pitch,float gain){
  vec3 q=vec3(p.x-p.z,p.y,p.x+p.z);
  vec4 slab=facetAt(p,.25,pitch);
  vec4 breakage=facetAt(q,.625,1.26*pitch);
  vec4 stroke=facetAt(p+vec3(slab.r,breakage.r,slab.b)*.019,1.5625,pitch);
  vec4 dry=facetAt(q.zxy,3.5,pitch*1.3);
  float shadow=1.-smoothstep(.16,.4,original.g);
  float open=smoothstep(-.26,.15,slab.b+.4*breakage.a);
  float mass=dot(slab,vec4(.121,.116,.048,.036));
  float chisel=dot(breakage,vec4(.124,.152,.095,.057));
  float ink=dot(stroke,vec4(.131,.155,.118,.103))+
            dot(dry,vec4(.131,.156,.137,.127));
  // Split the exposed slab with short facets. Vary pressure across
  // the face and stop at the next ledge, avoiding closed outline rings.
  float split=breakage.r+.58*stroke.r-.22*slab.g;
  float ledge=smoothstep(-.24,-.09,split)*(1.-smoothstep(-.095,-.012,split));
  float edge=smoothstep(-.08,.029,split)*(1.-smoothstep(.04,.178,split));
  float press=smoothstep(-.25,.1,stroke.b+.53*slab.a);
  float plane=(.207*edge-.256*ledge)*press;
  float light=-.040*shadow-.013;
  float tone=(.93+.61*open)*(mass+1.67*chisel)+1.78*ink+plane;
  // Keep the darker blue-green mineral underneath the cut. A saturated
  // highlight should not turn the shaded side of the stone white.
  vec3 tint=mix(vec3(1.),vec3(.81,.97,1.),shadow);
  return max(vec3(0.),c+gain*(tone*(1.23+.58*shadow)*tint+light+vec3(.028,.01,-.008)*slab.g));
}
// Preserve the stem and the silhouette. At the closest magnifications
// individual green dabs have a pale blade and an interrupted ink side.
vec3 sprigs(vec3 c,float gain){
  vec3 t=rockLocal;
  float pitch=clamp(length(fwidth(t))*.55,.0007,.08);
  vec4 a=facetAt(t,1.3125,pitch),b=facetAt(t.zxy,3.75,pitch);
  float vein=dot(a,vec4(.128,.127,.108,.089))+dot(b,vec4(.13,.122,.099,.096));
  float leaf=smoothstep(.018,.13,c.g);
  float pin=smoothstep(.09,.42,a.b+.43*b.r)*smoothstep(-.25,.18,b.a+.51*a.g);
  return max(vec3(0.),c+gain*leaf*(.003+2.76*vein+.185*(pin-.116))*vec3(.9,1.,.74));
}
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
  float px=1./brushDensity;
  // A grazing splat stretches along one axis. Keep the orthogonal
  // direction resolved, but limit anisotropy near silhouettes.
  float dx=max(px,length(dFdx(t))),dy=max(px,length(dFdy(t)));
  float pitch=min(px*1.57,sqrt(dx*dy));
  // Let the registered colour carry the wide view. Resolve rock grain
  // only as its spatial frequencies fit the projected footprint.
  float relief=.74*max(0.,-w.z)*(1.-smoothstep(4.,16.,brushDensity));
  float reach=mix(smoothstep(.75,3.75,brushDensity),smoothstep(.52,1.72,brushDensity),relief);
  // Only one broad lookup for overlapping layers in a wide view.
  vec4 base=facetAt(brushWorld,.039,pitch*mix(1.,.79,relief));
  float ink=dot(base,vec4(.142,.133,.141,.104));
  if(relief>.001) {
    // Coherent strokes on broad shoulders. The fine, high-frequency
    // cuts take over smoothly as the physical footprint gets smaller.
    vec3 plane=vec3(brushWorld.x+.42*brushWorld.z,brushWorld.y*.78,
      brushWorld.z-.38*brushWorld.x);
    vec4 bed=facetAt(plane,.016,pitch);
    ink+=relief*dot(bed,vec4(.119,.09,.123,.076));
  }
  if(brushDensity>3.){
    vec3 q=vec3(t.x+t.z,t.y-t.x,t.z-t.y+t.x);
    vec4 bed=facetAt(q,.125,pitch*1.31);
    float cut=bed.r+.47*base.b;
    float dark=smoothstep(-.23,-.099,cut)*(1.-smoothstep(-.093,-.005,cut));
    float lift=smoothstep(-.068,.04,cut)*(1.-smoothstep(.059,.167,cut));
    ink+=smoothstep(3.,12.,brushDensity)*(dot(bed,vec4(.156,.138,.126,.08))+
      (.115*lift-.135*dark)*smoothstep(-.28,.24,bed.b+.35*base.g));
    if(brushDensity>13.){
      vec4 tooth=stratum(t.zxy,.875,pitch);
      ink+=smoothstep(13.,34.,brushDensity)*dot(tooth,vec4(.245,.225,.19,.153));
      if(brushDensity>54.){
        vec4 mica=facetAt(q.zxy,2.125,pitch*1.34);
        ink+=smoothstep(54.,110.,brushDensity)*dot(mica,vec4(.21,.148,.136,.12));
        if(brushDensity>127.){
          vec4 chip=facetAt(t,6.375,pitch);
          ink+=smoothstep(127.,225.,brushDensity)*dot(chip,vec4(.18,.15,.12,.145));
        }
      }
    }
  }
  return max(vec3(0.),c+reach*(.45+.55*smoothstep(.046,.32,c.g))*
     (ink*(.72+.85*smoothstep(3.,19.,brushDensity)+.25*detailBoost)+vec3(.039,.013,-.026)*base.g));
}
