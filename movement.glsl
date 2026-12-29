uniform highp usampler2D motionMap;
uniform highp sampler2D actorTable;
uniform float movementGain;
uniform vec2 fallBounds[11];
// The original waterfall follows h = H*t^1.5. Invert that curve to
// advect the broken highlights down the existing strands. Keep the lip
// anchored and animate the foam separately at the actual foot.
vec3 fallDrift(vec3 p,uint slot,float clock,inout vec4 rgba){
 vec2 bounds=fallBounds[int(slot)];
 float h=max(1.,bounds.x-bounds.y);
 float t=pow(clamp((bounds.x-p.y)/h,0.,1.),.666667);
 float lane=sin(p.x*2.54+float(slot))+.41*sin(.67*p.x+1.66*p.z);
 float cycle=clock*(6.28318530718/30.);
 float flow=6.2831853*t*(3.5+.094*h)+.72*lane-41.*cycle;
 float thread=sin(flow)+.58*sin(flow*1.72+lane+40.52*cycle);
 float bed=1.-smoothstep(.42,1.48,p.y-bounds.y);
 float envelope=smoothstep(.0,.15,t)*(1.-smoothstep(.88,1.,t));
 float splash=sin(53.*cycle+p.x*5.3-p.z*3.4);
 float glint=smoothstep(.43,1.42,thread);
 rgba.rgb+=vec3(.089,.103,.12)*((glint-.25)*envelope+.46*bed*splash);
 float gap=smoothstep(-.32,.76,lane+.24*sin(5.7*p.x));
 rgba.a*=clamp(.91+.22*thread*envelope+.23*splash*bed-.31*gap*envelope,.36,1.14);
 rgba.a=min(1.,rgba.a);
 return envelope*vec3(.031*sin(flow+lane),-.109*thread,.061*sin(flow))+
   bed*vec3(.083*cos(53.*cycle+lane),.22*splash,.12*sin(37.*cycle+p.z));
}
uint motionId(uint k){
 uint page=k>>6u, pos=(k&63u)+1u;
 uvec4 marks=texelFetch(motionMap,ivec2(page&1023u,page>>10u),0);
 uint value=0u;
 for(int i=0;i<4;i++){
  if(marks[i]==0u||(marks[i]&255u)>pos)break;
  value=marks[i]>>8u;
 }
 return value;
}
vec3 drift3D(vec3 p,uint id,float t){
 if(id==1u){
    if(p.y<-.35||p.y>1.07||p.z< -445.)return vec3(0.);
    float a=.084*p.x+.19*p.z-1.256637*t;
    float b=.032*p.x-.36*p.z-1.884956*t+.32*sin(a);
    return vec3(.062*sin(a),.066*cos(a)+.039*cos(b),.038*sin(b))*(1.-smoothstep(.13,1.05,abs(p.y)));
 }
 ivec2 uv=ivec2((id&63u)*4u,id>>6u);
 vec4 frame=texelFetch(actorTable,uv,0);
 vec4 body=texelFetch(actorTable,uv+ivec2(1,0),0);
 float h=max(.5,body.x),v=clamp((p.y-frame.y)/h,0.,1.);
 vec3 d=p-frame.xyz,shift=vec3(0.);
 if(frame.w==1.){
    float gust=.036*frame.x+.012*frame.z-1.04719755*t;
    float bend=.64*sin(gust-.76*v)+.33*sin(gust*2.+.48*body.w-1.14*v);
    float flutter=sin(dot(p,vec3(.77,.32,.84))-4.817109*t+body.w);
    float leaf=smoothstep(.43,.92,v);
    float amp=min(.49,.014*h)*smoothstep(.045,1.1,v)*v;
    shift=amp*vec3(bend+.116*leaf*flutter,.074*leaf*flutter-.06*bend*bend,.31*cos(gust-.8*v)+.086*flutter);
 }else{
   vec4 keel=texelFetch(actorTable,uv+ivec2(2,0),0);
   vec2 ship=texelFetch(actorTable,uv+ivec2(3,0),0).xy;
   if(ship.y>.5){
     vec3 rel=p-keel.xyz;
     float roll=1.256637*t+keel.w;
     float heave=.115*sin(roll)+.044*sin(1.884956*t+keel.w);
     float lean=min(.009,.24/max(ship.x,2.))*sin(roll+.82);
     float yaw=.004*sin(.6283185*t+keel.w);
     shift=vec3(.48*sin(.418879*t+keel.w)+rel.z*yaw-rel.y*lean,heave+lean*rel.x,.18*cos(.418879*t+keel.w)-rel.x*yaw);
   }
   if(frame.w==3.){
     float breathe=sin(1.675516*t+body.w);
     float waist=smoothstep(.16,.71,v);
     float sleeve=smoothstep(.35,1.1,abs(d.x))*(1.-smoothstep(.68,.8,v))*smoothstep(.24,.48,v);
     float nod=.053*sin(1.04719755*t+body.w)*smoothstep(.70,.85,v);
     shift+=vec3(.055*breathe*waist+nod*(d.y-h*.8),.024*breathe*waist-nod*d.x+.097*sleeve*sin(2.094395*t+body.w),.034*waist*cos(1.256637*t+body.w)+.04*breathe*sleeve);
   }
 }
 return shift;
}
