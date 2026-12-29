// Keep the requested frame height separate from the physical dolly.
// Never select a mountain by switching between discontinuous ray hits.
const shoulder = (a, b, width) => {
  const t = Math.max(0, width - Math.abs(a - b));
  return Math.max(a, b) + (t * t) / (4 * width);
};

export function flightFloor(s, ground, x, z) {
  const local = Math.min(3.6, Math.max(0.68, s.span * 0.069));
  const margin = s.subjectSize ? local + (3.6 - local) * (s.context ?? 0) : 3.6;
  return Math.max(1.1, ground.height(x, z) + margin);
}

export function orbitRadius(s, ground) {
  const { x, y, z } = s.target;
  let limit = 0;
  if (s.subjectSize) {
    const [w, h, d] = s.subjectSize;
    const plane = Math.cos(s.tilt);
    limit =
      0.57 *
        (plane *
          (Math.abs(Math.sin(s.yaw)) * w + Math.abs(Math.cos(s.yaw)) * d) +
          Math.abs(Math.sin(s.tilt)) * h) +
      0.36;
    // A valley floor and an overhanging ridge can share a map cell.
    // Retreat along the optical axis before tilting above the terrain.
    if (ground.ground)
      limit = shoulder(limit, 1.22 * (ground.height(x, z) - y), 2);
  } else if (ground.ground) {
    const depth = ground.height(x, z) + 4.2 - y;
    limit = 1.34 * Math.max(0, depth);
  }
  return shoulder(s.radius, limit, Math.max(1, limit * 0.34));
}

export function orbitPose(s, ground) {
  const radius = orbitRadius(s, ground),
    axisTilt = s.tilt;
  const basic = { radius, tilt: axisTilt, axisTilt };
  if (!ground.ground) return basic;
  const d = radius * Math.cos(axisTilt);
  const x = s.target.x + Math.sin(s.yaw) * d;
  const z = s.target.z + Math.cos(s.yaw) * d;
  const h = radius * Math.sin(axisTilt);
  let floor;
  if (s.subjectSize) {
    floor = flightFloor(s, ground, x, z) + 0.09;
  } else {
    // Filter the slope-bounded field with a symmetric cross. Each neighbour
    // differs by <= 3.5, so 6.0 leaves at least 4.25 over the raw field.
    const at = (a, b) => ground.orbitHeight(a, b);
    floor =
      0.5 * at(x, z) +
      0.125 * (at(x - 4, z) + at(x + 4, z) + at(x, z - 4) + at(x, z + 4)) +
      6;
  }
  const safe = shoulder(h, floor - s.target.y, s.subjectSize ? 0.55 : 12);
  if (safe === h) return basic;
  return { radius: Math.hypot(d, safe), tilt: Math.atan2(safe, d), axisTilt };
}
