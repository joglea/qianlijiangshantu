// Spark's non-radial metric is dot(center - eye, axis) + 100. A strafe
// parallel to the image plane leaves it unchanged, including its bias.
// Compare to the last sorted pose to avoid accumulating rounding errors.
export function sameFlightDepth(eye, axis, sortedEye, sortedAxis) {
  if (axis.distanceToSquared(sortedAxis) > 1e-24 || axis.lengthSq() < 0.99)
    return false;
  const axial =
    (eye.x - sortedEye.x) * axis.x +
    (eye.y - sortedEye.y) * axis.y +
    (eye.z - sortedEye.z) * axis.z;
  return Math.abs(axial) < 1e-7;
}

// Estimate only whether the extra full-resolution optical pass pays off.
// This never culls a Gaussian. The view-space depth test is still based
// on the exact projected alpha, including the current animation frame.
export function overlapsRelief(p, eye, aspect, heightAt) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  if (c >= 0 || !heightAt) return false;
  const cos = Math.cos(p.tilt),
    sin = Math.sin(p.tilt);
  for (let i = 1; i <= 7; i++) {
    const distance = (i * p.radius) / 5;
    const x = eye.x - distance * cos * s,
      z = eye.z - distance * cos * c;
    const half = (i * p.span) / 10,
      floor = eye.y - distance * sin - half;
    const dx = half * aspect * 0.74 * c,
      dz = half * aspect * 0.74 * s;
    if (
      heightAt(x, z) >= floor ||
      heightAt(x + dx, z - dz) >= floor ||
      heightAt(x - dx, z + dz) >= floor
    )
      return true;
  }
  return false;
}

// WebGL submissions are asynchronous. Bound the backlog before and during a sprint,
// without a blocking finish or a synchronous GPU timer read.
export function flightOrder(gl) {
  const queue = [];
  let sprint = false,
    relief = false,
    orbit = false,
    subject = false,
    steadyWater = false;
  let cadence = 1000 / 60,
    previousTick;
  const stats = {
    blocked: 0,
    issued: 0,
    depth: 0,
    age: 0,
    width: 0,
    height: 0,
  };
  function retire() {
    while (queue.length) {
      const { sync, time } = queue[0];
      const result = gl.clientWaitSync(sync, 0, 0);
      // Never hold navigation indefinitely on a lost or stalled context.
      if (result === gl.TIMEOUT_EXPIRED && performance.now() - time < 480)
        break;
      stats.age = performance.now() - time;
      gl.deleteSync(sync);
      queue.shift();
    }
    stats.depth = queue.length;
  }
  return {
    stats,
    ready(sorting = false) {
      const now = performance.now();
      const period = now - previousTick;
      previousTick = now;
      // Use actual callbacks, including skipped draws. Reject pauses and
      // long loads so one slow frame cannot inflate subsequent allowances.
      if (period >= 4 && period <= 24) cadence += (period - cadence) * 0.25;
      if (queue.length === 0) return true;
      const previousDepth = queue.length;
      retire();
      // A passed fence already releases the completed draw. A second
      // hold here used to skip another 1–2 callbacks after a slow frame.
      // Space submissions when a slow GPU would receive two draws in
      // consecutive callbacks, then leave a long gap before the next pair.
      if (queue.length === 0) return true;
      // The fence is sampled only once per callback. Waiting for the
      // exact interval rounds a 17 ms target up to two 60 Hz ticks.
      // Allow an early slot on a sprint, tapering to zero if the GPU
      // falls behind. Never admit a third outstanding submission.
      // In orbit the CPU computes the next exact rank list while the GPU
      // draws the previous one. Permit that overlap, never a third draw.
      // A full scene rendered for a selected moving subject can fill
      // the GPU queue even with an idle camera. Keep only one in
      // flight once the measured completion time exceeds two ticks.
      // A stationary waterfall has no next camera sort to overlap.
      // Leave it a single in-flight draw. The full-rate animation clock
      // continues advancing while another tab uses the same GPU.
      // A full Spark depth readback shares the GPU with the just-issued
      // colour pass. Leave some of its latency between submissions rather
      // than consuming both slots on consecutive refreshes. A signalled
      // fence has already returned above, even if the worker is still sorting.
      if (
        sprint &&
        relief &&
        sorting &&
        queue.length === 1 &&
        now - queue[0].time < Math.min(48, 2.4 * cadence)
      ) {
        stats.blocked++;
        return false;
      }
      if (steadyWater || (subject && stats.age > 34)) {
        stats.blocked++;
        return false;
      }
      if (orbit && queue.length === 1) {
        // A second submission normally overlaps the CPU sort. Under
        // sustained pressure, avoid submitting a pair on adjacent ticks.
        // A signalled fence always bypasses this spacing rule above.
        const gap = Math.min(3 * cadence, Math.max(0, (stats.age - 96) * 0.48));
        if (now - queue[0].time >= gap) return true;
        stats.blocked++;
        return false;
      }
      if (
        sprint &&
        relief &&
        queue.length === 1 &&
        stats.age > 34 &&
        (previousDepth === 1 || stats.age > 3 * cadence + 0.1)
      ) {
        // Once a pass takes two ticks, prevent consecutive start-up
        // submissions from emptying both slots ahead of a slow frame.
        const gap = Math.min(55, Math.max(1.75 * cadence, 0.6 * stats.age));
        if (now - queue[0].time >= gap) return true;
        stats.blocked++;
        return false;
      }
      const credit = sprint
        ? cadence * 0.8 * Math.min(1, Math.max(0, (118 - stats.age) / 54))
        : 0;
      if (
        queue.length === 1 &&
        (sprint || stats.age < 60) &&
        now - queue[0].time + credit >= Math.min(76, 0.46 * stats.age)
      )
        return true;
      stats.blocked++;
      return false;
    },
    end(
      enabled,
      fast,
      local = false,
      focus = false,
      steady = false,
      heavy = true,
    ) {
      relief = heavy;
      steadyWater = steady;
      subject = focus;
      orbit = local;
      sprint = fast;
      if (!enabled) return;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        queue.push({ sync, time: performance.now() });
        stats.issued++;
        // Expose the fence to the driver while CPU work is in progress.
        if (orbit || steady || fast) gl.flush?.();
      }
    },
  };
}
