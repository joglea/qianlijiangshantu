// Interpretations of the bends and relative widths in the painted motifs.
// Each row is one mouth, ordered left to right in the original view.
// Width, bow at mid-drop, stagger on the first shelf, then x offsets
// at the lip and at each contact. All offsets are in world units.
const channels = {
  "0301": [
    [0.6, 0.3, 0, 0.38, 0.92],
    [0.88, -0.17, 0, -0.19, -0.55],
  ],
  "0302": [
    [0.73, 0.56, 1.38, 2.4, 0.1, 2.83, 6.5],
    [0.53, 0.8, -0.29, -2.66, -0.86, 1.96, 3.5],
    [0.97, 0.49, -1.66, -5.75, -3.2, -1.21, 1.2],
  ],
  "0304": [
    [0.47, -0.78, 0, 0.23, -1.32],
    [0.71, 0.82, 0, -1.71, -3.44],
  ],
  "0401": [
    [0.81, 0.31, 0, -0.3, 0.73],
    [0.53, 0.07, 0, -0.1, 0.34],
  ],
  "0402": [
    [0.71, 0.96, 0, 0.19, 2.09],
    [0.43, 0.73, 0, -0.76, -0.17],
    [0.95, 0.56, 0, -1.45, 0.68],
  ],
  "0403": [
    [0.58, 0.47, 0, -0.36, 1.05],
    [0.84, 0.96, 0, 1.24, 0.76],
  ],
  "0404": [
    [0.72, -0.68, -1.27, 4.7, 0.34, -3.3],
    [1.04, -0.46, 0.24, 2.9, -0.3, -3.9],
    [0.48, -0.39, 1.59, 0.37, -1.72, -5.09],
  ],
  "0501": [
    [0.59, -0.84, 0.82, 2.5, 0.04, -0.8],
    [1.03, -0.49, -0.37, 1.01, -0.07, -1.21],
    [0.72, -0.56, 0.16, 0.3, -1.72, -4.45],
  ],
  "0801": [
    [0.81, 0.82, 0, 0.51, 1.99],
    [0.52, 1.1, 0, -0.7, -0.14],
  ],
  "0802": [
    [0.94, 0.5, 1.34, -1.6, 2.1, 5.4],
    [0.48, 0.37, 0.16, -3.95, -0.36, 3.51],
    [0.79, 0.64, -0.94, -4.42, -1.8, 1.99],
  ],
  "0803": [
    [0.56, 0.62, 1.19, -1.46, 1.72, 6.49],
    [0.89, 0.46, 0.03, -3.99, 0.17, 4.09],
    [1.03, 0.73, -1.41, -6.09, -1.11, 2.67],
  ],
};
export function traceChannels(id, profile) {
  const { stops, lips, pools } = profile;
  const rows = channels[id.slice(2)];
  if (rows.length * (stops.length - 1) !== pools.length)
    throw Error("Missing mouth " + id);
  return rows.map(([width, bow, stagger, ...x], lane) => {
    if (stops.length !== x.length) throw Error("Missing step " + id);
    const center = lips[lane][0];
    const y = x.map((_, i) =>
      i === 0 || i === x.length - 1 ? 0 : i === 1 ? stagger : 0.76 * stagger,
    );
    const z = x.map((_, i) =>
      x.length === 2 ? 0 : (i / (x.length - 1) - 0.64) * 4.6,
    );
    const heights = stops.map((h, j) => h + y[j]);
    return { center, width, bow, x, y, z, heights };
  });
}
// Four RGBA texels per stream, sampled only by waterfall splats. Use a
// texture to keep the mobile vertex uniform budget independent of the
// number of channels.
export function streamTable(streams) {
  const data = new Float32Array(4 * 4 * 3 * streams.length);
  for (const [i, profile] of streams.entries())
    for (const [lane, c] of profile.channels.entries()) {
      const base = 16 * (3 * i + lane);
      data.set([c.center, c.width, c.bow, lane], base);
      data.set(c.x, base + 4);
      data.set(c.y, base + 8);
      data.set(c.z, base + 12);
    }
  return data;
}
