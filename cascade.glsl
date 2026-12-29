// Local stream and impact motions. Heights are in scene units. All phase
// rates are integer turns per 30 seconds, even on a multi-step fall.
uniform vec4 fallRoute[11]; // lip, foot, first ledge, second ledge
uniform highp sampler2D fallChannels;
uniform vec2 mouthCuts[11];
uniform float fallBeats[11];
uniform vec4 poolOrigin[POOL_COUNT]; // xyz, pool half-width
uniform vec4 poolPhysics[POOL_COUNT]; // height, hit age, pulse, terminal
uniform uint waterLayers;
const float turn=6.28318530718;
float travelTime(float d){
  // d = 3t + 12.5t². The equivalent expression below is stable at the lip.
  return 2.*d/(sqrt(9.+50.*d)+3.);
}
vec3 fallDrift(vec3 p,uint slot,float clock,inout vec4 rgba,inout vec3 scale){
 int k=int(slot);
 vec4 f=fallRoute[k];
 float y=clamp(p.y,f.y,f.x);
 vec2 edges=mouthCuts[k];
 int row=k*3+(p.x<edges.x?0:(p.x<edges.y?1:2));
 vec4 info=texelFetch(fallChannels,ivec2(0,row),0);
 vec4 dx=texelFetch(fallChannels,ivec2(1,row),0);
 vec4 dy=texelFetch(fallChannels,ivec2(2,row),0);
 vec4 dz=texelFetch(fallChannels,ivec2(3,row),0);
 int j=y>=f.z?0:(y>=f.w?1:2);
 vec4 steps=f.xzwy;
 float v=clamp((steps[j]-y)/max(.001,steps[j]-steps[j+1]),0.,1.);
 vec4 h=steps+dy;
 float drop=v*(h[j]-h[j+1]);
 float age=travelTime(drop);
 if(j>0)age+=travelTime(h.x-h.y);
 if(j>1)age+=travelTime(h.y-h.z);
 float speed=sqrt(9.+50.*drop);
 float strand=p.x-info.x;
 float lane=sin(strand*1.72+float(row))+.41*sin(.83*strand+.44*p.z);
 float phase=turn*(fallBeats[k]*(age-clock)/30.)+1.28*lane+.6*sin(p.x*.76);
 float flow=cos(phase)+.46*cos(phase*2.+lane)+.19*cos(phase*3.-.67*lane);
 float thread=sin(lane*3.7+p.x*1.9);
 float streak=smoothstep(-.19,1.38,flow+.25*thread);
 float glint=smoothstep(.34,1.53,flow+.34*thread);
 float u=clamp((f.x-y)/(f.x-f.y),0.,1.);
 float crest=smoothstep(.0,.10,u);
 float bed=1.-smoothstep(.16,1.16,p.y-f.y);
 float lip=smoothstep(0.,.58,f.x-p.y);
 float veil=smoothstep(.08,.9,u);
 float gate=crest*(1.-bed);
 float bend=4.*v*(1.-v);
 // Carry lateral momentum over the lip, then turn down toward the next
 // pool. Position, displacement and stream width agree at both joins.
 float arc=mix(v,travelTime(drop)/travelTime(h[j]-h[j+1]),.72);
 float spread=info.y*(1.-.145*bend+.13*bed);
 vec3 route=vec3(mix(dx[j],dx[j+1],arc)+info.z*bend+strand*(spread-1.),
                 mix(dy[j],dy[j+1],v),mix(dz[j],dz[j+1],arc));
 // Keep an unbroken ribbon underneath the moving crests. Loose fibres
 // wander together, with displacement going to zero at the rock lip.
 float curl=sin(3.6*u+.083*p.x+lane*.21)+.42*sin(11.*u+.19*p.x);
 float sway=sin(turn*(clock/30.)*7.+4.8*u+.17*p.x);
 float wet=.5+.5*cos(phase);
 float fibre=smoothstep(-.34,.83,sin(strand*4.49+lane+.42*curl)+.57*thread);
 vec3 silk=mix(vec3(.316,.334,.244),vec3(.745,.677,.469),fibre);
 rgba.rgb=mix(rgba.rgb,silk,.74);
 rgba.rgb+=vec3(.094,.097,.081)*(streak-.36)*(.47+.53*crest);
 rgba.rgb+=vec3(.059,.063,.058)*glint-.029*(1.-wet);
 rgba.rgb=mix(rgba.rgb,vec3(.713,.704,.541),bed*(.35+.28*wet));
 float coverage=.28+.43*fibre+.112*thread+.142*streak;
 rgba.a*=mix(.69+.31*lip,.58,bed)*clamp(coverage,.32,1.);
 scale.x*=mix(.76,1.,info.y);
 scale.yz*=1.+.12*streak+.091*veil;
 float flight=.0064*speed*sin(phase);
 vec3 offset=vec3(.189*curl+.052*sway+.031*sin(phase+lane),
                  flight,.14*curl+.045*flow+1.28);
 return route+gate*bend*offset+bed*vec3(.074*cos(phase+lane),.106*wet,.11*sin(phase));
}

// Spark aligns each mesh to 2048 records. The low bits are invariant
// when the accumulator is reordered, unlike reconstructed world coords.
float eddySeed(vec3 p){
 vec3 q=fract(p*vec3(.1031,.103,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
vec3 impactDrift(vec3 p,uint code,uint address,float clock,inout vec4 rgba,inout vec3 scale){
 int i=int(code>>3u);
 uint kind=code&7u;
 vec4 site=poolOrigin[i], physics=poolPhysics[i];
 float lift=physics.x, width=site.w;
 float t=(clock-physics.y)/30.;
 float pulse=.5+.5*cos(turn*physics.z*t);
 vec3 d=p-site.xyz;
 if(kind==6u)return vec3(0.);
 if(kind==0u){
   rgba.a*=(.86+.14*pulse)*(.23+.77*physics.w);
   return vec3(0.);
 }
 vec3 tag=vec3(float(address&2047u),float(i),float(kind));
 float seed=eddySeed(tag);
 if(kind==1u){
   // Fresh jets leave the impact point upwards and fall back in a
   // parabola. Fade at both endpoints to hide each particle's reset.
   float rand=eddySeed(tag.zyx*7.9);
   float height=lift*(.23+1.14*seed*seed);
   float rate=round(30.*sqrt(19./(8.*height)));
   float life=fract(t*rate+rand);
   float arc=4.*life*(1.-life);
   float angle=turn*eddySeed(tag.yxz*4.71);
   float reach=life*sqrt(height)*(.46+1.91*rand);
   rgba.a*=smoothstep(0.,.13,life)*(1.-smoothstep(.67,1.,life))*(.62+.38*pulse);
   scale.y*=.74+abs(1.-2.*life);
   return vec3(reach*cos(angle),height*arc,reach*(.37+.66*sin(angle)));
 }
 if(kind==2u){
   float life=fract(t*(10.+floor(seed*6.))+seed);
   float wisp=sin(3.*life+seed*turn);
   rgba.a*=smoothstep(0.,.24,life)*(1.-smoothstep(.41,1.,life))*(.77+.23*pulse);
   scale*=.66+life;
   return vec3((wisp+.37)*life*lift*.46,life*lift*(1.06+.58*seed),.76*life*lift);
 }
 if(kind==3u || kind==4u){
   // Two staggered trains of broken waves. Rings propagate along the
   // local horizontal pool, with more travel on open terminal water.
   float phase=fract(t*round(physics.z*.32)+(kind==4u?.5:0.)+fract(float(i)*.381));
   float radius=(.38+(1.-(1.-phase)*(1.-phase))*(.42+.94*physics.w));
   float envelope=smoothstep(.0,.14,phase)*(1.-smoothstep(.38,1.,phase));
   float drift=sin(2.44*float(i));
   rgba.a*=envelope*(.74+.23*cos(phase*turn+seed*3.));
   scale.x*=radius;
   return vec3(d.x*(radius-1.)+.24*width*phase*drift,.013*sin(turn*phase),d.z*(radius-1.)+.51*width*phase);
 }
 float churn=turn*(physics.z*t+seed);
 rgba.a*=.84+.15*cos(churn);
 return vec3(.083*cos(churn+seed),.11*lift*(.5+.5*sin(churn)),.16*sin(churn));
}
