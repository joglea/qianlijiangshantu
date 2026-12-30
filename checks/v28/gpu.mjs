// Validate the device pass itself, including partial quads, texture row
// boundaries, equal depths, a new camera direction and result reuse.
import { build } from "esbuild";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const code = `import * as T from "three";
import {gpuRanks} from "./gpu-ranks.js";
const renderer=new T.WebGLRenderer();
const draw=gpuRanks(renderer), cam=new T.PerspectiveCamera();
let target;
const bind=renderer.setRenderTarget.bind(renderer);
renderer.setRenderTarget=(t)=>{if(t)target=t;bind(t)};
const n=20480;
const points=new Float32Array(n*4);
const list=new Uint32Array(32768);
for(let i=0;i<n;i++){
  points[i*4+2]=-(Math.imul(i,1597)%8191);
  points[i*4]=Math.imul(i,193)%903;
  list[i]=n-1-i;
}
const records=new T.DataArrayTexture(new Uint32Array(points.buffer),2048,10,1);
const ranks=new T.DataTexture(list,4096,2,T.RGBAIntegerFormat,T.UnsignedIntType);
for(const t of [records,ranks]){
  t.type=T.UnsignedIntType;t.format=T.RGBAIntegerFormat;
  t.internalFormat="RGBA32UI";t.needsUpdate=true;
}
const spark={display:{getTextures:()=>[records]},orderingTexture:ranks};
const stats={updates:0};
let checks=0;
for(const count of [n,16385,16386,16387,4]){
 for(let axis of [2,0]){
  cam.lookAt(axis===2?new T.Vector3(0,0,-1):new T.Vector3(1,0,0));
  cam.updateMatrixWorld();
  stats.count=count;stats.updates++;
  draw(cam,spark,stats);draw(cam,spark,stats);
  const out=new Uint32Array(32768);
  renderer.readRenderTargetPixels(target,0,0,4096,2,out);
  const d=(i)=>points[i*4+axis]*(axis===2?-1:1);
  for(let i=0;i<count;i+=4){
   const order=[...list.slice(i,Math.min(i+4,count))].sort((a,b)=>d(b)-d(a)||a-b);
   for(let j=0;j<order.length;j++){
    if(out[i+j]!==order[j])throw Error("Rank "+(i+j));
    checks++;
   }
  }
 }
}
window.result={checks,passes:stats.gpu};
`;
const bundle = await build({
  stdin: { contents: code, resolveDir: process.cwd() },
  bundle: true,
  platform: "browser",
  write: false,
});
const b = await chromium.launch({
  channel: "chromium",
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
try {
  const p = await b.newPage();
  p.on("console", (e) => {
    if (e.type() === "error") console.error(e.text().slice(0, 520));
  });
  await p.evaluate(bundle.outputFiles[0].text);
  const result = await p.evaluate(() => window.result);
  console.log(result);
  assert.deepEqual(result, { checks: 139284, passes: 10 });
} finally {
  await b.close();
}
