import * as T from "three";
import { channelWidth, stream, waterLevel } from "./survey.js";
const waterVertex = `
varying vec3 v;
varying vec2 bank;
void main(){
 v=(modelMatrix*vec4(position,1.)).xyz;
 bank=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`;
const ripple = `
varying vec3 v;varying vec2 bank;
uniform float clock;
float hash(vec2 p){vec3 z=fract(p.xyx*vec3(.1031,.11369,.13787));z+=dot(z,z.yzx+19.19);return fract((z.x+z.y)*z.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
}
float line(float phase,float size){return (1.-smoothstep(.0,size+fwidth(phase),abs(sin(phase))))*(1.-smoothstep(.6,2.,fwidth(phase)));}
void main(){
 vec2 p=v.xz;
 float t=clock;
 float pool=noise(p*.008)+.5*noise(p*.013);
 float stripe=noise(p*vec2(.014,.17));
 vec3 c=mix(vec3(.221,.282,.214),vec3(.413,.477,.338),clamp(.6+pool+.31*stripe,0.,1.));
 float wave=.87*p.y+.46*sin(.088*p.x+t*.61)+.87*noise(p*.12)+4.*pool;
 float wet=line(wave+t*.49,.155)*smoothstep(-.4,.45,noise(p*vec2(.07,.18)+t*.04));
 float light=noise(p*vec2(.044,.68)+vec2(0.,.22*t));
 c+=vec3(.053,.037,.014)*stripe+.087*light+.053*wet-.032*line(wave+.41*t+.45,.23);
 float gold=smoothstep(.39,.59,noise(vec2(.17*p.x,.26*p.y))+light*.43)*(.12+.08*sin(t+p.y));
 c+=vec3(1.,.83,.58)*gold;
 #ifdef CASCADE
 float u=bank.x, z=bank.y;
 float cliff=smoothstep(157.,164.,z)*(1.-smoothstep(174.,181.,z));
 float lower=smoothstep(356.,362.,z)*(1.-smoothstep(381.,387.,z))+smoothstep(415.,420.,z)*(1.-smoothstep(445.,451.,z));
 float spread=.135+.07*smoothstep(157.,179.,z);
 float bend=u+.033*sin(.18*v.y)+.018*noise(vec2(v.y*.51,2.));
 float strands=1.-smoothstep(spread-.061,spread+.069,abs(abs(bend)-(.355+.042*sin(v.y*.087))));
 vec2 rockUV=v.xy+vec2(.28*v.y,0.);
 float wall=noise(rockUV*vec2(.22,.103))+.55*noise(rockUV*vec2(.92,.285))+.31*noise(rockUV*vec2(2.7,.81));
 vec3 stone=mix(vec3(.092,.142,.101),vec3(.413,.343,.19),clamp(.48+wall,0.,1.));
 stone+=.12*noise(vec2(rockUV.x*4.,rockUV.y*.63));
 float vein=noise(vec2(u*27.,z*.11-t*1.4));
 float silk=noise(vec2(u*93.,z*.27-t*4.6));
 float pressure=.5+.27*sin(9.*u+1.1*sin(z*.17))+.21*vein;
 float flow=clamp(cliff+lower,0.,1.);
 float ring=length(vec2(u*12.,z-181.));
 ring=min(ring,length(vec2(u*16.,z-384.)));
 ring=min(ring,length(vec2(u*19.,z-448.)));
 float foam=1.-smoothstep(3.,13.,ring+2.*vein);
 float circles=line(1.2*ring-3.*t+.27*vein,.22)*(1.-smoothstep(5.,18.,ring));
 float lowStrands=smoothstep(-.54,.1,sin(12.*u+.12*z)+.34*vein+.25*silk);
 float filaments=clamp(.73+.34*vein+.25*silk+.27*pressure,0.,1.);
 float trail=mix(.18+.71*lowStrands,strands,cliff);
 float impact=smoothstep(172.,181.,z)*(1.-smoothstep(182.,190.,z))*smoothstep(.14,.45,noise(vec2(u*23.,z-t*3.))+.23);
 c+=vec3(.142,.116,.038)+.15*noise(vec2(u*7.,z*.11-t));
 c=mix(c,stone,.96*cliff);
 c=mix(c,vec3(.93,.82,.56),clamp(flow*filaments*trail+.31*foam+.28*circles+.54*impact,0.,.98));
 c*=1.-.29*smoothstep(.68,.98,abs(u));
 gl_FragColor=vec4(c,1.);
 #else
 float rings=length((p-vec2(945.,451.))*vec2(.61,1.));
 c+=line(rings*.63-t*2.4+.4*light,.2)*.25*(1.-smoothstep(10.,41.,rings));
 gl_FragColor=vec4(c,.25);
 #endif
}`;
export function waterways(scene, includeLake = true) {
  const clock = { value: 0 };
  const riverMaterial = (cascade) =>
    new T.ShaderMaterial({
      uniforms: { clock },
      defines: cascade ? { CASCADE: 1 } : {},
      vertexShader: waterVertex,
      fragmentShader: ripple,
      side: T.DoubleSide,
    });
  const ocean = new T.Mesh(
    new T.PlaneGeometry(14200, 14200),
    riverMaterial(false),
  );
  ocean.rotation.x = -Math.PI / 2;
  if (includeLake) scene.add(ocean);
  const n = 38,
    m = 678;
  const ribbon = new T.PlaneGeometry(1, 1, n, m),
    p = ribbon.attributes.position,
    uv = ribbon.attributes.uv;
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const z = 132 + j * (322 / m),
        u = (i / n) * 2 - 1;
      const w = channelWidth(z) * 1.11;
      const y =
        waterLevel(z) +
        0.46 * Math.cos(u * 11 + z * 0.32) * Math.pow(Math.abs(u), 3);
      p.setXYZ(j * (n + 1) + i, stream(z) + w * u, y, z);
      uv.setXY(j * (n + 1) + i, u, z);
    }
  const flow = new T.Mesh(ribbon, riverMaterial(true));
  flow.name = "V-0801 V-0802 V-0803";
  scene.add(flow);
  // Each droplet follows its own short ballistic arc at a plunge pool.
  const count = 216,
    splash = new T.InstancedMesh(
      new T.IcosahedronGeometry(0.12, 0),
      new T.MeshBasicMaterial({ color: 0xffedc1 }),
      count,
    );
  const matrix = new T.Matrix4();
  splash.frustumCulled = false;
  scene.add(splash);
  return (time) => {
    clock.value = time;
    for (let i = 0; i < count; i++) {
      const z = [179, 384, 448][i % 3];
      const a = (time * (1.16 + 0.24 * Math.sin(i * 59)) + 0.61803399 * i) % 1;
      const k = 0.25 + 0.6 * Math.sin(i * 13) ** 2;
      const offset = (i % 2 === 0 ? 1 : -1) * 0.36 + Math.sin(7 * i) * 0.144;
      matrix
        .makeScale(k, k * 1.43, k)
        .setPosition(
          stream(z) + channelWidth(z) * offset + a * 4 * Math.sin(i * 9),
          waterLevel(z) + k * 14 * a * (1 - a) - 0.13,
          z + 8 * k * a,
        );
      splash.setMatrixAt(i, matrix);
    }
    splash.instanceMatrix.needsUpdate = true;
  };
}
