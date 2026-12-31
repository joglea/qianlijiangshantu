// Project discs wholly inside the surveyed closed shells. Each entry
// stores a depth only when a *single* disc covers the entire tile. A
// tile touching a silhouette or an opening remains visible. Never use
// last frame's coverage or modify the actual render buffers.
export function hiddenRanges(batches, view) {
  const { eye, back, right, up, tan, aspect } = view;
  const width = 72,
    height = 48,
    sx = (0.5 * width) / (tan * aspect),
    sy = (0.5 * height) / tan;
  let z;
  for (const { node } of batches) {
    const core = node.userData.core;
    if (!core) continue;
    // Interior/near-clipping views may look out through the shell.
    // Never treat the containing volume as a blocker in that case.
    const { center, size } = node.userData.shell;
    if (center.every((x, j) => Math.abs(eye[j] - x) < 0.5 * size[j] + 4))
      continue;
    const origin = node.position;
    for (let i = 0; i < core.length; i++) {
      const a = core[i];
      const x = origin.x + a[0] - eye[0],
        y = origin.y + a[1] - eye[1],
        v = origin.z + a[2] - eye[2],
        r = a[3];
      const d = -(x * back[0] + y * back[1] + v * back[2]);
      if (d < r + 6 || d > r * 55) continue;
      const rx = (r * sx) / d,
        ry = (r * sy) / d;
      const cx =
        ((x * right[0] + y * right[1] + v * right[2]) * sx) / d + 0.5 * width;
      const cy = ((x * up[0] + y * up[1] + v * up[2]) * sy) / d + 0.5 * height;
      const lo = Math.max(0, Math.ceil(cy - ry)),
        hi = Math.min(height, Math.floor(cy + ry));
      if (hi <= lo || cx + rx < 1 || cx - rx > width - 1) continue;
      if (!z) z = new Float32Array(width * height).fill(Infinity);
      for (let j = lo; j < hi; j++) {
        const dy = (Math.abs(j + 0.5 - cy) + 0.5) / ry;
        const half = rx * Math.sqrt(1 - dy * dy);
        const l = Math.max(0, Math.ceil(cx - half)),
          h = Math.min(width, Math.floor(cx + half));
        for (let k = l + j * width; k < h + j * width; k++)
          if (z[k] > d) z[k] = d;
      }
    }
  }
  if (!z) return null;
  return (x, y, v, r) => {
    const d = -(x * back[0] + y * back[1] + v * back[2]);
    if (d < r + 8) return false;
    const cx = ((x * right[0] + y * right[1] + v * right[2]) * sx) / d;
    const cy = ((x * up[0] + y * up[1] + v * up[2]) * sy) / d;
    const dx = (r * (sx + Math.abs(cx))) / (d - r),
      dy = (r * (sy + Math.abs(cy))) / (d - r);
    const l = Math.max(0, Math.floor(cx + 0.5 * width - dx)),
      h = Math.min(width, Math.ceil(cx + 0.5 * width + dx));
    const lo = Math.max(0, Math.floor(cy + 0.5 * height - dy)),
      hi = Math.min(height, Math.ceil(cy + 0.5 * height + dy));
    for (let j = lo; j < hi; j++)
      for (let k = l + j * width; k < h + j * width; k++)
        if (z[k] >= d - r) return false;
    return l < h && lo < hi;
  };
}
