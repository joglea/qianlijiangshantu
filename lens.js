// At close range the visible grid is much smaller than the resident atlas.
// Use the same cutover for worker indexing and per-frame ordering. Wide
// landscapes and memory-constrained layouts keep the streaming sort.
export function closeFlight(s, width) {
  return !!s.flight && !s.objectKey && width >= 700 && s.span < 110;
}

// Keep the requested frame height separate from the physical dolly.
// Never select a mountain by switching between discontinuous ray hits.
const shoulder = (a, b, width) => {
  const t = Math.max(0, width - Math.abs(a - b));
  return Math.max(a, b) + (t * t) / (4 * width);
};

// Long focus at scroll scale keeps the painted registration. The optical
// centre moves continuously towards the physical orbit as we approach.
// Keep the survey pivot and navigation radius independent of this shift.
export function lensExtension(s) {
  if (!s.scrollOrbit && !s.launch) return 0;
  // At the authored span retain the chapter's exact field of view.
  // Let the extra focal length fall off continuously during close study.
  const lens = s.chapterLens;
  const far = lens?.span ?? 555;
  const near = Math.min(145, far * 0.35);
  const u = Math.max(0, Math.min(1, (s.span - near) / (far - near)));
  const offset =
    Math.min(10300, (lens?.ratio ?? 16.65) * s.span) * u * u * (3 - 2 * u);
  if (s.scrollOrbit) return offset;
  // Interpolate inverse distance so perspective opens smoothly as
  // the user begins flying. The collision eye stays on the dolly.
  const t = s.launch * s.launch * (3 - 2 * s.launch);
  return (offset * t * s.radius) / (s.radius + offset * (1 - t));
}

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
  const distance = Math.hypot(d, safe);
  // A buried pivot can pin the dolly long before the visible face.
  // Spend only the clearance on the current viewing ray. Keep that
  // ray fixed, even on a slope, so zooming in and out is reversible.
  if (!s.subjectSize && distance > s.radius && s.span < 48) {
    const sy = safe / distance,
      sx = (d / distance) * Math.sin(s.yaw),
      sz = (d / distance) * Math.cos(s.yaw);
    const spare = s.target.y + safe - ground.height(x, z) - 5;
    if (spare > 0) {
      const length = Math.min(14, distance * 0.24);
      let slope = 0.15;
      for (let k = 1; k <= 16; k++) {
        const t = (k * length) / 16;
        const rise =
          ground.height(x - sx * t, z - sz * t) - s.target.y - safe + spare + 5;
        slope = Math.max(slope, sy + rise / t);
      }
      const room = Math.min(length, spare / slope);
      const mix = Math.min(1, (48 - s.span) / 34);
      const approach =
        room *
        -Math.expm1((-0.38 * (distance - s.radius)) / room) *
        mix *
        mix *
        (3 - 2 * mix);
      const altitude = safe - approach * sy;
      const lower =
        ground.height(x - sx * approach, z - sz * approach) + 4.3 - s.target.y;
      if (altitude >= lower)
        return {
          radius: distance - approach,
          tilt: Math.atan2(safe, d),
          axisTilt,
        };
    }
  }
  if (safe === h) return basic;
  return { radius: distance, tilt: Math.atan2(safe, d), axisTilt };
}
