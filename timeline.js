import { Vector3, MathUtils } from "three";
export const rad = Math.PI / 180,
  pitch = Math.asin(0.405);
const c = Math.cos(pitch);
export const bank = (x, v, h) => new Vector3(x, h / c, (v - 400 + h) / 0.405);
// Horizontal position, projected row, elevation, vertical span, yaw, elevation delta,
// distance/span. The two optics share exactly the same world and clock.
export const chapters = [
  [
    "水村初见",
    [13780, 372, 63, 395, 3, 1, 4.8],
    [13462, 472, 17, 185, -6, -3, 3.3],
  ],
  [
    "长桥卧波",
    [10555, 434, 10, 272, 7, 2, 4.4],
    [10432, 474, 16, 145, -14, -4, 3.4],
  ],
  ["溪山叠瀑", [9100, 421, 27, 275, 6, 1, 4], [8770, 324, 30, 242, -3, 0, 4.3]],
  [
    "云起千峰",
    [5528, 409, 58, 292, -6, 1, 4.8],
    [5806, 228, 157, 527, 3, -2, 4.6],
  ],
  [
    "平湖远帆",
    [3787, 448, 18, 245, 4, 1, 4.4],
    [3170, 371, 45, 355, -5, -1, 4.1],
  ],
  ["曲桥归岫", [1350, 464, 19, 228, 5, 1, 4.4], [894, 336, 115, 497, -1, 0, 6]],
];
export function shot(time, aspect, cover = false) {
  const i = Math.max(0, Math.min(5, Math.floor(time / 5))),
    u = (time - i * 5) / 5;
  const t = u * 0.44 + 0.56 * u * u * (3 - 2 * u);
  const [, a, b] = chapters[i],
    arr = a.map((x, k) => MathUtils.lerp(x, b[k], t));
  const portrait = MathUtils.clamp((1.25 - aspect) / 0.63, 0, 1);
  if (cover)
    arr.splice(
      0,
      7,
      5810 - Math.min(212, aspect * 103),
      235,
      139,
      Math.min(582, Math.max(508, 987 / aspect)),
      0,
      0,
      2.35,
    );
  else {
    arr[3] *= 1 + portrait * 0.17;
    if (i !== 1) {
      arr[6] = Math.min(18, 10100 / arr[3]);
      arr[4] *= 0.31;
      arr[5] *= 0.26;
    }
    if (i === 5)
      arr[0] += Math.max(
        0,
        Math.min(aspect, 2.1) * arr[3] * 0.5 - (arr[0] - 705),
      );
  }
  let [x, y, h, span, yaw, lift, range] = arr;
  if (aspect > 2.1) span *= 2.1 / aspect;
  return {
    target: bank(x, y, h),
    span,
    yaw: yaw * rad,
    tilt: pitch + lift * rad,
    radius: span * range,
    i,
    u,
  };
}
export function eye(cam, s) {
  const f = Math.cos(s.tilt);
  cam.position
    .set(f * Math.sin(s.yaw), Math.sin(s.tilt), f * Math.cos(s.yaw))
    .multiplyScalar(s.radius)
    .add(s.target);
  cam.lookAt(s.target);
  if (cam.isPerspectiveCamera)
    cam.fov = (2 * Math.atan((0.5 * s.span) / s.radius)) / rad;
  else {
    cam.left = (-s.span * cam.aspect) / 2;
    cam.right = -cam.left;
    cam.top = s.span / 2;
    cam.bottom = -cam.top;
  }
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}
