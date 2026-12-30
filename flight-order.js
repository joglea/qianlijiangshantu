// WebGL submissions are asynchronous. Bound the backlog before and during a sprint,
// without a blocking finish or a synchronous GPU timer read.
export function flightOrder(gl) {
  const queue = [];
  let sprint = false;
  const stats = { blocked: 0, issued: 0, depth: 0, age: 0, relief: false };
  function retire() {
    while (queue.length) {
      const { sync, time } = queue[0];
      const result = gl.clientWaitSync(sync, 0, 0);
      // Never hold navigation indefinitely on a lost or stalled context.
      if (result === gl.TIMEOUT_EXPIRED && performance.now() - time < 180)
        break;
      stats.age = performance.now() - time;
      gl.deleteSync(sync);
      queue.shift();
    }
    stats.depth = queue.length;
  }
  return {
    stats,
    ready() {
      if (queue.length === 0) return true;
      retire();
      if (queue.length < (sprint || stats.age < 60 ? 2 : 1)) return true;
      stats.blocked++;
      return false;
    },
    end(enabled, fast) {
      sprint = fast;
      if (!enabled) return;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        queue.push({ sync, time: performance.now() });
        stats.issued++;
      }
    },
  };
}
