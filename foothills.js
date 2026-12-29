import * as T from "three";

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

export function foothills(codes) {
  const data = new Float32Array(codes.length * 3 * 4);
  for (const [
    code,
    [top, mid, foot, ochre, saturation, contrast],
  ] of Object.entries(bands)) {
    const i = codes.indexOf(code);
    if (i === -1) throw Error("Unknown mountain " + code);
    data.set([...top, ochre, ...mid, saturation, ...foot, contrast], 12 * i);
  }
  const map = new T.DataTexture(
    data,
    3,
    codes.length,
    T.RGBAFormat,
    T.FloatType,
  );
  map.needsUpdate = true;
  return map;
}
