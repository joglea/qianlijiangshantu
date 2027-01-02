precision highp float;
uniform sampler2D ridge,bank,marks,exclusions;

varying vec3 p,N,bands;
varying vec2 pig;

float hash(vec2 p){
 vec3 z=fract(p.xyx*vec3(.1031,.11369,.13787));z+=dot(z,z.yzx+19.19);
 return fract((z.x+z.y)*z.z);
}
float field(vec2 q){
 vec2 i=floor(q),t=fract(q);t=t*t*(3.-2.*t);
 return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),mix(hash(i+vec2(0,1)),hash(i+1.),t.x),t.y)-.5;
}
float stripe(float phase,float w,float footprint){
 float a=abs(fract(phase)-.5);
 float soft=max(.01,footprint);
 return (1.-smoothstep(max(.0,w-soft),w+soft,a))*(1.-smoothstep(.14,.45,soft));
}
// Folds, broken ink and dry-brush lips are evaluated in surface units.
// The same phase persists through magnification at every camera azimuth.
vec2 strokes(vec2 uv,float pitch){
 float flow=field(uv*.63);
 float form=field(uv*1.28+2.*flow);
 vec2 w=uv+vec2(.28*flow+.085*form,.25*form+.12*flow);
 float rib=field(w*vec2(4.2,1.84));
 float rift=field(w*vec2(8.5,4.9)+1.77*rib);
 float scale=field(uv*vec2(23.,18.));
 float fiber=field(w*vec2(45.,37.));
 float point=field(w*vec2(113.,98.));
 float vein=w.x+.42*w.y-.13*abs(w.y)+.37*rib+.093*rift+.023*scale;
 float contour=vein*2.63+.095*fiber;
 float dry=smoothstep(-.25,.35,form+rift+.58*scale+.44*fiber);
 float brush=stripe(contour,.038,pitch*3.6)*dry;
 float lip=stripe(contour+.12,.06,pitch*4.8)*dry;
 float fine=stripe(vein*8.6+.12*fiber+.04*point,.042,pitch*11.)*smoothstep(-.23,.47,rib+scale+.4*fiber);
 float facets=flow*.048+.055*form+.084*rib+.052*rift;
 float tone=facets+.075*scale+.061*fiber+.044*point-.073*brush-.056*fine+.045*lip;
 return vec2(tone,.39*rift+.55*rib+.35*form);
}
vec2 cun(vec3 q,vec3 weight,float pitch){
 #ifdef FULL_SCROLL
 // Shear only within each chart. Mixing the omitted coordinate back
 // into the chart can collapse a whole triangle onto one line.
 vec2 a=strokes(vec2(q.x+.23*q.y,q.y-.11*q.x),pitch);
 vec2 b=strokes(vec2(q.z-.16*q.y,q.y+.13*q.z),pitch);
 vec2 c=strokes(vec2(q.x+.09*q.z,q.z-.15*q.x),pitch);
 #else
 vec2 a=strokes(vec2(q.x+.35*q.y,q.y-.23*q.z),pitch);
 vec2 b=strokes(vec2(q.z-.21*q.y,q.y+.22*q.x),pitch);
 vec2 c=strokes(vec2(q.x+.09*q.z,q.z-.13*q.x),pitch);
 #endif
 return a*weight.z+b*weight.x+c*weight.y;
}
float flakes(vec3 a,vec3 wt){
  vec3 detail=vec3(
    texture2D(marks,a.zy*vec2(.82,-1.1)+.21).r,
    texture2D(marks,a.xz+vec2(.55,.47)).r,
    texture2D(marks,a.xy*vec2(1.,-.85)).r);
  return dot(detail,wt)-.502;
}
void main(){
 vec3 n=normalize(N);
 vec3 wt=pow(abs(n),vec3(3.5));
 wt/=max(.01,dot(wt,vec3(1.)));
 float pitch=max(length(dFdx(p)),length(dFdy(p)));
 float h=clamp(bands.y,0.,1.);
 float curve=bands.x;
 vec2 projected=vec2(p.x,480.+.405*p.z-.91431613*p.y);
 vec2 st=vec2((projected.x+90.)/1740.,projected.y/696.);
 vec2 bk=vec2((projected.x+1160.)/680.,st.y);
 vec3 scan=texture2D(ridge,st).rgb;
 vec3 west=texture2D(bank,bk).rgb;
 float region=smoothstep(-64.,5.,projected.x)*(1.-smoothstep(1540.,1635.,projected.x));
 float island=smoothstep(-1140.,-1110.,projected.x)*(1.-smoothstep(-616.,-558.,projected.x));
 scan=mix(scan,west,island);
 float facing=dot(n,vec3(0.,.405,.91431613));
 float native=clamp(abs(bands.z)-1.,0.,1.)*smoothstep(.04,.39,facing)*max(region,island)
   *smoothstep(2.,10.,projected.y)*(1.-smoothstep(685.,695.,projected.y));
 vec3 art=texture2D(ridge,vec2((pig.x+90.)/1740.,pig.y/696.)).rgb;
 float dr=field(p.xz*.052+.021*p.y);
 float layer=h+.047*curve+.063*dr;
 vec3 earth=vec3(.621,.485,.266),jade=vec3(.35,.453,.305),blue=vec3(.151,.317,.457);
 vec3 under=mix(blue,jade,smoothstep(.08,.65,layer));
 under=mix(under,earth,smoothstep(.52,.95,layer));
 vec3 stone=mix(under,art,.76-.19*smoothstep(.75,1.,h));
 float roll=field(.022*p.xz);
 vec3 grass=mix(vec3(.318,.384,.232),vec3(.563,.508,.287),smoothstep(-.56,.5,dr+roll));
 vec3 bed=mix(grass,mix(jade,earth,.52+.35*dr),smoothstep(8.,80.,p.y));
 float hill=step(.01,bands.z);
 float dry=smoothstep(.27,.86,h-.108*curve+.081*dr);
 stone=mix(stone,mix(jade,earth,.39+.52*dry),.10+.48*dry);
 float margin=smoothstep(0.,18.,p.y);
 stone=mix(grass,stone,margin);
 vec3 body=mix(bed,stone,hill);
 native*=mix(.36+.38*smoothstep(345.,482.,projected.y),1.,hill);
 native*=mix(.58,1.,smoothstep(.09,.36,abs(n.y))+.0)*.25+.75;
 // Only static object-space pigment and relief, with no view lighting.
 float relief=.96+.081*n.y+.06*n.x+.036*n.z+.046*curve+.08*dr;
 vec2 broad=cun(p/49.,wt,pitch/49.);
 vec3 hidden=body*relief+vec3(.84,.74,.53)*broad.x;
 float weight=1.-smoothstep(.59,.98,h);
 vec3 axisP=p+vec3(1.02,1.63,.72)*(curve+.9*dr);
 float mark=flakes(axisP/112.,wt);
 hidden+=vec3(.42,.35,.25)*mark*(.55+.45*weight);
 hidden+=broad.y*vec3(-.057,.003,.051);
 vec2 chart=(projected+vec2(1160.5,.5))/vec2(3000.,705.);
 native*=1.-texture2D(exclusions,chart).r;
 vec3 ink=mix(hidden,scan,native);
 float near=1.-smoothstep(.13,.84,pitch);
 if(near>.001){
   vec2 slab=cun(p/7.6+vec3(7.,-24.,4.),wt,pitch/7.6);
   ink+=near*(vec3(.82,.74,.51)*(slab.x+.42*broad.x)+vec3(-.027,.001,.025)*slab.y);
 }
 float close=1.-smoothstep(.021,.153,pitch);
 if(close>.001){
   vec2 grain=cun(p/1.4+vec3(5.,4.,11.),wt,pitch/1.4);
   ink+=close*(grain.x*vec3(.53,.49,.39)+vec3(-.018,0.,.024)*grain.y);
 }
 // Object-space marks span multiple octaves. Their local colour
 // includes a blue-green body, an ink undercut and a pale dry lip.
 float mid=1.-smoothstep(.14,.49,pitch);
 float micro=1.-smoothstep(.038,.18,pitch);
 float fleck=1.-smoothstep(.007,.035,pitch);
 float pressed=flakes(p/19.+.27,wt)*.45*mid
              +flakes(p/4.45+.54,wt)*.45*micro
              +flakes(p/1.02,wt)*.32*fleck;
 ink+=mix(vec3(.34,.6,.49),vec3(.93,.81,.59),smoothstep(-.12,.08,pressed))*pressed;
 ink+=.04*micro*field((p.xy+.41*p.zy)*34.);
 gl_FragColor=vec4(ink,1.);
}