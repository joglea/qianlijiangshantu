import assert from "node:assert/strict";
import fs from "node:fs";
export async function checkScroll(
  p,
  { capture, click, state, select, frame, dir },
) {
  const entries = await p.evaluate(() => peakIds);
  const { houses, spots, rootCount } = await p.evaluate(
    () => inspectScroll()[0],
  );
  assert.equal(houses.length, 172);
  assert(rootCount > 2200);
  assert.equal(entries.length, 128);
  assert.equal(Object.keys(spots).filter((x) => x.startsWith("B-")).length, 58);
  assert.equal(Object.keys(spots).filter((x) => x.startsWith("Q-")).length, 8);
  const anchors = await p.evaluate(() =>
    [
      [0.67, 0.226],
      [0.558, 0.482],
      [0.496, 0.71],
    ].map(([x, y]) => probe(x, y)),
  );
  const tilt = (await state()).tilt;
  const trail = await p.evaluate(
    async ({ anchors, tilt }) => {
      const arr = [];
      for (let yaw = 0; yaw <= 360; yaw++) {
        frame(yaw, tilt, 696);
        const { size } = review();
        const samples =
          yaw <= 6 || yaw >= 354 ? anchors.map((o) => observe(o.point)) : [];
        arr.push({ yaw, size, samples });
        if (yaw % 25 === 0) await new Promise(requestAnimationFrame);
      }
      return arr;
    },
    { anchors, tilt },
  );
  assert(trail.every((o) => o.size[0] === 1440 && o.size[1] === 900));
  const deltas = anchors.map((o, i) =>
    Math.max(
      ...trail
        .filter((o) => o.samples.length)
        .flatMap(({ samples }) =>
          samples[i].rgb.map((v, j) =>
            Math.abs(v - trail[0].samples[i].rgb[j]),
          ),
        ),
    ),
  );
  console.log({ anchors, deltas, trees: rootCount, houses: houses.length });
  fs.writeFileSync(
    dir + "orbit.json",
    JSON.stringify({ anchors, deltas, trail }, null, 2),
  );
  for (let yaw of [
    1, 3, 6, 15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 345,
    354, 357, 359,
  ]) {
    await p.evaluate(
      ([yaw, tilt]) => window.frame(yaw, tilt, 696),
      [yaw, tilt],
    );
    await capture("turn" + yaw);
  }
  await click("reset");
  await click("goto");
  await p.locator('[data-group="peaks"]').click();
  assert.equal(await p.locator("#destinations button").count(), 128);
  await capture("list", true);
  await click("closeList");
  await select("M-0803");
  await click("solo");
  await frame();
  assert((await state()).isolated);
  await capture("solo", true);
  await click("compare");
  await click("exit");
  assert((await state()).isolated);
  await click("solo");
  assert(!(await state()).isolated);
  await p.locator("#panScroll").fill("8100");
  await frame();
  assert((await state()).target[0] > 7400);
  for (let i = 1; i <= 12; i++) {
    await select("part" + i);
    await capture("part" + i);
    await click("compare");
    await p.locator("#split").fill("1000");
    await capture("plate" + i, true);
    await click("exit");
  }
  for (let id of ["all", "B-0201", "Q-0401", "H-0110", "Q-1201"]) {
    await select(id);
    await capture(id);
  }
  await click("reset");
  await frame();
}
