import * as T from "three";
import pigments from "./pigments31.json";

// Local colour corrections in 8-bit pigment units at the upper slope,
// shoulder and foot. Components are luminance, blue minus red, and
// green minus the mean of red and blue. Last three columns control
// ochre coverage, mineral saturation and contrast around the midtones.
export const bands = {
  "0413": [[1, -14, -2], [4, -19, -5], [2, 11, 0], 0.79, 0.29, 0.093],
  "0507": [[9, -17, 0], [-2, -4, -1], [-9, 10, -1], 0.56, 0.11, 0.055],
  "0510": [[-1, -5, -1], [-8, -1, -2], [-21, 9, -1], 0.43, 0.06, 0.035],
  "0603": [[1, -4, 0], [0, 6, 0], [-14, 18, 2], 0.6, 0.31, 0.13],
  "0801": [[5, 0, 2], [3, 5, 0], [0, 11, 1], 0.32, 0.266, 0.085],
  "0807": [[7, -20, -4], [1, -9, -5], [-2, 11, 2], 0.81, 0.11, 0.026],
  "0808": [[4, -12, -1], [4, -14, -4], [-4, 12, 1], 0.79, 0.1, 0.052],
  "0902": [[-1, 6, 0], [-6, 12, 0], [-11, 34, 2], 0.31, 0.21, 0.084],
  1007: [[0, -2, 0], [-10, 9, -2], [-8, 6, 0], 0.41, 0.045, 0.025],
  1008: [[-7, 6, -2], [-10, -3, -5], [-5, 14, 4], 0.64, 0.185, 0.052],
};

// These fronts have a narrow mineral strip between large ochre areas.
// Preserve the crest ink when a reflected green shoulder crosses the strip.
const narrow = new Set([
  "0203",
  "0206",
  "0305",
  "0413",
  "0507",
  "0513",
  "0601",
  "0706",
  "0708",
  "0710",
  "0807",
  "0808",
  "0812",
  "0813",
  "1101",
  "1106",
]);
export function foothills(codes) {
  const data = new Float32Array(codes.length * 8 * 4);
  for (const [i, id] of codes.entries()) {
    data[i * 32 + 15] = narrow.has(id) ? 1 : 0;
    for (const [j, swatch] of pigments[id].entries())
      data.set(
        swatch.map((v) => v / 255),
        i * 32 + (j + 3) * 4,
      );
  }
  for (const [
    code,
    [top, mid, foot, ochre, saturation, contrast],
  ] of Object.entries(bands)) {
    const i = codes.indexOf(code);
    if (i === -1) throw Error("Unknown mountain " + code);
    data.set([...top, ochre, ...mid, saturation, ...foot, contrast], 32 * i);
  }
  const map = new T.DataTexture(
    data,
    8,
    codes.length,
    T.RGBAFormat,
    T.FloatType,
  );
  map.needsUpdate = true;
  return map;
}
