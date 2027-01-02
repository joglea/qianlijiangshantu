precision highp float;
uniform sampler2D marks,exclusions;
uniform vec3 lapis,green,verdigris,ochre,inkstone;
uniform float ridgeScale,farHill;
varying vec3 p,N,bands,localRock;
varying vec2 uvRock;
#include_scan
#include_marks
void main(){
 if(p.y<0.)discard;
 vec3 n=normalize(N);
 vec3 plane=abs(normalize(cross(dFdx(localRock),dFdy(localRock))));
 vec3 wt=pow(abs(n)+.23,vec3(1.7))*plane*plane;
 wt/=max(.01,dot(wt,vec3(1.)));
 // Measure the smaller singular value of the screen-to-surface footprint.
 // At a grazing angle only one axis expands. Preserve detail along the other.
 vec3 px=dFdx(localRock),py=dFdy(localRock);
 float aa=dot(px,px),bb=dot(py,py),ab=dot(px,py);
 float major=sqrt(max(1e-12,.5*(aa+bb+length(vec2(aa-bb,2.*ab)))));
 float pitch=length(cross(px,py))/major;
 vec2 xy=chart(p);
 vec3 scan=sampleInk(xy);
 float mask=texture2D(exclusions,vec2((xy.x-1880.)/37414.,xy.y/1600.)).r;
 float facing=dot(n,vec3(0.,.405,.91431613));
 float native=smoothstep(.04,.39,facing)*clamp(bands.z*1.39,0.,1.)*(1.-mask);
 float dr=field(p.xz*.048+.018*p.y);
 float curve=bands.x,t=clamp(bands.y,0.,1.);
 vec2 rock=cun(p/56.,wt,pitch/56.);
 vec2 midRock=cun((p+vec3(14.7,19.,-4.2))/18.,wt,pitch/18.);
 float strand=field(vec2(.045*p.x+.024*p.z,.015*p.y)+.43*dr);
 float h=clamp(.84*t+.16*(1.-clamp(p.y/ridgeScale,0.,1.))+.156*strand+.081*dr+.069*curve+.061*rock.y,0.,1.);
 float ledge=field(vec2(.018*p.x+.036*p.z,.057*p.y)+.34*strand);
 vec3 mineral=mix(lapis,verdigris,smoothstep(.08,.62,h+.14*ledge));
 mineral=mix(mineral,green,smoothstep(.33,.72,h+.13*strand));
 mineral=mix(mineral,ochre,smoothstep(.54,1.,h+.12*dr+.076*rock.y));
 float dry=smoothstep(.29,.65,abs(n.y)+.16*curve);
 vec3 stain=mix(inkstone,green,.36+.28*dry);
 float joint=smoothstep(.26,.61,abs(rock.y+.62*midRock.y)+.162*curve);
 mineral=mix(mineral,stain,.17*joint+.16*smoothstep(.69,.94,h)*smoothstep(.0,.4,dr));
 vec3 axisP=p+vec3(1.02,1.63,.72)*(curve+.9*dr);
 float mark=flakes(axisP/106.,wt);
 vec3 stone=mineral*(.935+.099*n.y+.086*n.x+.048*n.z+.073*curve+.12*dr);
 stone+=vec3(.84,.77,.55)*(.57*rock.x+.49*midRock.x+.39*mark);
 stone+=rock.y*vec3(-.067,.008,.064);
 stone=mix(stone,vec3(.635,.525,.32),.19*farHill);
 vec2 b=uvRock+vec2(.87,.35)*dr+.44*vec2(rock.x,midRock.y);
 vec2 src=vec2(b.x+6000.,b.y)/.435;
 vec3 motif=sampleInk(src);
 float carved=texture2D(exclusions,vec2((src.x-1880.)/37414.,src.y/1600.)).r;
 float mixInk=(1.-carved)*(.52-.33*smoothstep(.61,1.,t));
 stone=mix(stone,motif*(.955+.077*n.x+.073*n.y+.048*curve),mixInk);
 stone+=.053*rock.y+.067*midRock.y+.057*ledge+.053*strand;
 // Suppress streaks at stretched registration charts. The replacement is
 // anchored to this crest's palette and three physical surface axes.
 float grazing=1.-smoothstep(.09,.48,abs(n.z*.914316+n.y*.405));
 vec3 pigment=mix(stone,scan,native);
 pigment=mix(pigment,mineral*(.94+.089*n.x+.071*n.z+.114*curve)+.68*rock.x+.46*midRock.x,.41*grazing);
 // Continuous bands of cliff strata and mineral grain, fixed to the surface.
 float near=1.-smoothstep(.16,.88,pitch);
 float mid=1.-smoothstep(.14,.48,pitch);
 float micro=1.-smoothstep(.033,.18,pitch);
 float fleck=1.-smoothstep(.007,.039,pitch);
 vec2 small=cun(localRock/6.8+vec3(7.,-24.,4.),wt,pitch/6.8);
 vec2 grain=cun(localRock/1.24+vec3(5.,4.,11.),wt,pitch/1.24);
 float pressed=flakes(localRock/19.+.27,wt)*.47*mid
              +flakes(localRock/4.45+.54,wt)*.48*micro
              +flakes(localRock/1.02,wt)*.33*fleck
              +flakes(localRock/.32+.76,wt)*.17*(1.-smoothstep(.002,.016,pitch));
 pigment+=near*vec3(.81,.72,.53)*(small.x+.42*midRock.x);
 pigment+=micro*vec3(.68,.61,.45)*grain.x;
 pigment+=vec3(-.035,.01,.041)*(small.y*near+.66*grain.y*micro);
 pigment+=mix(vec3(.38,.64,.49),vec3(.93,.81,.59),smoothstep(-.12,.08,pressed))*pressed;
 pigment+=.036*micro*field((p.xy+.41*p.zy)*34.);
 gl_FragColor=vec4(pigment,1.);
}