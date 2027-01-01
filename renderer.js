import * as T from "three";
import { SparkRenderer } from "@sparkjsdev/spark";
import silk from "./silk.glsl?raw";
import pigment from "./pigment.glsl?raw";
import { eye, bank, pitch } from "./timeline";
import mineral from "./mineral.json";
import { stillLayer } from "./still-layer.js";
import { flightOrder, sameFlightDepth, overlapsRelief } from "./flight-order";
import { closeFlight, lensExtension } from "./lens.js";
import { subjectOrder } from "./subject-order.js";
import { stonePass } from "./cover-pass";
import { viewOrder } from "./view-order";
import { RockDetail } from "./rock-detail";
import { animate } from "./motion";
import { nibGLSL } from "./rock-grain";
export function makeRenderer(canvas) {
  const r = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(22, 1, 0.065, 16000),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 14000);
  const spark = new SparkRenderer({
    renderer: r,
    autoUpdate: true,
    enableLod: false,
    accumExtSplats: true,
    sortRadial: false,
    depthTest: false,
    blurAmount: 0.059,
    clipXY: 1.12,
    minSortIntervalMs: 0,
    enable2DGS: false,
  });
  spark.readPause = spark.sortPause = spark.sortDelay = 0;
  scene.add(spark);
  const rocks = new RockDetail(scene, spark);
  r.setClearColor(0, 0);
  const layer = new T.WebGLRenderTarget(1, 1, { depthBuffer: true });
  let monitorOrbit = false,
    monitorFlight = false,
    monitorSubject = false,
    sprint = false;
  const overviewLayer = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const overviewCam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 14000);
  overviewCam.aspect = 13562 / 580;
  eye(overviewCam, {
    target: bank(7463, 290, 85),
    span: 580,
    yaw: 0,
    tilt: pitch,
    radius: 2500,
  });
  const u = {
    pixel: { value: new T.Vector2() },
    sceneInk: { value: layer.texture },
    grade: { value: 1 },
    study: { value: 0 },
    landscape: { value: 0 },
    mineralMix: { value: 1 },
    fade: { value: 0 },
    clockS: { value: 0 },
  };
  // Modify actual Gaussian radiance in view space before compositing. World
  // coordinates are recovered from camera space so the shimmer follows the water.
  const mat = spark.material;
  // All pre-baked colors and our pigment curve are sRGB. Avoid a second conversion.
  mat.fragmentShader = mat.fragmentShader.replace(
    /if\s*\(encodeLinear\)/g,
    "if (false)",
  );
  const paper = new Uint8Array(256 * 256);
  let seed = 1113;
  for (let i = 0; i < paper.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    paper[i] = seed >>> 24;
  }
  const noise = new T.DataTexture(paper, 256, 256, T.RedFormat);
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.needsUpdate = true;
  // A periodic, isotropic pigment volume. Hardware trilinear filtering
  // averages the octaves that fall below the projected pixel footprint.
  const volume = new Uint8Array(64 ** 3);
  for (let i = 0; i < volume.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    volume[i] = seed >>> 24;
  }
  const grain = new T.Data3DTexture(volume, 64, 64, 64);
  grain.format = T.RedFormat;
  grain.wrapS = grain.wrapT = grain.wrapR = T.RepeatWrapping;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;
  mat.fragmentShader = mat.fragmentShader
    .replace("void main() {", pigment + "\nvoid main() {")
    .replace(
      "#ifdef PREMULTIPLIED_ALPHA",
      "rgba.rgb=pigment(brushWorld,rgba.rgb,brushWeights);\n#ifdef PREMULTIPLIED_ALPHA",
    );
  const pixels = new Uint8Array(256 * 12 * 4);
  for (let i = 0; i < 256 * 12; i++) {
    pixels[i * 4] = mineral[i * 3];
    pixels[i * 4 + 1] = mineral[i * 3 + 1];
    pixels[i * 4 + 2] = mineral[i * 3 + 2];
    pixels[i * 4 + 3] = 255;
  }
  const palette = new T.DataTexture(
    pixels,
    256,
    12,
    T.RGBAFormat,
    T.UnsignedByteType,
  );
  palette.minFilter = palette.magFilter = T.LinearFilter;
  palette.needsUpdate = true;
  Object.assign(mat.uniforms, {
    mineral: { value: palette },
    meeting: { value: null },
    guardDepth: { value: 0 },
    guardCore: { value: 0.64 },
    sceneBlend: { value: 1 },
    reverseGain: { value: 0 },
    infer16: { value: true },
    infer17: { value: true },
    altitude: { value: 0 },
    banks: { value: 0 },
    depthWash: { value: 0 },
    inspectScale: { value: 0 },
    detailPixels: { value: 0 },
    projectionOffset: { value: 0 },

    registeredInk: { value: 0 },
    cellGain: { value: 0 },
    scrollBounds: { value: false },
    paperNoise: { value: noise },
    mineralGrain: { value: grain },
    voyage: u.clockS,
    distVeil: { value: 0 },
    away: { value: 0 },
    art: u.grade,
  });
  if (!mat.vertexShader.includes("vRgba = rgba;"))
    throw Error("Spark shader version");
  mat.vertexShader = mat.vertexShader
    .replace(
      "void main() {",
      "uniform bool scrollBounds;\n" +
        nibGLSL +
        "\nout vec3 brushWorld,rockLocal; flat out vec4 brushWeights; flat out float brushDensity; uniform sampler2D mineral,meeting; uniform float projectionOffset,voyage,distVeil,away,art,banks,depthWash,inspectScale,detailPixels,guardDepth,guardCore,sceneBlend,reverseGain,altitude;\nvoid main() {",
    )
    .replace(
      "vRgba = rgba;",
      `
   vec3 wp=transpose(mat3(viewMatrix))*viewCenter+cameraPosition;
   // Clip the surveyed sheet in its own coordinates. Rear volumes and
   // relief can legitimately project above the crest when orbiting.
   float vv=400.+.405*wp.z-.9143156*wp.y;
   if(scrollBounds){
     if(wp.x<682. || wp.x>14244.)return;
     if((isOrthographic || actor==1u || actor==65533u || wp.y<2.)
         && (vv<0. || vv>580.))return;
   }
   // bake.py uses H=max(0,(205-v)*.82) for the unpainted silk,
   // with a second layer six units below. It is not a vertical cliff.
   float canvasH=max(0.,(205.-vv)*.82);
   float relief=.9143156*wp.y-canvasH;
   bool silk = actor==1u && wp.z < -455. && relief < 1.7;
   if(silk && away>.5) return;
   bool stone=actor==65534u || actor==65535u || actor==65531u || (actor==1u && wp.y>9.);
   // Fog is a separate volume. Never punch through a rock simply
   // because its centre lies beyond the focus or overlaps the silk.
   bool solid = away>.5 && (stone || actor==65530u || (actor==1u && wp.y>1.7));
   if(solid && !chip && (actor==65534u || actor==65535u))
      rgba.a+=.40*rgba.a*(1.-rgba.a);
   float density14=detailPixels/max(.15,-viewCenter.z);
   float macroInk=stone?reverseGain*smoothstep(3.,22.,density14):0.;
   if(macroInk>.001 && !splitBody && !endStroke){
     // Trim only anomalously long, fully resolved strokes. Never
     // collapse the third axis or reduce the registered front view.
     float ratio=scales.x/max(.01,scales.y);
     float trim=macroInk*smoothstep(2.7,7.8,ratio)*smoothstep(.44,1.57,scales.x);
     scales.x*=1.-.37*trim;
     scales.z*=1.+.16*trim;
     rgba.a=min(1.,rgba.a*(1.+.18*trim));
   }
   if(detailPixels>0. && (actor==65534u || actor==65535u)) {
     float density=detailPixels/max(.1,-viewCenter.z);
     float resolve=reverseGain*smoothstep(3.5,17.,density)*(1.-smoothstep(590.,1180.,-viewCenter.z));
     if(isOrthographic) resolve=0.;
     if(endStroke){
       rgba.a*=resolve;
       if(rgba.a<.002)return;
     }else if(splitBody && resolve>.001){
       float nib=inkNib(scales,rgba.a);
       if(nib<1.){
         float len=scales.x*nib;
         vec3 core=vec3(len,max(scales.y,len*.315),max(scales.z,len*.163));
         scales=mix(scales,core,resolve);
         rgba.a*=1.-.16*resolve;
       }
     }
   }
   // A centre only contracts once the matching children are actually
   // in Spark's sorted display. Preserve a translucent core under them.
   if(!chip && splitReady && cellGain>0. && stone){
     uint word=splatIndex>>5u;
     uint flags=texelFetch(splitMap,ivec2(word&1023u,word>>10u),0).r;
     if((flags&(1u<<(splatIndex&31u)))!=0u){
       scales.xy*=1.-.14*cellGain;
       rgba.a*=1.-.33*cellGain;
     }
   }
   bool vapor=actor==65533u;
   if(vapor) {
      // Keep the first stretch of the sight line clear. The volume is
      // world-fixed and fades smoothly as the eye enters the mist.
      float clear=smoothstep(78.,218.,-viewCenter.z);
      float horizon=smoothstep(72.,412.,-viewCenter.z-distVeil+216.);
      rgba.a*=clear*(.36+.64*horizon)*(.16+.59*depthWash)*(1.-altitude);
   }
   float spray=sin(.087*wp.x+.48*wp.z+1.466077*voyage)+sin(.12*wp.x+.17*wp.z-.837758*voyage);
   float wet=(1.-smoothstep(.2,1.7,abs(wp.y)))*smoothstep(-420.,-180.,wp.z)*(actor==65534u?0.:1.);
   rgba.rgb+=art*wet*(.008*spray+.045*smoothstep(1.79,2.,spray))*vec3(1.,.89,.53);
   float veil=smoothstep(distVeil+450.,distVeil+1590.,-viewCenter.z);
   float outer=1.-smoothstep(1.7,6.,relief);
   float paper=(1.-smoothstep(-481.,-422.,wp.z))*outer*away*(actor==65534u?0.:1.);
   paper*=inspectScale;
   if(inspectScale>.001 && (actor==1u || vapor)){
     // The silk ground at the top of the scan has no physical depth.
     // Blend its furthest edge into the parchment in close orbit views.
     paper=max(paper,(1.-smoothstep(-494.,-441.,wp.z))*outer*inspectScale*(1.-smoothstep(122.,223.,vv)));
   }
   if(solid)paper=0.;
   if(paper>mix(.07,.98,inspectScale)) return;
   float soft=1.-smoothstep(-560.,-460.,wp.z);
   rgba.rgb=mix(rgba.rgb,vec3(.766,.608,.395),(solid?0.:away)*art*soft*outer*(1.-smoothstep(-72.,228.,vv))*.76);
   rgba.a*=1.-paper;
   // The scroll supplies frontal radiance. On the reverse slopes, carry a
   // blue-green wash across changes of pigment and vary it in world space.
   float back=away*smoothstep(3.,65.,wp.y)*smoothstep(-490.,-385.,wp.z);
   float ridge=sin(wp.x*.092+wp.z*.023+sin(wp.x*.023+wp.z*.046)*1.52);
   float vein=sin(wp.x*.329+.046*wp.z+.044*wp.y+ridge*3.);
   float high=smoothstep(30.,318.,wp.y+36.*ridge);
   vec3 tint=mix(vec3(.428,.444,.303),vec3(.174,.346,.493),high);
   vec3 hidden=tint*(.91+.084*ridge+.035*vein+.062*sin(wp.z*.081+.02*wp.x));
   // Only the continuous ground layers receive the regional mountain
   // wash. Their front registration includes blank silk between distant
   // peaks. When seen from behind this would wrap into broad ochre bands.
   if(banks>.001 && (actor==65535u || actor==1u) && wp.y>9.) {
      float ledges=sin(wp.z*.084+wp.y*.149+ridge*2.+vein*.7);
      float y=wp.y+ridge*15.+vein*8.+ledges*4.;
      vec2 coord=vec2(wp.x-576.+ridge*17.,y)/vec2(13824.,288.);
      vec3 swatch=textureLod(mineral,coord,0.).rgb;
      float lum=dot(rgba.rgb,vec3(.25,.61,.14));
      float value=clamp(.96+1.28*(lum-.37)+.097*ridge+.066*vein+.038*ledges,.54,1.29);
      // Separate azurite hollows and malachite ribs on the shared bed.
      // Adjacent models use the same world coordinates along their join.
      float veinBand=sin(.039*wp.x-.072*wp.z+.041*wp.y+1.21*ridge+.34*ledges);
      float depthBand=smoothstep(-.28,.85,veinBand-.22*vein+.47*ridge);
      vec3 bedColour=mix(vec3(.44,.432,.261),vec3(.263,.458,.363),
                         smoothstep(-.81,.43,ledges+.52*vein));
      bedColour=mix(bedColour,vec3(.141,.291,.392),depthBand*(.28+.67*high));
      vec3 wash=mix(swatch,bedColour,.54)*value;
      float edge=banks*smoothstep(9.,52.,wp.y);
      // Buried ochre silk can appear on the cut of an inferred slope.
      // Use a stable world-space mineral stain, retaining the ink lines.
      float bare=smoothstep(.035,.137,rgba.r-rgba.g)*smoothstep(.25,.47,lum);
      float bed=smoothstep(-235.,-55.,wp.z+ridge*22.);
      float amount=actor==1u ? bare*(.05+.56*bed) : .72;
      rgba.rgb=mix(rgba.rgb,wash,amount*edge);
   }
   float rock=(sourceFace || actor==1u)?0.:away*smoothstep(20.,72.,wp.y)*smoothstep(.20,.32,scales.x)*(1.-outer);
   float gap=smoothstep(.019,.09,rgba.r-rgba.g);
   rgba.rgb=mix(rgba.rgb,hidden,rock*(.016+gap*.10));
   // Low mist softens the far bank in free views, where the orthographic
   // scroll gives no indication of the land beyond the water.
   float valley=(1.-smoothstep(-310.,15.,wp.z))*(1.-smoothstep(0.,54.,wp.y));
   float closeEye=solid?0.:1.-smoothstep(1390.,2250.,distVeil);
   rgba.rgb=mix(rgba.rgb,vec3(.615,.559,.392),art*closeEye*valley*.65);
   float shoreline=smoothstep(940.,1470.,wp.z)*(1.-smoothstep(.0,7.,abs(wp.y)));
   float highHaze=smoothstep(660.,1190.,wp.z);
   float tail=(1.-smoothstep(-458.,-186.,wp.z));
   float waterLine=max(highHaze,tail)*(1.-smoothstep(2.,19.,abs(wp.y)));
   float endView=smoothstep(distVeil+285.,distVeil+866.,-viewCenter.z)*(1.-altitude);
   if(!solid){
     rgba.a*=1.-max(shoreline,art*away*max(waterLine,endView));
   rgba.rgb=mix(rgba.rgb,vec3(.727,.633,.435),art*away*max(waterLine,endView)*.75);
   veil=max(veil,away*smoothstep(distVeil+95.,distVeil+864.,-viewCenter.z)*.82);
   rgba.rgb=mix(rgba.rgb,vec3(.674,.61,.469),min(.95,veil*.88)*art*(1.-altitude));
   if(depthWash>.001 && !vapor){
      float depth=-viewCenter.z-distVeil;
      float river=sin(wp.x*.018+wp.z*.009+1.6*sin(wp.z*.025));
      float farBank=smoothstep(53.,580.,depth);
      float hollow=1.-smoothstep(55.,187.,wp.y+12.*river);
      float distant=smoothstep(180.,690.,-viewCenter.z);
      float wash=depthWash*distant*(.255*farBank+.14*hollow*smoothstep(-70.,185.,depth));
      vec3 sky=mix(vec3(.55,.59,.49),vec3(.75,.66,.48),.54+.29*river);
      rgba.rgb=mix(rgba.rgb,sky,wash);
   }
   }
   // Continuous tint across the contact of reverse rock surfaces. The
   // field stores only a scalar distance weight in a stack of Y slices.
   if(!sourceFace && banks>.001 && wp.y>2. && wp.z> -720. && wp.z<546. && (actor==65534u || actor==65535u)){
      vec3 cell=clamp((wp-vec3(576.,0.,-720.))*.125,vec3(.0),vec3(1727.,46.999,159.));
      float row=floor(cell.y);
      vec2 a=(cell.xz+.5+vec2(1728.*mod(row,2.),160.*floor(row*.5)))/vec2(3456.,3840.);
      vec2 b=(cell.xz+.5+vec2(1728.*mod(row+1.,2.),160.*floor((row+1.)*.5)))/vec2(3456.,3840.);
      float seam=mix(textureLod(meeting,a,0.).r,textureLod(meeting,b,0.).r,fract(cell.y));
      if(seam>.004){
        float rib=sin(wp.y*.106+wp.z*.083+wp.x*.15+1.86*ridge);
        float flake=sin(.61*wp.x+.32*wp.z-.44*wp.y+.63*vein+.35*rib);
        float bed=sin(wp.y*.255+wp.x*.17+wp.z*.114+1.21*rib+.35*vein);
        float g=smoothstep(.07,.975,seam+.052*bed+.048*vein)*banks*smoothstep(4.,25.,wp.y);
        float fold=sin(.052*wp.x-.019*wp.z+.031*wp.y+1.9*ridge+.44*vein);
        float rim=sin(.033*wp.x+.061*wp.z+.093*wp.y+1.16*fold+.37*rib+.06*flake);
        float fracture=exp(-12.*rim*rim)*smoothstep(-.32,.36,rib+.4*vein);
        float v=.37+.21*ridge+.153*rib+.077*bed+.056*flake+.24*fold;
        vec3 hue=mix(vec3(.511,.421,.238),vec3(.273,.438,.327),smoothstep(-.02,.57,v));
        hue=mix(hue,vec3(.149,.317,.432),smoothstep(.49,.99,v+.22*high));
        float luma=dot(rgba.rgb,vec3(.25,.6,.15));
        float shade=clamp(1.+.073*vein+.06*bed+.04*flake+.69*(luma-.37)+.098*fold-.19*fracture,.66,1.31);
        float silhouette=smoothstep(.13,.23,luma);
        if(actor!=65534u)silhouette=max(.83,silhouette);
        // Broaden the transition on both sides of a hidden join.
        rgba.rgb=mix(rgba.rgb,hue*shade,sqrt(g)*silhouette*.81);
      }
   }
   if(refined){
     // Each added nib is itself a 3D ellipsoid. Let the smaller dabs
     // gradually take over as their spatial footprint can be resolved.
     float density=detailPixels/(isOrthographic?distVeil:max(.05,-viewCenter.z));
     float gain=smoothstep(12.,52.,density);
     float resolved=smoothstep(2.5,9.,density*min(scales.x,scales.y));
     float shrink=1.-.105*resolved;
     scales*=shrink;
     rgba.a=min(1.,rgba.a/(shrink*shrink));
     rgba.a*=gain;
     if(gain<=.002)return;
   }
   // Carry a shared mineral ground over the inferred ledges. Follow
   // height contours on the cut, with slow variation in depth so samples
   // separated by a steep change in Z do not alternate in colour.
   if(banks>.001 && actor==65535u && wp.y>2.){
      float a=wp.x+.23*wp.y;
      float valley=sin(.056*a+.014*wp.z-.055*wp.y);
      float wall=sin(.131*a+.024*wp.z+1.54*valley);
      float ledge=sin(.146*wp.y+.043*wp.x+.009*wp.z+1.25*wall);
      float chipInk=sin(.54*a-.19*wp.y+.068*wp.z+.81*wall);
      float veinInk=smoothstep(.24,.86,valley+.33*ledge+.22*wall);
      float elev=smoothstep(16.,200.,wp.y+18.*valley);
      vec3 tint=mix(vec3(.426,.414,.272),vec3(.27,.447,.36),smoothstep(-.56,.49,ledge+.48*wall+.12*chipInk));
      tint=mix(tint,vec3(.152,.316,.42),(.23+.69*elev)*veinInk);
      float pigment=.99+.071*wall+.046*ledge+.057*chipInk;
      float ground=(1.-smoothstep(48.,93.,wp.y+12.*valley))*(1.-smoothstep(80.,173.,wp.z));
      // High caps overlap at different depths. Give the mineral ground a
      // common value there and preserve the independent fine rock texture.
      float peakBed=smoothstep(73.,138.,wp.z)*smoothstep(50.,93.,wp.y);
      float terrace=1.-smoothstep(-120.,-64.,wp.z);
      if(supplement)pigment=mix(pigment,.99+.025*valley+.024*wall+.023*chipInk,peakBed);
      float value=dot(rgba.rgb,vec3(.23,.63,.14));
      pigment=clamp(pigment+(supplement ? .025 : .318-.17*terrace)*(value-.37),.48,1.28);
      tint=mix(tint,vec3(.312,.423,.34),.41+.22*ground+.465*peakBed);
      float veinPressure=smoothstep(.03,.16,rgba.r-rgba.g);
      tint+=vec3(-.012,.02,.024)*veinPressure;
      ground*=.88+.12*veinPressure;
      ground=mix(ground,1.,0.45*terrace*smoothstep(22.,40.,wp.y)*(1.-smoothstep(61.,108.,wp.y)));
      rgba.rgb+=vec3(-.062,.018,.028)*veinPressure;
      float mixGround=supplement ? mix(.41+0.55*peakBed,.98,ground) : (.59+0.20*terrace)*ground;
      rgba.rgb=mix(rgba.rgb,tint*pigment,banks*mixGround*smoothstep(2.,12.,wp.y));
   }
   // Temper only the warmest exposed edges on the measured terrain.
   // No changes to the orthographic plate or the registered peak faces.
   if(banks>.001 && actor==1u && wp.y>9.){
      float edge=smoothstep(.084,.145,rgba.r-rgba.g)*smoothstep(9.,21.,wp.y);
      // Keep the ochre wash on the measured low banks. Limit the cool
      // transition to warm exposed strips between raised rock courses.
      float backEdge=(1.-smoothstep(-144.,-91.,wp.z))*smoothstep(21.,37.,wp.y)*(1.-smoothstep(63.,94.,wp.y));
      float highRock=smoothstep(88.,165.,wp.z)*smoothstep(58.,112.,wp.y);
      float exposed=smoothstep(-.078,.057,rgba.r-rgba.g)*smoothstep(.17,.37,rgba.g);
      vec3 stoneGround=vec3(.304,.412,.349)*(.985+.34*(rgba.g-.395)+.021*ridge);
      rgba.rgb=mix(rgba.rgb,stoneGround,banks*highRock*exposed*.52);
      float stain=smoothstep(.012,.115,rgba.r-rgba.g)*backEdge;
      rgba.rgb+=banks*(vec3(-.022,.005,.012)*edge+vec3(-.046,.013,.034)*stain);
   }
   // Rejoin the shared rock, reconstructed cap and exposed silk in a
   // common mineral wash. It follows the height of the cut, with low
   // depth sensitivity across overlapping ledges. Keep the independently
   // projected source faces, ink marks and fine pigment fields intact.
   if(banks>.001 && (actor==65535u || actor==1u) && wp.y>8.){
      float foot=smoothstep(12.,29.,wp.y)*(1.-smoothstep(60.,104.,wp.y))
                  *(1.-smoothstep(-137.,-62.,wp.z));
      float cap=smoothstep(73.,135.,wp.z)*smoothstep(48.,86.,wp.y);
      float level=dot(rgba.rgb,vec3(.25,.61,.14));
      float warm=smoothstep(-.061,.052,rgba.r-rgba.g);
      float silkEdge=(actor==1u)?smoothstep(.12,.29,level)*(.22+.78*warm):1.;
      float contact=smoothstep(-280.,-175.,wp.z)*smoothstep(-.018,.08,rgba.r-rgba.g);
      float rim=foot*((actor==1u)?.41*contact:.89+.09*warm);
      float distant=cap*((actor==1u)?.72*smoothstep(76.,117.,wp.y):supplement?.99:.65);
      float amount=max(rim,distant)*silkEdge;
      if(amount>.001){
        float bed=sin(.042*wp.x-.018*wp.y+.002*wp.z);
        float fold=sin(.078*wp.x+.041*wp.y+.006*wp.z+1.7*bed);
        vec3 low=mix(vec3(.354,.422,.306),vec3(.248,.409,.348),smoothstep(-.95,.74,bed+.39*fold));
        // The inferred shoulder meets a slightly brighter shared bed.
        // Match their low tones but keep the exposed ridge's own ink.
        vec3 highBed=vec3(.295,.412,.343)+vec3(-.011,.002,.012)*bed+vec3(.029);
        vec3 mineralBed=mix(low+vec3(supplement?.006:0.),highBed,cap);
        float dry=.985+.034*bed+.022*fold+.48*(level-.38);
        float skyBed=.993+.009*bed+.005*fold+.07*(level-.38);
        rgba.rgb=mix(rgba.rgb,mineralBed*mix(dry,skyBed,cap),banks*amount);
      }
   }
   // Refine the projected footprint of individual small-object splats
   // only when their minor axis already spans several display pixels.
   // Maintain overlap between successive dabs and compensate opacity.
   if(!refined && detailPixels>0. && actor<65533u && actor!=1u){
      float px=min(scales.x,scales.y)*detailPixels/max(.1,-viewCenter.z);
      float focus=smoothstep(1.9,8.5,px)*(1.-smoothstep(.139,.29,min(scales.x,scales.y)));
      float size=1.-.263*focus;
      scales*=size;
      rgba.a=min(1.,rgba.a/(size*size));
   }
   if(actor==65532u && !isOrthographic){
     float crown=smoothstep(38.,124.,density14)*smoothstep(3.,12.,density14*max(scales.x,scales.y));
     float narrow=1.-.21*crown;
     scales*=narrow;
     rgba.a=min(1.,rgba.a/(narrow*narrow));
   }
   if(rgba.a<.002) return;
   vRgba = rgba;`,
    )
    .replace(
      "vec3 ndcCenter = clipCenter.xyz / clipCenter.w;",
      `
    // Recover the conditional surface position from cross-covariance.
    vec2 bp=mat2(d,-b,-b,a)*pixelOffset/max(det,.0000001);
    vec3 shift=cov3D*J*vec3(bp,0.)*(isOrthographic?1.:-1.);
    if(macroInk>.001 && !isOrthographic){
      // The conditional mean can run far down a grazing ray. Bound its
      // depth derivative while preserving the projected x/y differential.
      mat3 crossCov=cov3D*J;
      vec2 slope=vec2(crossCov[0].z,crossCov[1].z)*mat2(d,-b,-b,a)/max(det,.0000001);
      float gradient=length(slope*focal)/max(.001,-viewCenter.z);
      float keep=inversesqrt(1.+1.45*gradient*gradient);
      shift-=(viewCenter/viewCenter.z)*shift.z*macroInk*(1.-keep);
    }
    vec3 worldShift=transpose(mat3(viewMatrix))*shift;
    brushWorld=wp+worldShift;
    // Keep the sub-millimetre derivative in a small, periodic frame.
    // Keep subpixel displacements separate from the long scroll origin.
    rockLocal=(cameraPosition-16.*floor(cameraPosition/16.))+
      transpose(mat3(viewMatrix))*viewCenter+worldShift;
    float fine=vapor?0.:art*(1.-smoothstep(220.,1380.,-viewCenter.z));
    fine=max(fine,art*macroInk);
    float small=1.-smoothstep(.058,.26,min(scales.x,scales.y));
    // Close views of a solid mountain get a separate 3D pigment field.
    float mountainInk=actor==65534u || actor==65531u?1.:0.;
    // At a grazing angle the adjacent geological bed may cover the
    // rear shell. Give the bed the same locally resolved grain.
    if (mountainInk<.5 && (actor==1u || actor==65535u))
      mountainInk=smoothstep(12.,43.,wp.y)*max(min(1.,banks*1.36),
          .93*smoothstep(5.,23.,detailPixels/max(1.,-viewCenter.z))*(1.-outer));
    brushWeights=vec4(fine,small,wet*(1.-mountainInk),actor==65532u?-1.:mountainInk);
    // The wetness channel is positive only for water. Its negative side
    // tags exposed relief, preserving the registered face's pigment.
    if(!sourceFace && mountainInk>.48 && banks>.001 && actor!=65532u)
      brushWeights.z=-banks;
    // Select pigment by projected size. Speed and input device never
    // change a brush at a fixed pose. Keep small, modelled subjects intact.
    brushDensity=(reverseGain>0. && !isOrthographic && !refined && (stone || actor==1u || vapor))
      ? density14 : 1.e6;
    vec3 ndcCenter = clipCenter.xyz / clipCenter.w;`,
    );
  const movement = animate(spark, mat, u.clockS);
  const local = viewOrder(spark);
  subjectOrder(spark, layer);
  const coverage = stonePass(r, spark, layer);
  spark.orbitOrder = local.stats;
  const order = flightOrder(r.getContext());
  const fullStdDev = spark.maxStdDev,
    fullAlpha = spark.minAlpha;
  const post = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader:
        "varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: silk,
      depthTest: false,
      depthWrite: false,
    }),
  );
  post.frustumCulled = false;
  const screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  function resize(w, h, force = false) {
    const k = force
      ? 1
      : Math.min(
          Math.max(devicePixelRatio, canvas.id === "solo" ? 1.58 : 1.3),
          2.5,
          Math.sqrt(3200000 / (w * h)),
        );
    const W = Math.round(w * k),
      H = Math.round(h * k);
    cam.aspect = ortho.aspect = w / h;
    r.setSize(W, H, false);
    layer.setSize(W, H);
    // Match every scene pass to the output buffer, including during sprint.
    order.stats.width = W;
    order.stats.height = H;
    u.pixel.value.set(1 / W, 1 / H);
  }
  const unchanged = stillLayer(scene, spark, layer, mat);
  let canHold = false;
  // Discard the target after GPU context restoration and allow explicit
  // frame capture tools to compare a retained target to a fresh draw.
  const invalidate = () => unchanged(null, false);
  canvas.addEventListener("webglcontextrestored", invalidate);
  function setup(s, state) {
    canHold =
      s.mist !== undefined &&
      !s.flight &&
      !state.isolated &&
      !state.raw &&
      !state.flat &&
      !s.canonical;
    const camera = state.flat || s.canonical ? ortho : cam;
    const offset = lensExtension(s);
    const radius = s.radius + offset;
    eye(camera, offset ? { ...s, radius } : s);
    camera.userData.projectionOffset = offset;
    mat.uniforms.projectionOffset.value = offset;
    monitorFlight = !!s.flight && !s.objectKey;
    monitorSubject = !!s.objectKey && !state.flat && !s.canonical;
    const fast = state.fastTravel || 0;
    const direct =
      !camera.isOrthographicCamera &&
      !state.raw &&
      !s.objectKey &&
      (!s.flight || (s.inspectTerrain && !fast)) &&
      (state.isolated
        ? !!s.mountain
        : s.mist !== undefined);
    monitorOrbit = direct && !state.isolated && !s.flight;
    // Rear views see overlapping shells. A frontal flight generally
    // gains too little coverage to justify a second geometry pass.
    camera.userData.freeFlight = monitorFlight && !direct;
    camera.userData.route =
      monitorFlight &&
      !direct &&
      overlapsRelief(s, camera.position, camera.aspect, state.heightAt);
    camera.userData.sameFlightDepth =
      monitorFlight && !direct ? sameFlightDepth : null;
    camera.userData.terrainOrbit = monitorOrbit;
    camera.userData.layeredRidge =
      monitorOrbit && s.mountain === "peak0801" && Math.cos(s.yaw) < -0.45;
    camera.userData.detailOrbit = monitorOrbit && s.span < 45;
    const gridFlight =
      camera.userData.freeFlight &&
      !camera.isOrthographicCamera &&
      !state.raw &&
      closeFlight(s, innerWidth);
    local.enable((direct || gridFlight) && camera);
    camera.userData.waterfall =
      !camera.isOrthographicCamera &&
      !state.raw &&
      !!s.objectKey &&
      !!s.objectId?.startsWith("V-");
    camera.userData.fixedWater = camera.userData.waterfall && !s.flight;
    camera.userData.waterfallId = camera.userData.fixedWater ? s.objectId : null;
    coverage.setup(direct, s.span, state.fit, s.radius, s.mountain);
    spark.maxStdDev = T.MathUtils.lerp(fullStdDev, 2.06, fast);
    spark.minAlpha = T.MathUtils.lerp(fullAlpha, 4 / 255, fast);
    sprint = fast > 0.5;
    mat.uniforms.cellGain.value = rocks.update(
      s,
      state,
      camera,
      layer.height,
      direct,
    );
    mat.uniforms.waterLayers.value = state.waterLayers ?? 15;
    mat.uniforms.registeredInk.value = s.canonical
      ? state.fit
        ? T.MathUtils.smoothstep(s.span / state.fit, 0.32, 0.85)
        : 1
      : 0;
    mat.uniforms.altitude.value = s.flight
      ? T.MathUtils.smoothstep(
          camera.position.y - offset * Math.sin(s.tilt),
          290,
          650,
        ) *
        (1 - (s.launch || 0))
      : 0;
    if (state.meeting && !mat.uniforms.meeting.value) {
      const field = new T.DataTexture(
        state.meeting,
        3456,
        3840,
        T.RedFormat,
        T.UnsignedByteType,
      );
      field.minFilter = field.magFilter = T.LinearFilter;
      field.needsUpdate = true;
      mat.uniforms.meeting.value = field;
    }
    const blend = s.objectKey ? (s.context ?? 0) : 1;
    mat.uniforms.sceneBlend.value = blend;
    const focus =
      s.objectId &&
      (!s.flight || s.handOff) &&
      camera === cam &&
      !state.raw &&
      !state.isolated;
    mat.userData.subject = focus ? s : null;
    mat.uniforms.guardCore.value = 0.64 + 0.295 * (s.buried ?? 0);
    const aimDepth =
      focus && s.subjectCenter
        ? Math.max(
            0,
            (s.subjectCenter.x - cam.position.x) *
              -Math.sin(s.yaw) *
              Math.cos(s.tilt) -
              (s.subjectCenter.y - cam.position.y) * Math.sin(s.tilt) -
              (s.subjectCenter.z - cam.position.z) *
                Math.cos(s.yaw) *
                Math.cos(s.tilt),
          )
        : s.radius;
    mat.uniforms.guardDepth.value = focus
      ? T.MathUtils.lerp(
          Math.min(s.radius * 0.78, Math.hypot(...s.subjectSize) * 0.655),
          aimDepth * 1.12,
          s.buried ?? 0,
        ) *
        (1 - blend)
      : 0;
    mat.uniforms.distVeil.value = radius;
    mat.uniforms.detailPixels.value =
      (state.isolated || (camera === cam && s.mist !== undefined)) && !state.raw
        ? (layer.height * radius) / Math.max(s.span, 0.001)
        : 0;
    mat.uniforms.scrollBounds.value = !state.isolated;
    // A turn reveals different surfaces. It must never cross-fade the
    // paint or atmosphere of the whole valley. The registered orthographic
    // view and isolated front plates keep their original colour path.
    const terrain =
      !state.flat &&
      !state.raw &&
      !state.isolated &&
      !s.canonical &&
      s.mist !== undefined;
    u.landscape.value = terrain ? blend : 0;
    // Retain the authored colour of the opening and of each chapter.
    // Taking control of the camera must not select a different grade.
    u.mineralMix.value = s.chapterLens ? 1 : 1 - 0.72 * u.landscape.value;
    mat.uniforms.away.value = terrain ? 1 : 0;
    mat.uniforms.infer16.value = state.tone !== "old";
    mat.uniforms.infer17.value =
      state.tone !== "old" && state.tone !== "previous";
    mat.uniforms.reverseGain.value =
      state.flat ||
      state.raw ||
      s.canonical ||
      (!state.isolated && s.mist === undefined)
        ? 0
        : 1;
    mat.uniforms.banks.value =
      state.raw || state.flat || state.isolated || s.canonical
        ? 0
        : blend * mat.uniforms.away.value;
    mat.uniforms.inspectScale.value = terrain
      ? blend * (direct ? 1 : 1 - T.MathUtils.smoothstep(s.span, 350, 720))
      : 0;
    mat.uniforms.depthWash.value =
      terrain && s.mist
        ? blend *
          (1 - mat.uniforms.altitude.value) *
          0.64 *
          T.MathUtils.smoothstep(s.target.y, 6, 97)
        : 0;
    u.grade.value = state.raw ? 0 : 1;
    u.study.value = state.raw
      ? 0
      : (state.isolated || s.mountain || s.target.y > 28) &&
          !s.canonical &&
          s.span < 110
        ? 1
        : s.objectKey
          ? 1
          : 0;
    if (u.study.value && !s.objectKey)
      u.study.value = 1 - T.MathUtils.smoothstep(s.span, 69, 110);
    u.fade.value = state.fade || 0;
    u.clockS.value =
      state.moving && !state.flat && !s.canonical
        ? (state.flowTime ?? state.time)
        : 0;
    movement.gain.value =
      state.flat || s.canonical || state.isolated ? 0 : state.moving ? 1 : 0;
    return camera;
  }
  function draw(camera, band = null, waitForOrder = false) {
    u.sceneInk.value = layer.texture;
    u.pixel.value.set(1 / layer.width, 1 / layer.height);
    if (
      unchanged(
        camera,
        canHold && !band && !waitForOrder && !rocks.pending,
        u.clockS.value,
        mat.uniforms.waterLayers.value,
        mat.userData.subject?.objectId,
      )
    ) {
      order.stats.reused = (order.stats.reused || 0) + 1;
      r.setRenderTarget(null);
      r.render(post, screen);
      return true;
    }
    r.setRenderTarget(layer);
    // Let the in-flight sort finish before generating another multi-million
    // record buffer. Projection, motion and shading still run every frame.
    const update = spark.autoUpdate;
    if (sprint && spark.sorting) spark.autoUpdate = false;
    try {
      coverage.render(scene, camera);
    } finally {
      spark.autoUpdate = update;
    }
    r.setRenderTarget(null);
    // A preset change can trigger an asynchronous sort during r.render.
    // Do not composite the reversed surface while its order is still old.
    if (waitForOrder && (spark.sorting || spark.sortDirty)) return false;
    r.render(post, screen);
    order.end(
      monitorFlight || monitorOrbit || monitorSubject,
      sprint,
      monitorOrbit || (monitorFlight && local.stats.active),
      monitorSubject,
      camera.userData.compactWater === true,
      camera.userData.route,
    );
    if (band) {
      // Parallel orthographic cameras share the depth ordering.
      const sx = layer.width / innerWidth,
        sy = layer.height / innerHeight;
      const w = Math.max(1, Math.round(band.width * sx)),
        h = Math.max(1, Math.round(band.height * sy));
      const old = spark.autoUpdate;
      spark.autoUpdate = false;
      overviewLayer.setSize(w, h);
      r.setRenderTarget(overviewLayer);
      r.render(scene, overviewCam);
      spark.autoUpdate = old;
      r.setRenderTarget(null);
      const x = Math.round(band.left * sx),
        y = Math.round((innerHeight - band.bottom) * sy);
      u.sceneInk.value = overviewLayer.texture;
      u.pixel.value.set(1 / w, 1 / h);
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      r.setScissorTest(true);
      r.render(post, screen);
      r.setScissorTest(false);
      r.setViewport(0, 0, layer.width, layer.height);
      u.sceneInk.value = layer.texture;
      u.pixel.value.set(1 / layer.width, 1 / layer.height);
    }
    return true;
  }
  return {
    r,
    scene,
    cam,
    ortho,
    spark,
    resize,
    setup,
    draw,
    rocks,
    orderStats: order.stats,
    frameReady: () => order.ready(spark.sorting || spark.sortDirty),
    invalidate,
    motionStatus: movement.status,
    pigmentReady: coverage.ready,
  };
}
