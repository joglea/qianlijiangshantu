import * as T from "three";
import marks from "./motion.json";
import falls from "./falls.json";
import movement from "./movement.glsl?raw";
import { landings, streams, effectStart, stride } from "./cascade";
import cascades from "./cascade.glsl?raw";
import { streamTable } from "./watercourse";
import strata from "./strata.glsl?raw";
import { profileIndex, profileTextures } from "./strata";
// Spark reorders the draw indices. Use the original accumulator address of
// each splat before projection. Each 64-splat block stores a short run table.
function texture(data, w, h, format, type) {
  const t = new T.DataTexture(data, w, h, format, type);
  t.magFilter = t.minFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
export function animate(spark, mat, clock) {
  const rows = Math.ceil(marks.data.length / 64);
  const meta = new Float32Array(rows * 256 * 4);
  marks.data.forEach((v, i) => meta.set(v, i * 16));
  const attributes = texture(meta, 256, rows, T.RGBAFormat, T.FloatType);
  const page = () =>
    texture(
      new Uint32Array(1024 * 128 * 4),
      1024,
      128,
      T.RGBAIntegerFormat,
      T.UnsignedIntType,
    );
  let index = page(),
    version = -3,
    revision = 0;
  let bits = texture(
    new Uint32Array(1),
    1,
    1,
    T.RedIntegerFormat,
    T.UnsignedIntType,
  );
  const phase = { value: 0 };
  const fallsByKey = new Map(),
    limits = [];
  for (const [key, rows] of Object.entries(falls)) {
    fallsByKey.set(
      key,
      rows.map(([start, end]) => {
        const actor = 65000 + limits.length;
        const { stops } = streams[limits.length];
        const bottom = stops.at(-1);
        limits.push(
          new T.Vector4(stops[0], bottom, stops[1], stops[2] ?? bottom),
        );
        return [start, end, actor];
      }),
    );
  }
  Object.assign(mat.uniforms, {
    ...profileTextures,
    fallRoute: { value: limits },
    fallChannels: {
      value: texture(
        streamTable(streams),
        4,
        streams.length * 3,
        T.RGBAFormat,
        T.FloatType,
      ),
    },
    mouthCuts: {
      value: streams.map(
        ({ channels: c }) =>
          new T.Vector2(
            0.5 * (c[0].center + c[1].center),
            c[2]?.center ? 0.5 * (c[1].center + c[2].center) : 20000,
          ),
      ),
    },
    fallBeats: { value: streams.map((s) => s.cycles) },
    poolOrigin: {
      value: landings.map((p) => new T.Vector4(p.x, p.y, p.z, p.width)),
    },
    poolPhysics: {
      value: landings.map((p) => {
        const { channels, cycles } = streams[p.stream];
        const stops = channels[p.lane].heights;
        let age = 0;
        for (let i = 0; i <= p.level; i++) {
          const d = stops[i] - stops[i + 1];
          age += (2 * d) / (Math.sqrt(9 + 50 * d) + 3);
        }
        return new T.Vector4(p.lift, age, cycles, p.terminal);
      }),
    },
    waterLayers: { value: 15 },
    splitMap: { value: bits },
    splitReady: { value: false },
    motionMap: { value: index },
    actorTable: { value: attributes },
    movementGain: phase,
  });
  const stamp = "if (viewCenter.z >= 0.0) {";
  if (!mat.vertexShader.includes(stamp))
    throw Error("Unexpected Spark centre projection");
  // The first extended record already contains the entire centre.
  // Run the existing conservative rejection there, before fetching
  // scales, rotation and colour. Only the extended path is used here.
  const second = "uvec4 ext2 = texelFetch(extSplats2, texCoord, 0);";
  if (!mat.vertexShader.includes(second))
    throw Error("Unexpected Spark extended record");
  mat.vertexShader = mat.vertexShader
    .replace(
      second,
      `
   {
   vec3 rawCenter=uintBitsToFloat(ext1.xyz);
   vec3 viewCenter=(!enableCovSplats ? quatVec(renderToViewQuat,rawCenter)
     : renderToViewBasis*rawCenter)+renderToViewPos;
   // Bound all centre displacements before asking the animation map for
   // an actor. The largest spray arcs have <4.7 units of rise and <6.5
   // of horizontal travel. Reserve extra reach for bent watercourses.
   // Use the same centre clip as Spark, with slack on all four clip axes.
   vec4 pre=projectionMatrix*vec4(viewCenter,1.);
   vec2 pad=abs(projectionMatrix[0].xy)+abs(projectionMatrix[1].xy)+
       abs(projectionMatrix[2].xy)+vec2(clipXY);
   if(viewCenter.z>13. || any(greaterThan(abs(pre.xy),vec2(clipXY*pre.w)+13.*pad)))return;
   }
   ${second}`,
    )
    .replace(
      "void main() {",
      "uniform highp usampler2D splitMap; uniform bool splitReady; uniform float cellGain;\n" +
        movement +
        "\n" +
        cascades.replaceAll("POOL_COUNT", landings.length) +
        "\n" +
        strata +
        "\nvoid main() {",
    )
    .replace(
      stamp,
      `
   vec4 pre=projectionMatrix*vec4(viewCenter,1.);
   vec2 pad=abs(projectionMatrix[0].xy)+abs(projectionMatrix[1].xy)+
       abs(projectionMatrix[2].xy)+vec2(clipXY);
   uint actor=motionId(splatIndex);
   bool chip=(actor&8388608u)!=0u;
   if(chip){
     if(cellGain<=0.)return;
     actor&=~8388608u;
     rgba.a*=cellGain;
   }
   bool sourceFace=(actor&4194304u)!=0u;
   actor&=~4194304u;
   // The extra mass belongs only to the reconstructed 3D terrain.
   bool supplement=actor==65529u;
   if(actor==65529u || actor==65528u){
     if(away<.5)return;
     actor=actor==65529u?65535u:65532u;
   }
   uint materialId=actor&65535u;
   bool ridgeInk=materialId>=64384u && materialId<64512u;
   if(ridgeInk)materialId-=384u;
   bool impact=materialId>=${effectStart}u && materialId<${effectStart + stride * landings.length}u;
   if(impact){
     if(movementGain<.001 || isOrthographic || -viewCenter.z>1000. || viewCenter.z>5.) return;
     uint kind=(materialId-${effectStart}u)&7u;
     uint layerBit=kind==1u?2u:(kind==2u?4u:((kind==3u || kind==4u)?8u:1u));
     if((waterLayers&layerBit)==0u)return;
     rgba.a*=1.-smoothstep(510.,1000.,-viewCenter.z);
   }
   bool endStroke=(actor&524288u)!=0u;
   bool splitBody=(actor&1048576u)!=0u;
   if(endStroke && (reverseGain<.001 || detailPixels<=0. || -viewCenter.z>1201.))return;
   // Reject only centres that cannot reach Spark's own clip region.
   // The inferred displacement is bounded by |(0,.28,-.49)| and
   // the tree sway adds at most .019. Keep one full unit of slack on
   // every view axis, including the change in clip W with depth.
   if(materialId>=64000u && materialId<64384u && reverseGain>.001){
     if(viewCenter.z>1. || any(greaterThan(abs(pre.xy),vec2(clipXY*pre.w)+pad)))return;
   }
   vec3 originalWP=transpose(mat3(viewMatrix))*viewCenter+cameraPosition;
   // The three ID blocks distinguish the original surface, rock accents
   // and trees. Restore the shared material after applying the same fold.
   if(materialId>=64000u && materialId<64384u){
     int blockId=int(materialId)-64000;
     bool surface=blockId<128;
     materialId=surface ? 65534u : (blockId<256 ? 65531u : 65532u);
     if(!infer16 && (actor&2097152u)!=0u)return;
     if(ridgeInk && reverseGain>.001 && rgba.g<.29){
       // The crest is a continuous row of dark dabs. Recover the
       // underlying mineral colour between shorter ink accents, keeping
       // all three radii and the opacity of the original brush intact.
       vec3 t=originalWP;
       float fold=sin(dot(t,vec3(.29,.143,-.12)))+.54*cos(.64*t.y+.29*t.z);
       float ink=smoothstep(-1.23,-.18,fold);
       vec3 rock=clamp((rgba.rgb-vec3(9.,7.,3.)/255.)/.32,0.,.84);
       rgba.rgb=mix(rgba.rgb,rock,.42+.53*ink);
     }
     if(!sourceFace && infer16 && reverseGain>.001 && viewCenter.z<0.) {
       vec3 offset=applyStrata(blockId%128,originalWP,rgba,surface);
       viewCenter+=mat3(viewMatrix)*offset;
     }
     actor=(actor&0xffff0000u)|materialId;
   }
   if(materialId==65531u || materialId==65532u){
     if(reverseGain<.001)return;
     rgba.a*=reverseGain;
   }
   if(endStroke && -viewCenter.z>1200.)return;
   bool refined=false;
   if ((movementGain>.001 || banks>.001 || art>.001) && (!isOrthographic || detailPixels>0.) && -viewCenter.z < 3400.+projectionOffset) {
      // Preserve every splat in the selected interval, including crew.
      // Carry the near-field mask across an orbit-to-flight handoff.
      // Direct flight entries use their surveyed paths without a mask.
      if ((actor&262144u)!=0u || actor==65533u) rgba.a*=sceneBlend;
      if(guardDepth>.0 && (actor&131072u)==0u){
         float keepWater=actor==1u?1.-smoothstep(.52,1.32,abs(originalWP.y)):0.;
         rgba.a*=max(keepWater,smoothstep(guardDepth*guardCore,guardDepth,-viewCenter.z));
      }
      refined=(actor&65536u)!=0u;
      actor=actor&65535u;
      if(impact){
        vec3 delta=impactDrift(originalWP,actor-${effectStart}u,splatIndex,mod(voyage,30.),rgba,scales);
        viewCenter+=mat3(viewMatrix)*delta;
      }else if(actor>=65000u && actor<65011u && movementGain>.001 && (waterLayers&1u)!=0u){
        vec3 delta=fallDrift(originalWP,actor-65000u,mod(voyage,30.),rgba,scales);
        viewCenter+=mat3(viewMatrix)*delta;
      }else if(actor==65532u && movementGain>.001){
        float sway=.019*sin(.08*originalWP.x+.15*originalWP.y+1.04719755*voyage);
        viewCenter+=mat3(viewMatrix)*vec3(sway,.0,.25*sway);
      }else if(movementGain>.001 && actor!=0u && actor<65000u){
         vec3 shift=drift3D(originalWP,actor,voyage);
         viewCenter+=mat3(viewMatrix)*shift*movementGain;
      }
   }
   ` + stamp,
    );
  const render = spark.onBeforeRender;
  let batch = 0;
  spark.onBeforeRender = function (...args) {
    render.apply(this, args);
    const display = spark.display;
    const mapping =
      display.mappingVersion + "|" + (mat.userData.subject?.objectId || "");
    if (mapping === version) return;
    version = mapping;
    if (display.numSplats > index.image.data.length * 16) {
      const rows = Math.ceil(display.numSplats / 65536);
      index.dispose();
      index = texture(
        new Uint32Array(rows * 1024 * 4),
        1024,
        rows,
        T.RGBAIntegerFormat,
        T.UnsignedIntType,
      );
      mat.uniforms.motionMap.value = index;
    }
    const table = index.image.data;
    table.fill(0);
    const children = display.mapping.find(({ node }) => node.userData.cellsOf);
    mat.uniforms.splitReady.value = !!children;
    if (children) {
      const height = Math.max(1, Math.ceil(display.numSplats / 32768));
      if (bits.image.width !== 1024 || bits.image.height < height) {
        bits.dispose();
        bits = texture(
          new Uint32Array(height * 1024),
          1024,
          height,
          T.RedIntegerFormat,
          T.UnsignedIntType,
        );
        mat.uniforms.splitMap.value = bits;
      }
      bits.image.data.fill(0);
      for (const g of children.node.userData.cellsOf) {
        const row = display.mapping.find(({ node }) => node.name === g.name);
        if (!row) continue;
        for (const i of g.ids) {
          const k = row.base + i;
          bits.image.data[k >>> 5] |= 1 << (k & 31);
        }
      }
      bits.needsUpdate = true;
    }
    batch = 0;
    for (const { node, base, count } of display.mapping) {
      const key = node.name;
      const spans =
        node.userData.cellsOf?.map((g) => {
          const material = g.name.startsWith("peak")
            ? 64000 + profileIndex.get(g.name.slice(-4))
            : g.name.startsWith("rock")
              ? 65535
              : 1;
          return [g.lo, g.hi, 8388608 + material + (g.front ? 4194304 : 0)];
        }) ??
        (fallsByKey.has(key)
          ? [
              ...(marks.ranges[key] || []),
              ...fallsByKey.get(key),
              ...(node.userData.cascades || []),
            ]
          : marks.ranges[key]);
      const water = /^(near|far|shore|flank)\d+$/.test(key);
      // Reserve a non-actor value for shared reverse terrain. The same
      // accumulator lookup already distinguishes the shore and water.
      const slope = /^(rock|distant)\d+$/.test(key);
      const vapor = /^mist\d+$/.test(key);
      const mountain = /^(peak|ridge|join|arc)\d+$/.test(key);
      const layer = /^(peak|ridge|arc)\d+$/.test(key)
        ? profileIndex.get(key.slice(-4))
        : undefined;
      const detail = node.userData.fine;
      const target = mat.userData.subject;
      const selected = target && key === target.objectKey;
      if (
        !spans &&
        !node.userData.footings &&
        !water &&
        !slope &&
        !mountain &&
        !vapor &&
        !detail &&
        !selected
      )
        continue;
      const offset = node.userData.motionOffset || 0;
      const limits = new Set([0, count]);
      const copse = node.userData.copse;
      if (copse) {
        limits.add(copse[0]);
        limits.add(copse[1]);
      }
      const shoulder = node.userData.shoulder;
      if (shoulder) {
        limits.add(shoulder[0]);
        limits.add(shoulder[1]);
      }
      const frame = node.userData.timberFrame;
      if (frame) {
        limits.add(frame[0]);
        limits.add(frame[1]);
      }
      const support = node.userData.footings;
      if (support) {
        limits.add(support[0]);
        limits.add(support[1]);
      }
      const rim = node.userData.rim;
      if (rim) {
        limits.add(rim[0]);
        limits.add(rim[1]);
      }
      const front = node.userData.frontCount || 0;
      if (front && front < count) limits.add(front);
      if (node.userData.rockStart) limits.add(node.userData.rockStart);
      if (node.userData.rockBed) {
        limits.add(node.userData.rockBed);
        limits.add(node.userData.ridgeEnd);
        limits.add(node.userData.grove);
      }
      if (selected)
        for (const mark of [target.itemStart, target.itemEnd])
          if (mark > offset && mark < offset + count) limits.add(mark - offset);
      for (const [a, b] of spans || []) {
        if (a > offset && a < offset + count) limits.add(a - offset);
        if (b > offset && b < offset + count) limits.add(b - offset);
      }
      const edges = [...limits].sort((a, b) => a - b);
      for (let i = 0; i < edges.length - 1; i++) {
        const lo = edges[i],
          hi = edges[i + 1];
        let id = water
          ? 1
          : slope
            ? 65535
            : mountain
              ? layer === undefined
                ? 65534
                : 64000 + layer
              : vapor
                ? 65533
                : 0;
        if (rim && lo >= rim[0] && lo < rim[1]) id += 384;
        let source = lo + offset;
        for (const [a, b, n, parent] of spans || [])
          if (lo + offset >= a && lo + offset < b) {
            id = n;
            if (parent !== undefined) source = parent;
          }
        // Static architecture and its new support must attenuate together.
        if (!id && support)
          id = lo >= support[0] && lo < support[1] ? 65535 : 65530;
        // Preserve painted timber above the continuous rock support.
        if (frame && lo >= frame[0] && lo < frame[1]) id = 65530;
        if (shoulder && lo >= shoulder[0] && lo < shoulder[1]) id = 65529;
        if (detail) id = 65536 + node.userData.actor;
        if (key.startsWith("join")) id += 262144;
        if (lo < front) id += 4194304;
        if (node.userData.rockStart)
          id += lo >= node.userData.rockStart ? 524288 : 1048576;
        if (lo >= node.userData.rockBed)
          id = 64000 + layer + (lo >= node.userData.grove ? 256 : 128);
        if (lo >= node.userData.rockBed && lo < node.userData.ridgeEnd)
          id += 2097152;
        if (
          (selected && source >= target.itemStart && source < target.itemEnd) ||
          (detail && target && key === "ink-" + target.objectId)
        )
          id += 131072;
        // The bank's extra trees sway with the summit trees. Appending
        // after the rock tips must not give them the endStroke flag.
        if (copse && lo >= copse[0] && lo < copse[1]) id = 65528;
        const stop = base + hi;
        if (id && !slope && !mountain && !vapor) batch++;
        for (let p = base + lo; p < stop; p = (p & ~63) + 64) {
          let start = (p >> 6) * 4,
            j = start;
          if ((p & 63) !== 0) {
            while (j < start + 4 && table[j]) j++;
            if (j === start + 4) throw Error("Too many motion intervals");
          }
          table[j] = (id << 8) + (p & 63) + 1;
        }
      }
    }
    index.needsUpdate = true;
    revision++;
  };
  return {
    gain: phase,
    status: () => ({
      time: clock.value,
      gain: phase.value,
      ranges: batch,
      revision,
    }),
  };
}
