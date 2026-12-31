// Independent checks of the delivered views, including the first visible
// frames in each window. Never combine different builds into one distribution.
import fs from "node:fs";
import assert from "node:assert/strict";
import { timing } from "../v37/pressure.mjs";
const root = process.env.QIANLI_CHECK_DIR || "checks/v39/";
const read = (name) => JSON.parse(fs.readFileSync(root + name + ".json"));
const values = (a) => {
  const s = a.toSorted((a, b) => a - b);
  assert(s.length && s.every((x) => Number.isFinite(x) && x > 0));
  const average = s.reduce((r, x) => r + x, 0) / s.length;
  return {
    n: s.length,
    mean: +average.toFixed(1),
    median: s[Math.floor(0.5 * s.length)],
    p95: s[Math.ceil(0.95 * s.length) - 1],
    max: s.at(-1),
    over: s.filter((x) => x >= 100).length,
  };
};
const quick = process.argv.includes("--profiles");
const tracing = [],
  benchmark = {};
const groups = {
  control: ["controlA", "controlB", "controlC"],
  waterOnly: ["sendA", "sendB", "sendC"],
  ridge: ["ridgeA", "ridgeB", "ridgeC"],
  queued: ["pipefallA", "pipefallB", "pipefallC"],
  two: ["sliceA", "sliceB", "sliceC"],
  delivered: ["segmentsA", "segmentsB", "segmentsC"],
};
for (const [group, tags] of Object.entries(groups)) {
  const runs = tags.map((t) => read(t + "/trace")["0801"]);
  let allWater = [],
    early = [],
    live = [],
    warm = [],
    main = [];
  runs.forEach((r, i) => {
    assert.deepEqual(
      [r.w, r.h, r.warmup.length, r.rows.length, r.load.length],
      [1560, 1014, 10, 60, 9],
    );
    assert(
      r.continuousWater &&
        r.concurrent >= 12 &&
        r.waterOrder.length >= r.water.length,
    );
    assert(r.waterOrder.every((t) => t[3] <= 2));
    const anchor = r.load[1][1],
      end = r.warmup.at(-1).at;
    assert(r.load.at(-1)[1] > r.rows[0].at);
    const record = (page, stage, t, dt, idx) => {
      tracing.push([group, tags[i], page, stage, idx, +t.toFixed(2), dt]);
    };
    for (const [i, f] of r.warmup.entries()) {
      warm.push(f.dt);
      record("M-0801", "warmup", f.at - anchor, f.dt, i);
    }
    for (const [i, f] of r.rows.entries()) {
      assert(f.active && f.dt > 0);
      main.push(f.dt);
      record("M-0801", "rotation", f.at - anchor, f.dt, i);
    }
    // Include the interval straddling the end of warm-up. Clock origins
    // can differ by the few ms for a Playwright evaluate round trip.
    for (let j = 1; j < r.water.length; j++) {
      const dt = +(r.water[j] - r.water[j - 1]).toFixed(2);
      const startup = r.water[j - 1] + anchor < end;
      if (startup) early.push(dt);
      else live.push(dt);
      allWater.push(dt);
      record("V-0802", startup ? "warmup" : "live", r.water[j], dt, j);
    }
  });
  const b = timing(runs);
  const startupPeaks = runs.map((r) =>
    Math.max(
      ...r.water
        .slice(1)
        .filter((t, j) => r.water[j] + r.load[1][1] < r.warmup.at(-1).at)
        .map((t, j) => +(t - r.water[j]).toFixed(2)),
    ),
  );
  assert.equal(Math.max(...startupPeaks), Math.max(...early));
  benchmark[group] = {
    main: values(main),
    warm: values(warm),
    water: values(allWater),
    early: values(early),
    startupPeaks,
    live: values(live),
    peaks: runs.map((r) =>
      Math.max(...r.water.slice(1).map((f, i) => +(f - r.water[i]).toFixed(2))),
    ),
    concurrent: b.draws,
  };
  assert.equal(benchmark[group].water.max, b.water.max);
}
const flight = [],
  results = {};
const paths = {
  control: ["oldRoute", "oldA", "oldB"],
  delivered: ["mountain", "fastA", "fastB", "resurvey"],
};
for (const [group, names] of Object.entries(paths)) {
  const intervals = [],
    runs = [];
  for (const name of names) {
    const d = read(name + "-rapid");
    assert(d.water && d.passed && d.delay === 350 && !d.errors.length);
    const { rows, stats, drawTimes } = d.tests.find(
      (t) => t.stats.start === 10150,
    );
    assert(
      stats.travel > 1100 &&
        stats.settled &&
        stats.gaps === 0 &&
        stats.displayGaps === 0,
    );
    assert(
      rows.every(
        (v) =>
          v.order.depth <= 2 &&
          v.order.width === 1560 &&
          v.order.height === 1014,
      ),
    );
    // The sampler may see idle callbacks before the first submitted draw.
    const submitted = rows
      .filter((r, i) => !i || r.frames !== rows[i - 1].frames)
      .slice(-stats.draws);
    const times = submitted.map(
      (r, i) => +(r.t - (submitted[i - 1]?.t || 0)).toFixed(2),
    );
    assert.equal(times.length, drawTimes.length);
    assert(Math.abs(Math.max(...times) - drawTimes.at(-1)) < 0.05);
    submitted.forEach((r, i) =>
      flight.push([
        group,
        name,
        i,
        +r.t.toFixed(1),
        times[i],
        +r.eye[0].toFixed(1),
        r.splats,
        r.submitted ?? "",
        Number(r.grid),
        r.order.depth,
        +r.order.age.toFixed(1),
      ]),
    );
    intervals.push(...times);
    runs.push({
      name,
      ...values(times),
      first: Math.max(...times.filter((_, i) => submitted[i].t <= 500)),
      gaps: stats.displayGaps,
      ms: stats.ms,
      values: times,
    });
  }
  results[group] = { ...values(intervals), runs };
}
const csv = (name, caption, body) =>
  fs.writeFileSync(
    root + name + ".csv",
    "\uFEFF" +
      caption +
      "\r\n" +
      body.map((r) => r.join(",")).join("\r\n") +
      "\r\n",
  );
csv("双窗口逐帧", "group,test,window,phase,index,endMs,intervalMs", tracing);
csv(
  "反向飞行逐帧",
  "group,test,index,endMs,intervalMs,x,splats,gridRecords,gridActive,queueDepth,fenceAgeMs",
  flight,
);
const result = { benchmark, results };
console.log(JSON.stringify(result, (k, v) => (k === "values" ? undefined : v)));
if (!quick) {
  const trajectory = [],
    completed = [];
  for (const tag of ["mountain", "falls", "resurvey", "forensic"]) {
    const r = read(tag + "-rapid");
    assert(r.passed && !r.errors.length && r.water && r.delay === 350);
    for (const { rows, stats } of r.tests) {
      const { start, draws, displayGaps, drawP95, drawWorst } = stats;
      assert(
        stats.settled &&
          !stats.missing.length &&
          !stats.gaps &&
          stats.travel > 1100,
      );
      completed.push({ start, draws, displayGaps, drawP95, drawWorst });
      let changes = 0;
      for (const [i, row] of rows.entries()) {
        const active = row.request.filter((t) => t.startsWith("peak"));
        const pending = active.filter((t) => !row.display.includes(t));
        const missing = pending.filter(
          (t) => !row.display.includes("ridge" + t.slice(4)),
        );
        if (pending.length) changes++;
        assert.equal(missing.length, 0);
        assert(
          row.order.width === 1560 &&
            row.order.height === 1014 &&
            row.order.depth <= 2,
        );
        trajectory.push([
          tag,
          start,
          i,
          row.frames,
          +row.t.toFixed(2),
          +row.eye[0].toFixed(1),
          row.order.depth,
          active.join("|"),
          pending.join("|"),
          row.display.includes("peak0811")
            ? "full"
            : row.display.includes("ridge0811")
              ? "ridge"
              : "",
          Number(active.includes("peak0811")),
        ]);
      }
      assert.equal(changes, displayGaps);
    }
  }
  assert.equal(completed.length, 8);
  assert(completed.every((t) => t.displayGaps === 0));
  csv(
    "四条航线模型记录",
    "run,start,sample,draw,endMs,x,queueDepth,requiredPeaks,pendingDetail,M0811,requiresM0811",
    trajectory,
  );
  result.routes = completed;
  const ridge = read("shoulder");
  assert(
    ridge.length === 5 &&
      ridge.every(
        (k) =>
          k.counts > 0 &&
          k.segments > 0 &&
          k.hits > 0 &&
          k.mae < 0.05 &&
          k.max < 16,
      ),
  );
  result.ridge = ridge;
}
if (!quick) {
  const s = read("summary"),
    tests = read("final/full"),
    water = read("flow"),
    old = read("../v38/final/full");
  assert(
    tests.passed &&
      s.summits.passed &&
      s.peaks === 128 &&
      s.flow === 11 &&
      water.passed,
  );
  assert(!s.play.errors.length && !s.play.external.length);
  assert(
    s.moving.reduce((n, r) => n + r.frames, 0) === 137 &&
      s.moving.every((t) => !t.weak && t.low > 0.98),
  );
  const arms = ["front", "side", "back", "brush", 4, 9, 13];
  let min = 1;
  for (const [id, views] of Object.entries(tests.records)) {
    assert.deepEqual(views.front, old.records[id].front);
    for (const k of arms) {
      const t = old.records[id][k];
      assert(t.w === views[k].w && t.h === views[k].h);
      min = Math.min(min, views[k].edge / t.edge);
    }
  }
  assert(min > 0.995);
  const confirmed = read("active/metrics")["0801"];
  assert(
    confirmed.w === 1560 && confirmed.h === 1014 && confirmed.frames === 50,
  );
  result.beforeRidge = s.rotation["0801"];
  s.rotation["0801"] = confirmed.interval.slice(0, 3);
  const pairs = read("flight-parity"),
    m = read("parity"),
    w = read("visibility"),
    c = read("colours"),
    reset = Object.values(water.views);
  assert.equal(reset.length, 11);
  assert(reset.every((x) => x.reset.mean === 0 && x.replay.mean === 0));
  assert(
    pairs.output.length === 20 &&
      pairs.output.filter((r) => r.grid).length === 12 &&
      pairs.output.every(
        (r) =>
          r.resident > 100000 &&
          (!r.grid ||
            (r.grid.checked > 100000 &&
              r.grid.missed === 0 &&
              r.grid.covered > 0 &&
              r.grid.covered <= r.count)),
      ) &&
      !pairs.errors.length &&
      pairs.output.every(
        (r) =>
          r.edge > 0.998 &&
          r.edge < 1.002 &&
          r.same &&
          r.max < 12 &&
          r.mean < 0.015,
      ),
  );
  assert(
    w.length === 33 &&
      new Set(w.map((r) => r.id)).size === 11 &&
      w.every((v) => v.masked < 0.05 && v.peak < 16),
  );
  assert(m.length === 15 && m.every((v) => v.mae < 0.05 && v.max < 16));
  assert(c.n === 35 && c.maxShift < 1 && c.worst.mae < 2);
  const contact = read("review/report");
  assert(contact.front < 0.45 && contact.joint[1].mean < contact.joint[0].mean);
  assert(
    Object.values(contact.close).every(
      (r) => r.now.lit <= r.old.lit && r.now.sum < r.old.sum && r.ratio > 0.98,
    ),
  );
  Object.assign(result, {
    min,
    contact,
    summary: s,
    reset: reset.map((t) => t.reset.mean),
    colour: c,
    flight: pairs.output,
    water: w,
    orbit: m,
  });
}
fs.writeFileSync(
  root + (quick ? "performance" : "verified") + ".json",
  JSON.stringify(result, null, 2),
);
