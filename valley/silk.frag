precision highp float;
uniform sampler2D image,zmap;
uniform vec2 pixel;
uniform vec4 lens;
uniform float t,air,ink;
varying vec2 st;
float hash(vec2 p){vec3 z=fract(p.xyx*vec3(.1031,.11369,.13787));z+=dot(z,z.yzx+19.19);return fract((z.x+z.y)*z.z);}
float smoothNoise(vec2 q){
 vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
}
float distanceAt(vec2 q){
 float a=texture2D(zmap,q).r;
 return (lens.w>0.?mix(lens.x,lens.y,a):lens.x*lens.y/(lens.x+(1.-a)*(lens.y-lens.x)))-lens.z;
}
void main(){
 vec2 p=gl_FragCoord.xy;
 float grain=hash(p)-.5;
 float wash=smoothNoise(st*vec2(6.,9.))+.56*smoothNoise(st*vec2(18.,51.))+.3*smoothNoise(st*vec2(83.,127.));
 float weave=.051*grain+.016*smoothNoise(vec2(.64*p.x,.007*p.y))+.015*smoothNoise(p*vec2(.009,.92));
 float fall=smoothstep(.42,1.03,st.y+.06*wash);
 vec3 silk=mix(vec3(.752,.604,.362),vec3(.362,.342,.217),fall)+wash*.067;
 vec3 c=texture2D(image,st).rgb;
 float depth=distanceAt(st);
 if(texture2D(zmap,st).r>.999999){
  c=silk;
 }else{
  vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
  float left=distanceAt(st-dx),right=distanceAt(st+dx),up=distanceAt(st+dy),down=distanceAt(st-dy);
  float gap=max(max(left,right),max(up,down))-depth;
  float slope=min(min(abs(left-depth),abs(right-depth)),min(abs(up-depth),abs(down-depth)));
  float rim=smoothstep(5.,82.,gap-2.*slope);
  #ifdef FULL_SCROLL
  // Pigment is fixed at the object, including the distant blue washes.
  c*=1.-vec3(.237,.201,.18)*rim*ink*(.91+.24*grain);
  c=mix(silk,c,texture2D(image,st).a);
  weave*=.52;
  #else
  float distanceFog=smoothstep(142.,1150.,depth+wash*43.);
  float lake=1.-step(.5,texture2D(image,st).a);
  float a=smoothstep(110.,930.,depth)*.075;
  c=mix(c,vec3(.706,.588,.371)+.044*wash,(a+distanceFog*.5)*air);
  c*=1.-vec3(.46,.4,.36)*rim*ink*(.82+.41*grain)*(1.-distanceFog*air);
  float bankFade=mix(smoothstep(528.,965.,depth+wash*49.)*air,smoothstep(-128.,406.,depth+wash*39.),lake);
  c=mix(c,silk,bankFade);
  weave*=mix(.56,1.,bankFade);
  #endif
 }
 gl_FragColor=vec4(c+weave,1.);
}