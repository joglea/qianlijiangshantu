import * as T from "three";
import peaks from "./peaks.json";
import { foothills } from "./foothills";

const codes = Object.keys(peaks).sort();
export const profileIndex = new Map(codes.map((code, i) => [code, i]));
export const profileTextures = {
  slopeBands: { value: foothills(codes) },
  sections16: { value: null },
  pigments16: { value: null },
};
let pending;
export function prepareStrata(decompress) {
  if (!pending)
    pending = decompress("../strata16.gsz")
      .then((bytes) => {
        const [magic, w, h, n] = new Uint32Array(
          bytes.buffer,
          bytes.byteOffset,
          4,
        );
        const size = (w + 1) * n * 4;
        const offset = 16 + size * 4 + w * h * n * 4,
          begin = offset + (n + 1) * 4;
        if (
          magic !== 0x36315351 ||
          n !== codes.length ||
          w < 2 ||
          h < 2 ||
          bytes.length < begin
        )
          throw Error("Mountain profile dimensions");
        const spans = new Uint32Array(
          bytes.buffer,
          bytes.byteOffset + offset,
          n + 1,
        );
        if (spans[0] || begin + spans[n] * 16 !== bytes.length)
          throw Error("Ridge stroke size");
        const rows = new Float32Array(
          bytes.buffer,
          bytes.byteOffset + 16,
          size,
        );
        for (let i = 0; i < n; i++) {
          if (
            spans[i] >= spans[i + 1] ||
            rows[4 * i * (w + 1) + 3] !== Number(codes[i])
          )
            throw Error("Mountain profile order");
        }
        const sections = new T.DataTexture(
          rows,
          w + 1,
          n,
          T.RGBAFormat,
          T.FloatType,
        );
        const fields = new T.DataArrayTexture(
          bytes.subarray(16 + size * 4, offset),
          w,
          h,
          n,
        );
        fields.minFilter = fields.magFilter = T.LinearFilter;
        fields.needsUpdate = sections.needsUpdate = true;
        profileTextures.sections16.value = sections;
        profileTextures.pigments16.value = fields;
        return new Map(
          codes.map((code, i) => [
            "peak" + code,
            bytes.subarray(begin + 16 * spans[i], begin + 16 * spans[i + 1]),
          ]),
        );
      })
      .catch((error) => {
        pending = undefined;
        throw error;
      });
  return pending;
}
