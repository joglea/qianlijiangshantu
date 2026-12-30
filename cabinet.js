// The single-object viewer consumes a range of the same file as the main scene.
import * as T from "three";
import { makeRenderer } from "./renderer";
import { Closeup } from "./closeup";
import { read } from "./atlas";
export function cabinet(canvas) {
  const { scene, spark, resize, setup, draw, rocks } = makeRenderer(canvas);
  const fine = new Closeup(scene);
  let mesh,
    active = false,
    frame,
    seq = 0,
    last = 0,
    spin = false,
    base,
    fit,
    aspect = 1;
  const pose = {
    target: new T.Vector3(),
    yaw: 0,
    tilt: 0,
    span: 100,
    radius: 235,
  };
  const state = { raw: false, cover: false, time: 0, isolated: true };
  let chosen = "front";
  function reset() {
    if (!base) return;
    pose.target.set(...base.center);
    const [x, y, z] = base.size;
    const longest = Math.max(x, y, z);
    fit =
      Math.max(
        y * 1.2 + longest * 0.28,
        Math.hypot(x, z) / aspect,
        longest * 0.57,
        1.2,
      ) * 1.37;
    pose.span = fit;
    pose.yaw = sideView || z > x * 1.2 ? 1.03 : 0.41;
    pose.tilt = 0.28;
    if (base.crest) setView("front");
  }
  // The longest ridges can run almost straight into the camera. When
  // zooming along them, tighten the lens instead of entering the terrain.
  function distanceFor(span) {
    if (!base) return span * 2.7;
    if (!base.crest)
      return Math.max(span * 2.7, 0.82 * Math.hypot(...base.size));
    const diagonal = Math.hypot(...base.size);
    const normal = Math.max(span * 2.7, 1.28 * diagonal);
    if (pose.canonical || !fit || span >= fit * 0.72) return normal;
    // The nearest plane of the oriented viewing volume is much less
    // conservative than the full diagonal for a long ridge. Keep a guard
    // for brush ends, foliage and the displacement in the strata shader.
    const ct = Math.cos(pose.tilt);
    const axis = [
      ct * Math.sin(pose.yaw),
      Math.sin(pose.tilt),
      ct * Math.cos(pose.yaw),
    ];
    const target = pose.target.toArray();
    let front = 0;
    for (let k = 0; k < 3; k++)
      front +=
        (base.center[k] - target[k]) * axis[k] +
        0.5 * base.size[k] * Math.abs(axis[k]);
    const closest = Math.max(span * 2.7, front + diagonal * 0.12 + 3);
    const mix = 1 - T.MathUtils.smoothstep(span / fit, 0.06, 0.72);
    return T.MathUtils.lerp(normal, Math.min(normal, closest), mix);
  }
  function setView(direction) {
    if (!base) return;
    if (!base.crest) {
      chosen = direction;
      const [w, h, d] = base.size;
      pose.yaw =
        direction === "back"
          ? Math.PI
          : direction === "side"
            ? Math.PI * 0.5
            : 0;
      pose.tilt = direction === "front" ? Math.asin(0.405) : 0.26;
      pose.canonical = direction === "front";
      pose.target.set(...base.center);
      const side = direction === "side";
      fit = Math.max(
        ((side ? d : w) * 1.22) / aspect,
        h * 1.18 + (side ? w : d) * 0.44,
        1.4,
      );
      if (canvas.clientHeight < 480 || canvas.clientWidth < 610) {
        fit *= 1.41;
        pose.target.y -= fit * 0.044;
      }
      pose.span = fit;
      return;
    }
    chosen = direction;
    const [w, h, d] = base.size;
    if (base.craft && ["foot", "brush", "macro", "crest"].includes(direction)) {
      const [x, y, z] = base.crest;
      pose.canonical = false;
      pose.yaw = Math.PI;
      pose.tilt = 0.46;
      if (direction === "foot") {
        const [a, b, c, span] = base.craft.foot;
        pose.target.set(a, b, c);
        fit = span;
      } else if (direction === "crest") {
        pose.target.set(x, y - 0.047 * h, z);
        pose.yaw = 2.75;
        pose.tilt = 0.28;
        fit = Math.max(12, h * 0.43, w * 0.095);
      } else {
        pose.target.set(
          x * 0.6 + 0.4 * base.center[0],
          y - h * 0.327,
          z - 0.183 * d,
        );
        pose.yaw = 2.95;
        pose.tilt = 0.49;
        fit = Math.max(14, h * 0.375, w * 0.113);
      }
      pose.span = fit *= Math.max(1, 0.88 / aspect);
      // Keep the brush preset's zoom limits and pan anchor. Resizing
      // and deep links must reproduce the same nine zoom-in steps.
      if (direction === "macro") pose.span = fit * 0.8 ** 9;
      return;
    }
    const side = direction === "side" || direction === "left";
    const presets = {
      front: [0, Math.asin(0.405)],
      side: [Math.PI / 2, 0.27],
      low: [Math.PI / 2, 0.049],
      left: [-Math.PI / 2, 0.27],
      oblique: [Math.PI * 0.73, 0.36],
      back: [Math.PI, 0.39],
      above: [-Math.PI * 0.75, 1.08],
    };
    [pose.yaw, pose.tilt] = presets[direction] || presets.front;
    pose.canonical = direction === "front";
    pose.target.set(...base.center);
    // Fit the projected body, keeping the controls off the toe of each ridge.
    fit =
      (side ? 1.4 : 1.33) *
      Math.max((side ? d : w) / aspect, h * 0.99 + (side ? w : d) * 0.23);
    pose.span = fit;
    const sample = mesh?.userData.samples;
    if (!sample) return;
    const ct = Math.cos(pose.tilt),
      st = Math.sin(pose.tilt),
      sy = Math.sin(pose.yaw),
      cy = Math.cos(pose.yaw);
    const right = new T.Vector3(cy, 0, -sy),
      up = new T.Vector3(-st * sy, ct, -st * cy);
    const forward = new T.Vector3(ct * sy, st, ct * cy),
      p = new T.Vector3();
    const narrow =
      !canvas.hasAttribute("data-uncovered") &&
      (canvas.clientHeight < 450 || canvas.clientWidth < 675);
    const top = narrow ? 0.17 : 0.145,
      below = narrow ? 0.295 : 0.145;
    for (let pass = 0; pass < 3; pass++) {
      let xmin = Infinity,
        xmax = -Infinity,
        ymin = Infinity,
        ymax = -Infinity;
      const dist = distanceFor(fit);
      for (let i = 0; i < sample.length; i += 3) {
        p.fromArray(sample, i).sub(pose.target);
        const k = pose.canonical
          ? 1
          : dist / Math.max(dist * 0.5, dist - p.dot(forward));
        const x = p.dot(right) * k,
          y = p.dot(up) * k;
        xmin = Math.min(x, xmin);
        xmax = Math.max(x, xmax);
        ymin = Math.min(y, ymin);
        ymax = Math.max(y, ymax);
      }
      fit =
        1.038 *
        Math.max(
          (xmax - xmin) / (0.82 * aspect),
          (ymax - ymin) / (1 - top - below),
        );
      pose.target
        .addScaledVector(right, (xmax + xmin) * 0.5)
        .addScaledVector(up, (ymin + ymax) * 0.5 + (top - below) * fit * 0.5);
    }
    pose.span = fit;
  }
  let sideView = false,
    explicitView = false;
  function measure() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    aspect = canvas.clientWidth / canvas.clientHeight;
    resize(canvas.clientWidth, canvas.clientHeight);
    if (base?.crest || explicitView) setView(chosen);
    else reset();
  }
  new ResizeObserver(measure).observe(canvas);
  // A preset can reverse the camera by 180 degrees in one frame. Rendering
  // that view with the previous order shows the far slope through the front.
  // Keep the last valid frame until Spark has sorted the new direction.
  let presetDeadline = 0;
  const direction = new T.Vector3();
  function paint(t) {
    if (!active) return;
    if (spin) pose.yaw += Math.min(0.08, (t - last) * 0.001) * 0.51;
    last = t;
    pose.radius = distanceFor(pose.span);
    fine.update(pose, [mesh], canvas.dataset.item, true);
    canvas.dataset.refined = String(fine.count);
    // Use the fitted framing as the registration reference at any DPI.
    // A deliberate close zoom can then resolve the finer dry brush.
    state.fit = fit;
    const camera = setup(pose, state);
    if (presetDeadline) {
      const reverse =
        camera.getWorldDirection(direction).dot(spark.sortedDir) < 0.999;
      if (performance.now() < presetDeadline && (spark.sorting || reverse)) {
        if (!spark.sorting && rocks.disabled) {
          // Without a child mesh there is no subsequent mapping change
          // to refresh the sort. Let Spark prime the base-only draw itself.
          draw(camera);
        } else if (!spark.sorting) {
          scene.updateMatrixWorld(true);
          spark.update({ scene, camera }).catch(console.error);
        }
        frame = requestAnimationFrame(paint);
        return;
      }
      presetDeadline = 0;
      canvas.dataset.viewPending = "0";
    }
    draw(camera);
    if (base?.crest) {
      canvas.dataset.rockCount = String(rocks.count);
      canvas.dataset.rockPending = rocks.pending ? "1" : "0";
    }
    frame = requestAnimationFrame(paint);
  }
  function stop() {
    rocks.reset();
    fine.reset();
    seq++;
    cancelAnimationFrame(frame);
    active = false;
    presetDeadline = 0;
    delete canvas.dataset.viewPending;
    spin = false;
    if (mesh) {
      scene.remove(mesh);
      mesh.dispose();
      mesh = null;
    }
  }
  async function show(o) {
    stop();
    const token = seq;
    base = o.model;
    explicitView = "TKHBPQ".includes(o.type);
    chosen = "front";
    pose.canonical = false;
    sideView = o.ref === "mill.L1";
    measure();
    const m = await read(base.key, base.origin, base);
    if (token !== seq) {
      m.dispose();
      return;
    }
    mesh = m;
    scene.add(m);
    if (base.crest) setView(chosen);
    canvas.dataset.item = o.id;
    canvas.dataset.count = base.count;
    canvas.dataset.extra = m.userData.size - base.count;
    canvas.dataset.trees = m.userData.treeCount || 0;
    pose.radius = distanceFor(pose.span);
    scene.updateMatrixWorld(true);
    await spark.update({ scene, camera: setup(pose, state) });
    if (token !== seq) return;
    active = true;
    canvas.dataset.loaded = o.id;
    frame = requestAnimationFrame(paint);
  }
  function shift(dx, dy) {
    const ct = Math.cos(pose.tilt),
      st = Math.sin(pose.tilt),
      sy = Math.sin(pose.yaw),
      cy = Math.cos(pose.yaw);
    pose.target.x += cy * dx - st * sy * dy;
    pose.target.y += ct * dy;
    pose.target.z -= sy * dx + st * cy * dy;
  }
  return {
    show,
    setPigment(tone) {
      state.tone = tone;
    },
    stop,
    reset,
    setView(direction) {
      setView(direction);
      if (active && base?.crest) {
        presetDeadline = performance.now() + 1800;
        canvas.dataset.viewPending = "1";
      }
    },
    spin(v) {
      if (v) {
        presetDeadline = 0;
        canvas.dataset.viewPending = "0";
        pose.canonical = false;
        if (base?.crest && canvas.hasAttribute("data-uncovered")) {
          const [w, h, d] = base.size;
          const diagonal = Math.hypot(w, d);
          pose.target.set(...base.center);
          pose.span = Math.max(
            pose.span,
            (1.14 * diagonal) / aspect,
            1.17 *
              (h * Math.cos(pose.tilt) +
                diagonal * Math.abs(Math.sin(pose.tilt))),
          );
        }
      }
      spin = v;
    },
    pan(dx, dy) {
      const units = pose.span / canvas.clientHeight;
      shift(-dx * units, dy * units);
    },
    zoom(k, offsetX = 0, offsetY = 0) {
      const previous = pose.span;
      pose.span = T.MathUtils.clamp(
        pose.span * k,
        Math.max(0.65, fit * 0.048),
        fit * 3.6,
      );
      if (offsetX || offsetY) {
        const units = (previous - pose.span) / canvas.clientHeight;
        shift(offsetX * units, -offsetY * units);
      }
    },
    drag(dx, dy) {
      presetDeadline = 0;
      canvas.dataset.viewPending = "0";
      pose.canonical = false;
      pose.yaw -= (dx * 5.6) / canvas.clientWidth;
      pose.tilt = T.MathUtils.clamp(
        pose.tilt + (dy * 3.5) / canvas.clientHeight,
        -1.5,
        1.5,
      );
    },
  };
}
