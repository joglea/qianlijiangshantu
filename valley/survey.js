export const S = 0.405,
  C = Math.sqrt(1 - S * S),
  level = 480;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => {
  let t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const row = (y, z) => level + S * z - C * y;
export const height = (v, z) => (level + S * z - v) / C;
export const depth = (v, y) => (v - level + y * C) / S;
export function random(seed) {
  return () =>
    ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export const map = { left: -1380, back: -1120, step: 2, nx: 1841, nz: 1051 };
export const sheet = { left: -1160, back: 0, step: 1, nx: 3000, nz: 705 };
export function sample(r, a, x, z) {
  let u = clamp((x - r.left) / r.step, 0, r.nx - 1.01),
    v = clamp((z - r.back) / r.step, 0, r.nz - 1.01);
  let i = Math.floor(u),
    j = Math.floor(v),
    k = i + j * r.nx;
  return mix(
    mix(a[k], a[k + 1], u - i),
    mix(a[k + r.nx], a[k + r.nx + 1], u - i),
    v - j,
  );
}
export function stream(z) {
  const k = smooth(180, 358, z);
  return (
    848 +
    62 * k +
    38 * smooth(347, 463, z) -
    6 * Math.sin(z * 0.058) * Math.sin(Math.PI * k) +
    3 * Math.sin(z * 0.046)
  );
}
// Height of the free surface, in the datum of the lake.
export function waterLevel(z) {
  return (
    110 -
    66 * smooth(157, 179, z) -
    22 * smooth(179, 355, z) -
    13 * smooth(358, 384, z) -
    1.8 * smooth(383, 416, z) -
    7.4 * smooth(417, 451, z)
  );
}
export function channelWidth(z) {
  return (
    10 +
    4 * smooth(172, 214, z) +
    10 * smooth(325, 375, z) +
    5 * smooth(392, 465, z) +
    1.3 * Math.sin(0.086 * z)
  );
}
