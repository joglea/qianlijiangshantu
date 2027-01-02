precision highp float;
varying vec3 p;
uniform sampler2D exclusions,painted;
uniform float clock;
#include_scan
float hash(vec2 p){vec3 z=fract(p.xyx*vec3(.1031,.11369,.13787));z+=dot(z,z.yzx+19.19);return fract((z.x+z.y)*z.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1.)),f.x),f.y)-.5;
}
// The twelve horizons are in the register's frame, not camera space.
float horizon(float x){
 float h=278.;
 h=mix(h,235.,smoothstep(-4050.,-3500.,x));
 h=mix(h,325.,smoothstep(-3410.,-2470.,x));
 h=mix(h,410.,smoothstep(-1830.,-970.,x));
 h=mix(h,349.,smoothstep(-854.,-523.,x));
 h=mix(h,442.,smoothstep(-425.,177.,x));
 h=mix(h,484.,smoothstep(213.,660.,x));
 h=mix(h,323.,smoothstep(1280.,1780.,x));
 h=mix(h,395.,smoothstep(1930.,2580.,x));
 h=mix(h,264.,smoothstep(2650.,3200.,x));
 h=mix(h,366.,smoothstep(3830.,4380.,x));
 h=mix(h,265.,smoothstep(5460.,6490.,x));
 h=mix(h,340.,smoothstep(6850.,7380.,x));
 h=mix(h,267.,smoothstep(7810.,8440.,x));
 h=mix(h,242.,smoothstep(8600.,9390.,x));
 h=mix(h,321.,smoothstep(9910.,10400.,x));
 return h;
}
void main(){
 vec2 xy=chart(p);
 vec2 q=p.xz;
 float m=texture2D(exclusions,vec2((xy.x-1880.)/37414.,xy.y/1600.)).r;
 vec3 c=sampleInk(xy);
 float surface=noise(q*vec2(.008,.024));
 float waves=noise(q*vec2(.023,.127)+.12*surface-clock*.073);
 vec3 lake=vec3(.366,.391,.266)+surface*.089+waves*.061;
 float wet=smoothstep(452.,692.,xy.y);
 float ripple=sin(q.y*2.3+.76*sin(q.x*.2+.73*q.y)+3.1*waves-.83*clock);
 float bandwidth=1.-smoothstep(.35,3.,fwidth(q.y));
 float glint=smoothstep(.92,1.,ripple)*smoothstep(.04,.45,waves)*bandwidth;
 float edge=smoothstep(0.,151.,xy.y)*(1.-smoothstep(1551.,1600.,xy.y));
 vec2 uv=vec2((xy.x-1880.)/37414.,xy.y/1600.);
 float relief=texture2D(painted,uv).r;
 float bank=smoothstep(.42,.69,c.r-c.b+.26);
 float pool=(1.-smoothstep(.08,.31,abs(c.b-c.r+.12)));
 float sea=clamp(edge*(1.-m)*(.78-.09*wet)*(1.-.56*relief)*(1.-.8*bank)*pool,0.,1.);
 c=mix(lake,c,sea);
 c+=vec3(1.,.84,.57)*wet*(glint*.192+.065*waves+.016*bandwidth*ripple);
 float edgeV=horizon(p.x)+surface*36.;
 float margin=smoothstep(edgeV-69.,edgeV+109.,xy.y*.435)*(1.-smoothstep(526.,630.,p.z));
 float narrow=smoothstep(-809.,-623.,p.z)*(1.-smoothstep(530.,630.,p.z));
 c=mix(vec3(.595,.504,.308)+.076*surface,c,margin);
 gl_FragColor=vec4(c,max(margin,.62*narrow));
}