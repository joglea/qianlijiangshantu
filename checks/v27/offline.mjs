import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const file = "checks/v27/验收报告.html";
const b = await chromium.launch({
  channel: "chromium",
  args: ["--disable-gpu"],
});
try {
  const p = await b.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL(file).href);
  for (let w of [1240, 390]) {
    await p.setViewportSize({ width: w, height: 900 });
    const t = await p.evaluate(async () => {
      const urls = new Set(),
        sel = document.querySelector("#choice");
      for (let i = 0; i < 24; i++) {
        sel.selectedIndex = i;
        sel.onchange();
        await Promise.all(
          [...document.images].map(async (x) => {
            await x.decode();
            if (x.naturalWidth !== 320 || x.naturalHeight !== 240)
              throw Error("crop");
            urls.add(x.src);
          }),
        );
      }
      sel.selectedIndex = 1;
      sel.onchange();
      document.getElementById("enlarge").click();
      document.getElementById("enlarge").click();
      return [
        sel.options.length,
        document.querySelectorAll("details tr").length - 1,
        document.documentElement.scrollWidth,
        document.getElementById("values").textContent,
      ];
    });
    console.log(w, t);
    assert.equal(t[0], 24);
    assert.equal(t[1], 128);
    assert.equal(t[2], w);
    if (w === 1240) await p.screenshot({ path: "checks/v27/preview.png" });
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
