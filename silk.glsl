precision highp float;
varying vec2 tex;
uniform sampler2D sceneInk;
uniform vec2 pixel;
uniform float grade,landscape,mineralMix,fade,clockS,study;
float noise(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float smoothNoise(vec2 p){
 vec2 i=floor(p), f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(noise(i),noise(i+vec2(1,0)),f.x),mix(noise(i+vec2(0,1)),noise(i+vec2(1,1)),f.x),f.y);
}
vec3 mineral(vec3 col){
 float y=dot(col,vec3(.24,.63,.13));
 float cool=smoothstep(-.043,.096,col.g-col.r);
 float rock=smoothstep(-.06,.042,col.b-col.g);
 float earth=smoothstep(.003,.115,col.r-col.g);
 vec3 sand=mix(vec3(.14,.113,.079),vec3(.985,.868,.657),smoothstep(.065,.591,y));
 vec3 green=mix(vec3(.036,.129,.134),vec3(.49,.803,.697),smoothstep(.18,.572,y));
 vec3 blue=mix(vec3(.009,.067,.157),vec3(.231,.686,.753),smoothstep(.205,.585,y));
 vec3 outC=mix(mix(green,blue,rock),sand,earth);
 outC+=.54*(col-vec3(y))+.32*(y-.4);
 outC=mix(col,outC,.53);
 outC=mix(outC,vec3(.014,.04,.042),.26*(1.-smoothstep(.1,.27,y)));
 return outC;
}
void main(){
 vec2 uv=tex;
 vec4 a=texture2D(sceneInk,uv);
 vec3 c=a.rgb/max(.001,a.a);
 vec3 around=(texture2D(sceneInk,uv+vec2(pixel.x,0)).rgb+texture2D(sceneInk,uv-vec2(pixel.x,0)).rgb+
 texture2D(sceneInk,uv+vec2(0,pixel.y)).rgb+texture2D(sceneInk,uv-vec2(0,pixel.y)).rgb)*.25;
 c+=mix(.34,.70,grade)*(a.rgb-around);
 // A bounded larger-radius contrast pass resolves pairs of close ink marks
 // without turning transparent edges into dark outlines.
 if(study>.001 && a.a>.96){
   vec2 dd=pixel*1.82;
   vec4 broad=.25*(texture2D(sceneInk,uv+dd)+texture2D(sceneInk,uv-dd)+texture2D(sceneInk,uv+vec2(dd.x,-dd.y))+texture2D(sceneInk,uv-vec2(dd.x,-dd.y)));
   vec3 fine=c-broad.rgb/max(.12,broad.a);
   float lum=dot(fine,vec3(.232,.638,.13));
   c+=study*smoothstep(.93,1.,broad.a)*clamp(lum*.35,-.036,.032)*(1.-smoothstep(.12,.29,abs(lum)));
 }
 float weave=noise(gl_FragCoord.xy)-.5;
 float clouds=.5*smoothNoise(uv*vec2(6,11))+.34*smoothNoise(uv*vec2(11,55))+.16*smoothNoise(uv*vec2(42,75));
 vec3 mist=mix(vec3(.72,.676,.503),vec3(.986,.854,.61),smoothstep(.13,.96,uv.y));
 mist+=.07*(clouds-.5);
 // A stable silk ground behind the geometry. Do not lay a veil over
 // the summits when the title is visible or the camera changes hands.
 float top=smoothstep(.5,.98,uv.y+.054*(clouds-.5));
 vec3 silk=mix(vec3(.735,.583,.351),vec3(.431,.409,.267),top);
 silk+=.092*(clouds-.5)+.013*(smoothNoise(uv*vec2(163.,4.))-.5);
 mist=mix(mist,silk,landscape);
 vec3 color=mix(c,mineral(c),grade*mineralMix);
 color=mix(mist,color,smoothstep(.0,.98,a.a));
 color=mix(color,color*vec3(.65,.73,.75),grade*.46*(1.-smoothstep(0.,.46,uv.y)));
 color+=grade*(.034*weave+.004*sin(gl_FragCoord.y*2.8)+.004*sin(gl_FragCoord.x*2.1));
 color=mix(color,mist,fade);
 gl_FragColor=vec4(color,1.);
}
