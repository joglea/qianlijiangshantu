// Read the flight render target twice at the very same camera, Spark
// display and animation time. No timing measurements during readback.
import { build } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const root = process.env.QIANLI_CHECK_DIR || "checks/v39/";
const bundle = root + "pairedGrid";
await build({
  build: { copyPublicDir: false, outDir: bundle },
  logLevel: "warn",
  plugins: [
    {
      name: "audit-flight-pass",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith("/view-order.js")) {
          const mark =
            "visibleBins(grid, node.position.toArray(), view, bound, append);";
          assert(source.includes(mark));
          return source
            .replace(
              "bin.fill(0);",
              `
          const audit=window.requestPair && cam.userData.freeFlight;
          if(audit) window.visibility={checked:0,covered:0,missed:0};
          bin.fill(0);`,
            )
            .replace(
              mark,
              `
          if(!audit){${mark}}else{
            // Check the actual packed centres individually, independent of
            // the grid spheres. Include the full movement allowance on
            // each plane. Only the readback build pays for this work.
            const selected=new Uint8Array(addresses.length);
            visibleBins(grid,node.position.toArray(),view,bound,(l,r)=>{
              selected.fill(1,l,r);append(l,r);
            });
            const m=window.visibility;
            m.checked+=addresses.length;
            const padX=bound*Math.hypot(1,kx),padY=bound*Math.hypot(1,ky);
            for(let i=0;i<addresses.length;i++){
              const x=xyz[i*3]+ox,y=xyz[i*3+1]+oy,z=xyz[i*3+2]+oz;
              const depth=-(x*e[8]+y*e[9]+z*e[10]);
              if(depth+bound>0 &&
                Math.abs(x*e[0]+y*e[1]+z*e[2])<=depth*kx+padX &&
                Math.abs(x*e[4]+y*e[5]+z*e[6])<=depth*ky+padY){
                  ++m.covered;
                  if(!selected[i])++m.missed;
              }
            }
          }`,
            );
        }
        if (!id.endsWith("/renderer.js")) return;
        const mark = "coverage.render(scene, camera);";
        assert(source.includes(mark));
        return source.replace(
          mark,
          mark +
            `
 if(window.requestPair && monitorFlight && sprint){
    const w=layer.width,h=layer.height;
    const read=()=>{
      const pix=new Uint8Array(w*h*4);
      // Spark's asynchronous readback can have a pack buffer bound.
      // Typed-array readPixels requires an unbound pack target.
      const gl=r.getContext(),pbo=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      try {
        r.readRenderTargetPixels(layer,0,0,w,h,pix);
        const err=gl.getError();
        if(err)throw Error('read failed '+err);
      } finally {
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pbo);
      }
      return pix;
    };
    const active=read(), count=spark.geometry.instanceCount;
    const route=camera.userData.route;
    camera.userData.freeFlight=false;
    camera.userData.route=false;
    spark.autoUpdate=false;
    coverage.render(scene,camera);
    camera.userData.route=route;
    camera.userData.freeFlight=true;
    const plain=read();
    let max=0,sum=0,edge=0,original=0, changed=0;
    for(let i=0;i<active.length;i++){
      const d=Math.abs(plain[i]-active[i]);
      sum+=d; max=Math.max(d,max); changed+=d>0;
      if(i>4 && i%4===1){
        edge+=Math.abs(active[i]-active[i-4]);
        original+=Math.abs(plain[i]-plain[i-4]);
      }
    }
    window.requestPair=false;
    window.paired={w,h,count,resident:spark.display.numSplats,grid:local.stats.active?window.visibility:null,same:count===spark.geometry.instanceCount,mean:sum/active.length,max,changed,edge:edge/original,x:camera.position.x};
 }`,
        );
      },
    },
  ],
});
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
const output = [],
  errors = [];
try {
  for (const target of [
    [10150, 126, 184, 64, 180, 19],
    [9690, 126, 184, 64, 180, 19],
    [5150, 157, -202, 87, 0, 17],
    [5440, 52, 308, 146, 0, 17],
    [9610, 97, 230, 164, 0, 20],
  ]) {
    const p = await b.newPage({
      viewport: { width: 1200, height: 780 },
      reducedMotion: "reduce",
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 180));
    });
    await p.route(/\/assets\/[\w.-]+\.(js|css)$|\/\?review/, (r) => {
      const path = new URL(r.request().url()).pathname;
      return r.fulfill({
        path: bundle + (path === "/" ? "/index.html" : path),
      });
    });
    await p.goto("http://127.0.0.1:4190/?review&focus=peak");
    await p.waitForFunction(
      () => window.review && !review().missing && !review().finePending,
      null,
      { timeout: 60000 },
    );
    await p.evaluate((t) => aim(t), target);
    for (let key of ["f", "m", "h"]) await p.keyboard.press(key);
    await p.waitForFunction(
      (x) =>
        review().mode === "fly" &&
        Math.abs(review().eye[0] - x) < 1 &&
        !review().missing &&
        !review().finePending,
      target[0],
      { timeout: 55000 },
    );
    await p.waitForTimeout(1100);
    const pairs = await p.evaluate(async () => {
      const result = [];
      const send = (type, key) =>
        window.dispatchEvent(
          new KeyboardEvent(type, { key, bubbles: true, shiftKey: true }),
        );
      send("keydown", "Shift");
      send("keydown", "d");
      for (let i = 0; i < 4; i++) {
        window.requestPair = true;
        const t = performance.now();
        while (window.requestPair) {
          await new Promise(requestAnimationFrame);
          if (performance.now() - t > 7000) throw Error("no sprint sample");
        }
        result.push(window.paired);
      }
      send("keyup", "d");
      send("keyup", "Shift");
      return result;
    });
    console.log(
      target[0],
      pairs.map((t) => [
        Math.round(t.x),
        +t.mean.toFixed(5),
        t.max,
        +t.edge.toFixed(5),
        t.changed,
      ]),
    );
    output.push(...pairs);
    await p.close();
  }
  assert.deepEqual(errors, []);
  assert.equal(output.length, 20);
  assert(output.some((t) => t.changed > 0));
  assert.equal(output.filter((t) => t.grid).length, 12);
  assert(
    output.every(
      (t) =>
        t.resident > 100000 &&
        (t.grid
          ? t.grid.checked > 100000 &&
            t.grid.missed === 0 &&
            t.grid.covered > 0 &&
            t.grid.covered <= t.count
          : t.count > 100000) &&
        t.same &&
        t.w === 1560 &&
        t.h === 1014 &&
        t.edge > 0.998 &&
        t.edge < 1.002 &&
        t.mean < 0.015 &&
        t.max < 12,
    ),
  );
} finally {
  fs.writeFileSync(
    root + "flight-parity.json",
    JSON.stringify({ output, errors }, null, 2),
  );
  await b.close();
}
