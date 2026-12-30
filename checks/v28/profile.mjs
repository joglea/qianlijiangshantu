import fs from "node:fs";
import { chromium } from "playwright";
const label = process.argv[2] || "after";
const b = await chromium.launch({
  channel: "chromium",
  args: [
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-renderer-backgrounding",
  ],
});
try {
  let p = await b.newPage({
    viewport: { width: 1200, height: 780 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => console.log(e.message.slice(0, 300)));
  p.on("console", (e) => {
    if (e.type() === "error") console.error(e.text().slice(0, 250));
  });
  await p.goto("http://127.0.0.1:4190/?review&item=M-0906&angle=back");
  let wait = () =>
    p.waitForFunction(
      () =>
        window.review &&
        !review().missing &&
        !review().finePending &&
        !review().rockPending,
      null,
      { timeout: 60000 },
    );
  await wait();
  await p.keyboard.press("h");
  await p.mouse.move(600, 390);
  for (let j = 0; j < 8; j++) {
    await p.mouse.wheel(0, -155);
    await p.evaluate(() => new Promise(requestAnimationFrame));
  }
  await wait();
  await p.waitForTimeout(480);
  await p.mouse.down();
  const stages = await p.evaluate(async () => {
    const el = document.querySelector("#land"),
      gl = el.getContext("webgl2"),
      ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const next = async () => {
        const f = review().frames;
        do await new Promise(requestAnimationFrame);
        while (review().frames === f);
      },
      stats = [],
      queries = [];
    let x = 600;
    const draw = gl.drawElementsInstanced.bind(gl);
    gl.drawElementsInstanced = function (...args) {
      const q = ext && gl.createQuery();
      if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      draw(...args);
      if (q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        queries.push([stats.length, q]);
      }
    };
    for (let i = -10; i < 40; i++) {
      el.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          buttons: 1,
          bubbles: true,
          clientX: (x += i % 20 < 10 ? 22 : -22),
          clientY: 390,
        }),
      );
      let t = performance.now();
      await next();
      const r = review();
      stats.push({
        i,
        t: +(performance.now() - t).toFixed(1),
        yaw: Math.round(r.yaw * 57.296),
        span: r.span,
        r: r.radius,
        eye: r.eye.map(Math.round),
        ...r.orbitOrder,
        passes: r.orbitOrder.gpu,
        models: r.display.length,
        capacity: r.sortCapacity,
        frames: r.frames,
        gpu: [],
      });
    }
    gl.drawElementsInstanced = draw;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    for (let [i, q] of queries)
      if (stats[i] && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))
        stats[i].gpu.push(
          +(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).toFixed(1),
        );
    return stats;
  });
  fs.writeFileSync(
    "checks/v28/" + label + "-profile.json",
    JSON.stringify(stages),
  );
  console.log(
    stages
      .slice(10)
      .sort((a, b) => b.t - a.t)
      .slice(0, 6)
      .map((x) => [x.i, x.yaw, x.eye, x.t, x.ms, x.chipMs, x.gpu]),
  );
} finally {
  await b.close();
}
