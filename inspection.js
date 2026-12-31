// Keep paging independent of the orbit angles and the dolly. At the
// edge of the survey, measure the distance to the box, not its centre.
export function inStudyRange(peak, pivot) {
  return Math.abs(peak.center[0] - pivot) - peak.size[0] * 0.5 < 1500;
}

// Conservative projection of the eight box corners. Use the furthest
// depth for both half extents and allow for the long-focus opening,
// Spark's clipXY, end strokes and rock displacement. No depth-based LOD.
export function inspectionFrustum(
  s,
  aspect,
  eyeX,
  eyeY,
  eyeZ,
  extension,
  pivot,
) {
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw);
  const st = Math.sin(s.tilt),
    ct = Math.cos(s.tilt);
  const tan = (0.5 * s.span) / (s.radius + extension);
  return {
    intersects(peak) {
      if (!inStudyRange(peak, pivot)) return false;
      const [px, py, pz] = peak.center,
        [w, h, d] = peak.size;
      const dx = px - eyeX,
        dy = py - eyeY,
        dz = pz - eyeZ;
      const along = sin * dx + cos * dz;
      const axis = 0.5 * (Math.abs(sin) * w + Math.abs(cos) * d);
      const width = 0.5 * (Math.abs(cos) * w + Math.abs(sin) * d);
      const depth =
        extension -
        ct * along -
        st * dy +
        ct * axis +
        0.5 * Math.abs(st) * h +
        18;
      if (depth <= 0) return false;
      const half = depth * tan * 1.12;
      return (
        Math.abs(cos * dx - sin * dz) < half * aspect + width + 18 &&
        Math.abs(ct * dy - st * along) <
          half + Math.abs(st) * axis + ct * 0.5 * h + 18
      );
    },
  };
}
