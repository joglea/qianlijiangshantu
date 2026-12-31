// Estimated conditional mean of a point inside the projected Gaussian. It
// interpolates across the footprint and stays in world units as the camera moves.
in vec3 brushWorld,rockLocal;
flat in vec4 brushWeights;
uniform sampler2D paperNoise;
uniform highp sampler3D mineralGrain;
uniform float voyage;
uniform float detailPixels;
flat in float brushDensity;
uniform float registeredInk;
uniform float reverseGain;
uniform bool infer17;
float moss(vec2 uv) {return textureLod(paperNoise,fract(uv/256.),0.).r-.5;}
// Sample a continuous 3D volume instead of dragging a projected brush
// line across an edge-on surface. Pitch is the pixel size in scene units.
float crystal(vec3 p, float pitch) {
  float lod=log2(max(1.,pitch*1.42));
  return textureLod(mineralGrain,p/64.,lod).r-.5;
}
// Vary the load along a cluster of bristles. A stroke occupies the
// painted interior of a 3D patch, without a narrow boundary highlight.
// Adjacent strands share a direction and fade individually in the wash.
float brushTip(vec3 p, float pitch, float tilt, float paper){
  vec3 q=vec3(p.x+tilt*p.y,p.y,p.z-.31*tilt*p.y);
  float load=crystal(q,pitch);
  float dry=crystal(q*vec3(2.61,1.12,2.41)+.27*paper,2.6*pitch);
  float side=crystal(q*vec3(.57,.84,.67)+.17*load,pitch);
  float taper=smoothstep(-.26,.17,side+.48*paper);
  float body=smoothstep(.14,.33,load+.44*dry+.18*side);
  float tooth=smoothstep(.105,.36,dry+.28*load-.14*paper);
  return (body+.36*tooth)*(.19+.81*taper);
}
// Linear interpolation on the six tetrahedra of a lattice cube.
// The four shared corner values make the planes continuous at seams.
// Unlike smoothed noise, changes of slope stay angular across splats.
// Sample a lattice corner directly. Interpolation between the four
// shared corners is performed explicitly by bedrock.
float corner(vec3 p){
  return texelFetch(mineralGrain,ivec3(floor(p)) & ivec3(63),0).r-.5;
}
float bedrock(vec3 q){
  vec3 base=floor(q)+.5, f=fract(q);
  vec3 first=step(f.yzx,f.xyz);
  vec3 high=first*(1.-first.zxy);
  vec3 low=(1.-first)*first.zxy;
  // Consistent ordering on a tie, including the body diagonal.
  if(f.x==f.y && f.y==f.z){high=vec3(1.,0.,0.);low=vec3(0.,0.,1.);}
  float a=max(f.x,max(f.y,f.z)), d=min(f.x,min(f.y,f.z));
  float b=f.x+f.y+f.z-a-d;
  return dot(vec4(1.-a,a-b,b-d,d),
      vec4(corner(base),corner(base+high),
           corner(base+1.-low),corner(base+1.)));
}
// A broken seam between two tilted strata. A pale deposit on the upper
// edge and pooled ink below share the fracture, with separate dry ends.
float chisel(vec3 q, float grit, float cover, float pitch){
  float face=bedrock(q);
  // Integer shears preserve the repeat length when the camera rebases.
  float shelf=crystal(vec3(q.y+q.z,q.z-q.x,q.x+q.y)+12.37,pitch*1.42);
  float gap=face-.62*shelf+.071*grit;
  float width=.043+min(.09,.32*pitch);
  float openFace=smoothstep(-width,width,gap);
  float dry=smoothstep(-.19,.16,cover+.78*shelf+.17*grit);
  float ledge=smoothstep(-.06,.12,gap)*(1.-smoothstep(.12,.31,gap));
  float lip=smoothstep(-.21,-.05,gap)*(1.-openFace);
  return (.14*face+.062*shelf)+dry*(.112*ledge-.168*lip+.049*(openFace-.5));
}
#if !defined(ORBIT_STONE) && !defined(CASCADE_VIEW)
vec3 brokenWash(vec3 p,vec3 c,float small,float pitch){
  // Independent, orthogonal bases for the cut and the deposited pigment.
  // Only the broad wash follows gravity. The finer grains are equiaxed.
  vec3 r=mat3(2.,2.,-1., -2.,1.,-2., -1.,2.,2.)*p/3.;
  vec3 s=mat3(1.,-2.,2., 2.,2.,1., -2.,1.,2.)*p/3.;
  float field=crystal(.62*r,pitch*.62);
  float tint=crystal(.98*s+vec3(.3,-.4,.5)*field,pitch);
  float wash=crystal(vec3(.95,.62,1.24)*p+vec3(.51*field,tint,-field),pitch*1.35);
  float bend=field+.63*wash;
  float bed=crystal(2.19*s+vec3(.71*tint,.51*bend,.47*field),pitch*2.37);
  float cut=crystal(3.83*r+vec3(.37*bed,-.4*tint,.52*bend),pitch*4.1);
  float crack=.78*bed+.58*cut+.32*wash-.096;
  float dark=smoothstep(.024,.29,crack);
  float light=smoothstep(.16,.41,cut-.61*wash);
  float dry=smoothstep(.0,.31,tint+.54*cut)*(1.-smoothstep(.05,.19,pitch));
  // Short interrupted touches along the slope. Break the outline at
  // changes in the rock wash, so it cannot form closed contour rings.
  vec3 slope=vec3(p.x+.19*p.y,.51*p.y,p.z-.21*p.y);
  float fibre=crystal(4.86*slope+vec3(.68*bend,.55*bed,.42*tint),pitch*5.4);
  float split=crystal(9.24*slope+vec3(.52*fibre,.47*cut,.57*bend),pitch*10.);
  float stroke=smoothstep(.17,.38,fibre+.58*split)*smoothstep(-.16,.23,bed+.65*wash);
  float ink=.058*field+.054*tint+.067*wash+.061*bed+.061*cut
        +dry*(.045*light-.091*dark)*smoothstep(-.19,.18,fibre+.48*wash)
        +.084*fibre+.066*split-.119*stroke;
  float fleck=crystal(8.73*s+vec3(.45*cut,.51*wash,.45*bed),pitch*9.);
  float tooth=crystal(17.71*r+.46*fleck,pitch*18.);
  float chip=crystal(26.4*s+.63*cut,pitch*27.);
  float dots=smoothstep(.21,.39,fleck+.52*tooth)*smoothstep(-.14,.27,wash+.38*chip);
  ink+=.081*fleck+.088*tooth+.076*chip-.083*dots;
  if(pitch<.06) {
    float grain=crystal(49.3*r+.38*tooth,pitch*50.);
    float dust=crystal(93.57*s+.42*chip,pitch*94.);
    ink+=(1.-smoothstep(.018,.06,pitch))*(.111*grain+.102*dust);
  }
  vec3 colour=vec3(-.029,.008,.027)*(tint+.44*cut)+vec3(.043,.016,-.017)*wash;
  if(infer17 && pitch<.108){
    // Group short descending dry strokes and cross-grain dabs. The
    // light mineral flecks have their own mask, offset from the ink.
    float nearCut=1.-smoothstep(.031,.108,pitch);
    float fade=1.-smoothstep(.041,.094,pitch);
    float flake=crystal(5.6*r+vec3(.32*bed,.41*wash,.32*bend),6.*pitch);
    float grain=crystal(11.37*s+vec3(.55*tint,.39*cut,.47*bed),12.*pitch);
    float paper=.47*tooth+.34*chip+.58*grain;
    float pale=smoothstep(.14,.41,flake+.35*fleck)*smoothstep(-.09,.32,.83*wash+.6*paper);
    float line=.091*flake+.083*grain+.047*pale;
    if(fade>.001) {
      vec3 flow=vec3(.84*p.x+.54*p.z,p.y,.84*p.z-.54*p.x);
      // Locally bend a bundle without multiplying a varying angle by
      // the world coordinate. Adjacent rocks can carry different slants.
      flow.x+=1.36*crystal(.33*p,.35*pitch);
      flow.z+=.93*crystal(.39*s,.41*pitch);
      vec3 under=flow*vec3(10.28,1.72,8.13)+vec3(.66*field,.49*tint,.54*wash);
      float stroke=brushTip(under,pitch*10.28,1.59,paper);
      float press=smoothstep(-.31,.17,-.51*flake+.7*bed+.63*wash+.48*grain);
      line+=fade*(.008-.086*stroke*(.36+.64*press));
      float dryEdge=1.-smoothstep(.019,.056,pitch);
      if(dryEdge>.001){
        vec3 grit=flow*vec3(23.5,5.1,17.3)+vec3(.57*bed,.43*tint,.51*cut);
        float nick=brushTip(grit,23.5*pitch,.52,cut+.64*paper);
        float dotInk=smoothstep(.14,.39,chip+.43*grain)*smoothstep(-.04,.24,tooth-.45*cut);
        line+=dryEdge*(.007-.077*nick*(.28+.72*press)-.057*dotInk);
      }
    }
    ink+=nearCut*(line+.031*cut+.052*split+.034*tooth+.025*chip);
    colour+=nearCut*vec3(.72,.29,-.31)*(.035*pale+.019*flake);
  }
  // Close rock planes carry nested strokes at fixed world scales.
  // Gate the fine layers by the local projected footprint so a steep
  // surface cannot turn them into long screen-space filaments.
  float nearSlab=1.-smoothstep(.009,.049,pitch);
  if(nearSlab>.001){
    vec3 seam=vec3(.74*p.x+.67*p.z,p.y-.17*p.x,.74*p.z-.67*p.x+.29*p.y);
    vec3 cutPlane=seam*vec3(22.,6.,17.)+vec3(.75*bed+.56*chip,.51*wash,.64*bend);
    float slab=crystal(cutPlane,24.*pitch);
    float ledge=crystal(35.3*r+.78*slab,36.*pitch);
    float flake=crystal(64.*s+vec3(.64*slab,.51*cut,.83*ledge),67.*pitch);
    float crackle=slab+.33*ledge+.18*flake;
    float ridge=smoothstep(.063,.34,crackle)*smoothstep(-.12,.2,fibre+.65*wash+.37*ledge);
    float mica=smoothstep(.15,.37,ledge-.49*slab+.37*flake)*smoothstep(-.18,.13,chip+.36*cut);
    float pigment=.144*slab+.122*ledge+.106*flake+.095*mica-.143*ridge;
    float fine=1.-smoothstep(.0028,.015,pitch);
    if(fine>.001){
      float edge=crystal(seam*vec3(87.,32.,75.)+vec3(.71*ledge,.82*slab,.61*chip),90.*pitch);
      float quartz=crystal(143.*r+.75*edge,151.*pitch);
      float grain=crystal(231.*s+.54*quartz,237.*pitch);
      float dent=smoothstep(.16,.41,edge+.53*quartz+.23*grain)*smoothstep(-.13,.14,slab+.48*chip);
      // Integer periods divide the 16-unit local frame exactly. Split
      // lifted, sloping facets with a bundle of tapered dry brush tips.
      vec3 local=vec3(4.*rockLocal.x+3.*rockLocal.z,5.*rockLocal.y-rockLocal.x,
                       4.*rockLocal.z-3.*rockLocal.x);
      vec3 fold=local*vec3(16.,4.,12.)+vec3(.57*slab,.59*ledge,.6*edge);
      float plane=crystal(fold,pitch*85.);
      float strata=crystal(fold*2.+.63*plane,pitch*168.);
      float press=smoothstep(-.15,.19,edge+.47*slab+.21*ledge);
      float taper=smoothstep(.095,.3,plane+.37*strata+.21*quartz)*press;
      float tip=crystal(local*vec3(64.,16.,56.)+.74*plane,pitch*324.);
      float glint=smoothstep(.14,.35,strata-.46*plane+.32*tip);
      float micro=1.-smoothstep(.0018,.007,pitch);
      float bristle=crystal(local*vec3(104.,32.,92.)+.58*tip,pitch*528.);
      float broken=smoothstep(.035,.31,tip+.53*bristle)*smoothstep(-.14,.13,plane+.3*grain);
      pigment+=fine*(.086*edge+.093*quartz+.075*grain+.026-.075*dent+
                  .126*plane+.098*strata-.183*taper+.083*glint+
                  micro*(.13*tip+.133*bristle-.164*broken+.022));
    }
    ink+=nearSlab*pigment;
    colour+=nearSlab*(vec3(.024,.009,-.016)*mica+vec3(-.021,-.006,.012)*ridge);
  }
  // Directional cuts connect groups of smaller dabs across a rock.
  float planes=1.-smoothstep(.032,.15,pitch);
  if(planes>.001){
    vec3 dip=vec3(.81*p.x+.59*p.z-.24*p.y,p.y+.21*p.x,
                  .81*p.z-.59*p.x+.12*p.y);
    float mass=chisel(vec3(2.47,1.27,2.18)*dip+.23*field,cut,wash,2.5*pitch);
    ink+=planes*.78*mass;
    colour+=planes*mass*vec3(.16,.034,-.09);
    if(nearSlab>.001){
      // 64-texel periods align at each 16-unit local origin.
      vec3 local=vec3(12.*rockLocal.x+8.*rockLocal.z-4.*rockLocal.y,
                       8.*rockLocal.y+4.*rockLocal.x,12.*rockLocal.z-8.*rockLocal.x);
      float chipFace=chisel(local+.23*bed,tooth,field+fibre,16.*pitch);
      ink+=nearSlab*.91*chipFace;
      float resolve=1.-smoothstep(.003,.016,pitch);
      if(resolve>.001)ink+=resolve*.84*chisel(4.*local+.17*chip,split,bed+cut,64.*pitch);
    }
  }
  // Light malachite loses the distinction between a ledge and the
  // surrounding wash sooner than azurite. Re-open the shadow side of
  // short cuts while leaving the intervening pale deposits undisturbed.
  float pale=smoothstep(.30,.57,c.g)*smoothstep(.018,.138,c.g-c.r)
             *smoothstep(-.075,.036,c.g-c.b);
  if(planes>.001){
    // All components advance by a multiple of the 64-texel repeat
    // across a camera-origin change. These planes run down the slope.
    vec3 face=vec3(8.*rockLocal.x+4.*rockLocal.z-4.*rockLocal.y,
                    4.*rockLocal.y,8.*rockLocal.z-4.*rockLocal.x);
    float fracture=bedrock(face+.14*wash);
    float side=crystal(face.yzx+.35*field,pitch*12.);
    float exposure=smoothstep(-.28,.2,side+.48*bed+.23*fibre);
    float width=.047+min(.095,2.4*pitch);
    float lip=fracture+.32*side+.15*tooth;
    float stepInk=smoothstep(-.23,-.07,lip)*(1.-smoothstep(-width,width,lip));
    float lift=smoothstep(-.02,.12,lip)*(1.-smoothstep(.11,.33,lip));
    float shape=planes*(.49+.57*pale);
    float line=.142*fracture+exposure*(.087*lift-.158*stepInk);
    if(nearSlab>.001){
      vec3 chips=vec3(4.*face.x+face.y,face.y,3.*face.z)+.43*fracture;
      float etched=chisel(chips+.21*cut,chip,side+bed,44.*pitch);
      float tip=crystal(2.*chips+.42*etched,84.*pitch);
      float inkLoad=smoothstep(.075,.31,tip+.55*etched+.19*tooth);
      float dry=smoothstep(-.17,.14,fracture+.63*bed);
      line+=nearSlab*(.84*etched+(.017-.078*inkLoad)*dry);
      float fine=1.-smoothstep(.0016,.009,pitch);
      if(fine>.001)line+=fine*(.96*chisel(3.*chips,tip,side+fibre,125.*pitch));
      // At very short range the larger strata fill the entire frame.
      // Carry the fracture down to overlapping, broken planes. Keep the
      // sloping axes periodic across each 16-unit camera-origin shift.
      float close=1.-smoothstep(.005,.025,pitch);
      if(close>.001){
        vec3 stepAxis=vec3(3.*face.x+face.z,face.x+2.*face.y,3.*face.z-face.y);
        vec3 slip=stepAxis+vec3(.44*fracture,.26*bed,.32*side);
        float ridge=bedrock(slip);
        float plane=crystal(slip.zxy+vec3(.5*ridge,.3*cut,.4*side),30.*pitch);
        float fold=chisel(slip*2.+.38*ridge,tip,bed+plane,62.*pitch);
        float press=smoothstep(-.29,.19,side+.61*cut-.42*plane);
        float gap=.89*ridge-.48*plane+.28*etched+.18*fold;
        float w=.038+min(.084,6.*pitch);
        float inkSide=smoothstep(-.25,-.09,gap)*(1.-smoothstep(-w,w,gap));
        float sun=smoothstep(-.01,.10,gap)*(1.-smoothstep(.11,.31,gap));
        float mark=.211*ridge+.14*plane+1.28*fold+press*(.128*sun-.19*inkSide);
        float strength=close*(.91+.21*pale);
        ink+=strength*mark;
        colour+=strength*vec3(.14,.03,-.09)*mark;
      }
    }
    // Group interrupted, low-frequency cuts under the finer dabs.
    float flank=chisel(vec3(3.7,1.24,3.1)*vec3(p.x-.32*p.y,p.y,p.z+.23*p.y)+.24*wash,
                       .43*split,field+.36*side,4.*pitch);
    ink+=shape*(line+.86*flank);
    colour+=shape*line*vec3(.14,.028,-.07);
  }
  float pressure=(.52+.48*smoothstep(.05,.29,c.g))*(1.-(.48-.32*nearSlab)*small);
  return max(vec3(0.),c+pressure*(ink+colour));
}
// A broken colour field evaluated in the actual splat tangent plane.
 // Three crossing axes keep one-dimensional streaks off edge-on rock.
vec3 stoneInk(vec3 p,vec3 c,float small,float pitch) {
  vec2 r=vec2(.74*p.x+.65*p.z,p.y+.21*p.x-.34*p.z);
  vec2 s=vec2(.87*p.z-.49*p.x,p.y-.16*p.z+.19*p.x);
  float fold=moss(r*.32)+.71*moss(s*.39);
  float bend=moss(s*.91+.83*fold)+.43*moss(.95*r);
  float grove=moss(vec2(1.66*r.x+.37*r.y+1.33*fold+.19*bend,r.y*.18));
  float wash=moss(s*vec2(1.23,.46)-.88*bend)+.38*grove;
  float brush=moss(vec2(2.58*s.x+.78*grove+1.1*fold,s.y*.38-.3*bend));
  float ridge=smoothstep(.28,.49,brush)*smoothstep(-.16,.37,grove+.44*wash);
  float dry=.055*wash+.045*grove+.018*bend-.116*ridge;
  float mid=1.-smoothstep(.092,.53,pitch);
  float narrow=1.-smoothstep(.016,.095,pitch);
  float grit=moss(4.61*r+.52*wash)+.61*moss(5.23*s-.84*grove);
  float groove=moss(vec2(8.11*r.x+2.*fold,1.35*r.y+1.15*wash))+.38*moss(s*5.);
  float thread=smoothstep(.36,.55,groove)*smoothstep(-.17,.42,wash);
  float chip=moss(r*17.37+.41*bend)+.64*moss(s*23.1);
  float fine=moss(48.7*r+vec2(fold,grove))-.23*moss(27.*s);
  float tip=(1.-smoothstep(.006,.035,pitch))*.052*fine;
  float grain=mid*(.074*grit+.042*groove-.092*thread)+narrow*(.087*chip+tip);
  // Fine granular inclusions and thread-like touches at flying distance.
  // Filter them by object-space pixel footprint before minification.
  if(narrow>.001){
    float cut=moss(vec2(17.3*s.x+5.4*fold+1.35*grove,6.7*s.y+1.33*bend)) + .52*moss(14.82*r);
    float touch=smoothstep(.26,.47,cut)*smoothstep(.0,.37,groove+.27*fold+.1);
    grain+=narrow*(.051*cut-.105*touch+.029*grit);
  }
  // At very close range the final footprint can cover dozens of pixels.
  // Use the conditional 3D position for split bristles and narrow bright
  // mineral edges. Derivative filtering keeps the finer bands out of the
  // distance and prevents them from being stretched in screen space.
  float local=1.-smoothstep(.041,.152,pitch);
  if(local>.001){
    vec2 stone=vec2(.79*r.x+.48*s.x,.92*s.y-.31*r.x);
    float curl=moss(1.21*stone+.4*grove)+.44*moss(2.19*s+.6*bend);
    float slant=3.61*stone.x+1.02*stone.y+1.4*curl+.37*wash;
    float arch=.73*stone.y-.18*s.x+.34*curl;
    float flow=moss(vec2(slant,arch))+.34*moss(vec2(slant*1.93,arch*2.17));
    float line=flow+.16*grove-.084;
    float dark=smoothstep(.09,.41,line);
    float lit=smoothstep(.11,.36,-flow+.38*grove);
    float broken=smoothstep(-.16,.34,curl+.29*bend);
    float vein=(.061*lit-.108*dark)*broken;
    if(registeredInk>0.){
      float width=.038+min(.26,1.67*pitch);
      float darkOld=1.-smoothstep(.004,width,abs(line));
      float litOld=1.-smoothstep(.004,width,abs(line+.107));
      vein=mix(vein,(.092*litOld-.163*darkOld)*broken,registeredInk);
    }
    float stipple=moss(stone*vec2(18.7,11.1)+vec2(1.39*flow,.72*grove));
    float hair=moss(vec2(7.6*slant+.61*stipple,6.2*arch+.41*grit));
    float veryNear=1.-smoothstep(.007,.036,pitch);
    float dusty=stipple*.092+hair*.069-.117*smoothstep(.28,.52,hair)*broken;
    if(veryNear>.001){
      // Additional real-space grit beyond the first wash. Use separated
      // coordinates so that steep banks do not smear along a single axis.
      float powder=moss(54.7*s+vec2(.83*grit,.58*hair))+.61*moss(82.4*r+flow);
      dusty+=.115*powder+.055*moss(vec2(127.6*stone.x+hair,81.7*stone.y+flow));
    }
    grain+=local*(vein+veryNear*dusty);
  }
  // A third, transverse cut breaks up grazing streaks on the reverse
  // slope. Separate the pools of dark ink and light mineral grains.
  float nearRock=1.-smoothstep(.019,.088,pitch);
  if(nearRock>.001 && detailPixels>0.){
    vec2 crossCut=vec2(.71*p.x-.48*p.z+.45*p.y, .44*p.x+.83*p.z+.19*p.y);
    float fault=moss(crossCut*vec2(1.98,3.11)+vec2(.58*fold,.61*bend));
    float facet=moss(s*vec2(2.68,1.24)+.7*fault)+.48*fault;
    float split=facet+.14*wash-.063;
    float rim=smoothstep(-.21,.36,grove-.32*bend);
    float notch=smoothstep(.13,.40,split);
    float lip=smoothstep(.15,.43,fault-.28*split);
    if(registeredInk>0.){
      float band=.028+clamp(pitch*1.84,.006,.115);
      notch=mix(notch,1.-smoothstep(.002,band,abs(split)),registeredInk);
      lip=mix(lip,1.-smoothstep(.002,band*.84,abs(split+.088)),registeredInk);
    }
    float crumb=moss(8.96*crossCut+.57*facet)+.45*moss(14.41*s-.51*wash);
    grain+=nearRock*(.086*fault+.045*facet+.084*crumb+(.085*lip-.153*notch)*rim);
  }
  float granite=dry+grain;
  // Bind an intersecting set of short, chipped washes to 3D rock. Avoid
  // pulling the same streak down the entire height of a steep surface.
  float nearFace=reverseGain*(1.-smoothstep(.045,.22,pitch));
  if(nearFace>.001){
    vec2 bed=vec2(.68*p.x+.72*p.z,.82*p.y-.41*p.x+.32*p.z);
    vec2 transverse=vec2(.77*p.z-.51*p.x+.23*p.y,.66*p.x+.64*p.y-.42*p.z);
    float wash2=moss(bed*vec2(.62,1.93)+vec2(.35*bend,.41*fold));
    float cleft=moss(transverse*vec2(1.64,2.56)+.49*wash2)+.46*wash2;
    float scaleInk=1.-smoothstep(.016,.071,pitch);
    float lapis=moss(bed*vec2(4.36,7.53)+.51*cleft)+.57*moss(7.91*transverse-.63*wash2);
    float dark=smoothstep(.21,.51,cleft)*smoothstep(-.26,.4,fold+.25*grit);
    float pale=smoothstep(.15,.45,lapis)*smoothstep(-.23,.31,cleft);
    float chipInk=0.;
    if(scaleInk>.001) {
      vec2 quartz=vec2(.62*p.x-.32*p.y+.76*p.z, .83*p.y+.41*p.z-.39*p.x);
      float grit2=moss(18.62*quartz+vec2(.34*wash2,.38*lapis))+.56*moss(23.1*transverse+.35*cleft);
      float edge=smoothstep(.16,.49,lapis+.31*grit2);
      float fillet=smoothstep(-.06,.43,cleft+.41*wash2);
      chipInk=scaleInk*(.083*lapis+.044*pale-.107*edge*fillet+
        (1.-smoothstep(.008,.033,pitch))*.092*grit2);
    }
    granite=mix(granite,.885*granite+.079*wash2+.062*cleft-.087*dark+chipInk,nearFace);
  }
  float pressure=smoothstep(.066,.31,c.g);
  vec3 glaze=vec3(-.011,.006,.018)*mid*grit;
  return max(vec3(0.),c+(granite+glaze)*(.46+.54*pressure)*(1.-small*.64));
}
// At intermediate projection scales the ledge, split and fibre are
// resolved but the finer chips are subpixel. Keep the same world axes and
// wash as the close brush, without evaluating the subpixel octaves.
#endif
#ifndef ORBIT_STONE
vec3 ridgeWash(vec3 p,vec3 c,vec4 w) {
  vec3 r=mat3(2.,2.,-1., -2.,1.,-2., -1.,2.,2.)*p/3.;
  vec3 s=mat3(1.,-2.,2., 2.,2.,1., -2.,1.,2.)*p/3.;
  vec3 slope=vec3(p.x+.19*p.y,.51*p.y,p.z-.21*p.y);
  float field=crystal(.62*r,0.);
  float tint=crystal(.98*s+vec3(.3,-.4,.5)*field,0.);
  float wash=crystal(vec3(.95,.62,1.24)*p+vec3(.51*field,tint,-field),0.);
  float bend=field+.63*wash;
  float bed=crystal(2.19*s+vec3(.71*tint,.51*bend,.47*field),0.);
  float cut=crystal(3.83*r+vec3(.37*bed,-.4*tint,.52*bend),0.);
  float fibre=crystal(4.86*slope+vec3(.68*bend,.55*bed,.42*tint),0.);
  float split=crystal(9.24*slope+vec3(.52*fibre,.47*cut,.57*bend),0.);
  float stroke=smoothstep(.17,.38,fibre+.58*split)*smoothstep(-.16,.23,bed+.65*wash);
  vec3 dip=vec3(.81*p.x+.59*p.z-.24*p.y,p.y+.21*p.x,
                .81*p.z-.59*p.x+.12*p.y);
  float ledge=chisel(vec3(2.47,1.27,2.18)*dip+.23*field,cut,wash,.12);
  float mark=.067*field+.062*tint+.071*wash+.084*bed+.092*cut+
             .108*fibre+.086*split-.141*stroke+.88*ledge;
  // Resolve a second group of angled nicks at intermediate distances.
  // Share the base wash, break long contours and retain pale stone lips.
  float resolved=smoothstep(12.,20.,brushDensity);
  if(resolved>.001) {
    float tip=crystal(15.8*r+.49*split,0.);
    float plane=chisel(vec3(6.9,2.3,6.1)*dip+.24*bed,tip,split+bed,.28);
    float faceGain=smoothstep(20.,28.,brushDensity);
    mark+=resolved*(.115*tip+(1.02+.43*faceGain)*plane+.03*fibre+.13*ledge);
  }
  float pressure=(.52+.48*smoothstep(.05,.29,c.g))*(1.-.41*w.y);
  return max(vec3(0.),c+w.x*pressure*(mark+vec3(.043,.016,-.017)*wash));
}
#endif
#ifdef CASCADE_VIEW
uniform highp sampler3D strataField;
uniform highp sampler3D facetField;
// Same 16-unit origin and filtered mineral volumes as the orbit pass.
// The longer strokes still come from the original ridgeWash.
float cascadeStone(vec3 t, float pitch) {
  float ink=0.;
  if(brushDensity>24.){
    vec4 a=textureLod(strataField,t.zxy*.875,max(0.,log2(108.5*pitch)))-.5;
    ink+=smoothstep(24.,48.,brushDensity)*dot(a,vec4(.255,.235,.22,.167));
    if(brushDensity>54.){
      vec4 b=textureLod(facetField,t.yzx*2.125,max(0.,log2(210.*pitch)))-.5;
      ink+=smoothstep(54.,110.,brushDensity)*dot(b,vec4(.245,.18,.164,.15));
      if(brushDensity>127.){
        vec4 d=textureLod(facetField,t*6.375,max(0.,log2(631.*pitch)))-.5;
        ink+=smoothstep(127.,225.,brushDensity)*dot(d,vec4(.203,.18,.16,.156));
      }
    }
  }
  return ink;
}
#endif
vec3 pigment(vec3 p,vec3 c,vec4 w){
  // Below a few pixels per unit only the broad wash can be resolved.
  float rush=1.-smoothstep(6.,10.,brushDensity);
  vec3 rapid=c;
  if(rush>0.){
    // Maintain a short ink stroke on distant slopes instead of fading
    // the whole field to a uniform colour as the projected scale changes.
    vec3 q=vec3(p.x-.27*p.y,.63*p.y,p.z+.18*p.y);
    float wash=textureLod(mineralGrain,q*.023,0.).r-.5;
    float nick=textureLod(mineralGrain,q.zxy*.052,0.).r-.5;
    float ink=smoothstep(.14,.36,wash+.54*nick);
    rapid=max(vec3(0.),c+w.x*(.136*wash+.096*nick-.077*ink+.009));
    if(rush>=.999)return rapid;
  }
#ifdef CASCADE_VIEW
  if(w.w>.48 && w.x>.005){
    float px=1./max(.001,brushDensity);
    float pitch=min(px*1.57,sqrt(max(px,length(dFdx(rockLocal)))*max(px,length(dFdy(rockLocal)))));
    vec3 body=ridgeWash(p,c,w)+w.x*cascadeStone(rockLocal,pitch);
    return max(vec3(0.),mix(body,rapid,rush));
  }
#elif !defined(ORBIT_STONE)
  float mid=(1.-smoothstep(28.,38.,brushDensity))*smoothstep(.25,.88,w.w);
  if(mid>.001) {
    // Preserve the distant component while the middle and close
    // scales exchange coverage, including the partly painted beds.
    float share=(1.-rush)*mid;
    rapid=(rapid*rush+ridgeWash(p,c,w)*share)/(rush+share);
    rush+=share;
    if(rush>=.999)return rapid;
  }
#endif
  float footprint=max(length(dFdx(p)),length(dFdy(p)));
  if(w.w>.5 && reverseGain>.0){
    // Account for both axes. A grazing view should filter the narrow
    // direction without extinguishing grain on the resolved axis.
    float dx=length(dFdx(rockLocal)),dy=length(dFdy(rockLocal));
    footprint=mix(max(dx,dy),sqrt(.5*(dx*dx+dy*dy)),.67);
  }
  if(w.w<-.5){
    // Individual leaf clusters on inferred slopes. Preserve gaps and
    // vary the ink along a needle before adding short mineral dabs.
    float leafGain=1.-smoothstep(.009,.026,footprint);
    if(leafGain>.001){
      vec3 q=vec3(20.*rockLocal.x-8.*rockLocal.y+12.*rockLocal.z,
          16.*rockLocal.y+8.*rockLocal.x,20.*rockLocal.z-12.*rockLocal.x);
      float leaf=crystal(q,24.*footprint), tip=crystal(2.*q.zxy+.56*leaf,50.*footprint);
      float vein=chisel(q+leaf*.26,tip,leaf,28.*footprint);
      float point=smoothstep(.13,.41,leaf+.41*tip);
      c+=leafGain*w.x*(.098*leaf+.092*tip+.68*vein+.046*point)*vec3(.78,1.,.67);
    }
  }
#if !defined(ORBIT_STONE) && !defined(CASCADE_VIEW)
  if(w.w>.005 && w.x>.005){
    float gain=reverseGain*(1.-smoothstep(.055,.24,footprint));
    vec3 value;
    if(gain>=.999)value=brokenWash(p,c,w.y,footprint);
    else {
      value=stoneInk(p,c,w.y,footprint);
      if(gain>.001)value=mix(value,brokenWash(p,c,w.y,footprint),gain);
    }
    vec3 brush=mix((value-c)*(w.x*w.w),rapid-c,rush);
    // Overlap two partly independent stroke scales without the usual
    // contrast trough at half coverage. The shared wash stays dominant.
    float overlap=rush*(1.-rush)*smoothstep(14.,21.,brushDensity);
    return max(vec3(0.),c+brush*(1.+.78*overlap));
  }
#endif
  if(w.x<.006)return c;
  float grain=0.;
  // Crossing ink contours lie in a 3D coordinate field. Neither the position
  // nor the scale is locked to the screen, even for edge-on splats.
  vec2 a=vec2(.94*p.x+.37*p.z,p.y+.43*p.z-.11*p.x);
  vec2 b=vec2(p.z-.34*p.y+.17*p.x,p.y-.48*p.x);
  float A=moss(.14*a)+.54*moss(.27*b);
  float B=moss(.72*a+1.86*A)+.45*moss(.88*b);
  float C=moss(3.54*b+.75*B)+.54*moss(6.2*a);
  float D=moss(14.21*a)+.57*moss(18.78*b);
  float stripe=moss(vec2(a.x*1.23+.157*a.y+.53*B,a.y*.16));
  float ink=smoothstep(.27,.498,stripe)*smoothstep(.0,.38,B+.21);
  float rock=.090*B+.083*stripe+.054*C+.034*D-.089*ink;
  // Narrow mineral bands wind across a cut slope. Use the conditional
  // world position, so a pigment fleck stays on the same stone in flight.
  // Suppress subpixel grooves before they turn into flickering lines.
  float closeFade=smoothstep(.56,.94,w.x)*smoothstep(.8,14.,p.y)*(1.-w.y);
  if(closeFade>.002){
    float ledge=.42*p.y+.19*p.z-.12*p.x+1.95*A+.63*B;
    vec2 layer=vec2(.53*p.x+.31*p.z,ledge);
    float veins=moss(vec2(1.14*layer.x+.36*ledge+1.8*A,layer.y*.31+.5*B));
    float cut=moss(vec2(layer.x*.61+.47*B,layer.y*3.17+.65*A+.2*veins));
    float edge=smoothstep(.15,.43,cut+.25*veins);
    if(registeredInk>0.)edge=mix(edge,1.-smoothstep(.016,.11,abs(cut+.25*veins-.08)),registeredInk);
    float core=smoothstep(-.09,.27,veins+.35*B);
    float mica=moss(vec2(24.*layer.x+3.*C,17.*ledge+1.7*B));
    float powder=moss(39.*b+vec2(3.*C,2.*D));
    rock+=closeFade*(.081*veins+.051*cut+core*(.026-.089*edge)+.034*mica+.023*powder);
  }
  float timber=.026*B+.029*C+.047*D+.037*moss(a.yx*vec2(6.,.45));
  // Fine, view-stable fibres on trunks, joinery and vessels. Fade them before
  // their wavelength falls below two pixels on the projected surface.
  float closeGrain=w.y*(1.-smoothstep(.012,.076,footprint));
  if(closeGrain>.002){
    vec2 fibre=vec2(15.*a.x+8.*b.x+1.12*B+.7*C,1.07*a.y+.41*D);
    float bark=moss(fibre)+.44*moss(fibre*1.77)* (1.-smoothstep(.01,.032,footprint));
    timber+=closeGrain*(.069*bark+.025*moss(21.*b)-.026*smoothstep(.26,.55,bark));
    float closeStep=1.-smoothstep(.005,.025,footprint);
    if(closeStep>.001 && detailPixels>0.){
      // Fine paired ink edges, with sparse grains fixed to the timber.
      vec2 wood=vec2(.78*a.x-.65*b.x+.23*a.y,.53*b.y+.48*a.y-.24*a.x);
      float vein=moss(wood*vec2(34.,9.)+vec2(bark+.37*D,.77*B))+.36*moss(59.*a+.68*D);
      float nick=smoothstep(.02,.36,D+.6*bark)*(1.-smoothstep(.04,.175,abs(vein-.04)));
      float grit=moss(91.*b+.8*C)+.62*moss(64.*a-.5*vein);
      timber+=closeGrain*closeStep*(.065*vein-.06*nick+.041*grit);
      float dryNib=1.-smoothstep(.002,.011,footprint);
      if(dryNib>.001){
        float tooth=moss(vec2(54.*wood.x,26.*wood.y)+vec2(.39*D,.56*bark));
        float cut=tooth+.32*vein+.18*C;
        float slit=1.-smoothstep(.016,.115,abs(cut-.19));
        float lip=1.-smoothstep(.015,.11,abs(cut-.045));
        timber+=dryNib*(.067*tooth+(.035*lip-.064*slit)*smoothstep(-.12,.42,vein+.34*D));
      }
    }
  }
  grain=mix(rock,timber,w.y);
  if(w.z>0.001){
    vec2 river=p.xz;
    float flow=.021*river.x+.076*river.y+.47*sin(.052*river.x);
    float phase=river.y*.71+sin(.71*river.x)*.125+1.8*A+.29*sin(.837758*voyage+flow);
    vec2 current=vec2(.72*sin(.6283185*voyage),.66*cos(.837758*voyage));
    float wash=moss(vec2(river.x*.32,river.y*1.7)+current);
    float curl=.22*sin(.31*river.x+.47*river.y-.837758*voyage);
    float thread=cos(2.7*river.y+1.95*sin(flow)+.125*river.x+curl-1.675516*voyage);
    float glint=smoothstep(.918,1.,thread)*smoothstep(-.14,.36,moss(vec2(.125*river.x+current.x,river.y*.73)));
    float sheen=smoothstep(.79,1.,cos(phase*5.1+.51*B));
    float ripple=sin(phase*2.75)*.011+.062*wash+.047*sheen*smoothstep(.05,.35,C)+.021*D;
    grain=mix(grain,ripple+.083*glint+.014*thread,w.z);
  }
  return mix(max(c+w.x*grain*(.56+smoothstep(.1,.5,c.g)*.58),vec3(.0)),rapid,rush);
}
