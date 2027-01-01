import * as T from "three";
import peaks from "./peaks.json";
import pigments from "./pigments31.json";
import mineral from "./mineral.json";

// The rock between two summits belongs to neither peak alone. Collect
// the local front pigments once, interpolating through overlapping hills.
// Rows 0..11 retain the height washes. Rows 12..15 trace a continuous
// palette from the ochre foot to the azurite crest, in the same sampler.
export function bedPalette() {
  const width = 256,
    rows = 16;
  const pixels = new Uint8ClampedArray(width * rows * 4);
  for (let i = 0; i < width * 12; i++) {
    pixels[i * 4] = mineral[i * 3];
    pixels[i * 4 + 1] = mineral[i * 3 + 1];
    pixels[i * 4 + 2] = mineral[i * 3 + 2];
    pixels[i * 4 + 3] = 255;
  }
  const stops = [3, 1, 2, 0];
  const hills = Object.entries(peaks);
  for (let x = 0; x < width; x++) {
    const world = 576 + (x + 0.5) * 54;
    const total = new Float64Array(12);
    let weight = 0;
    for (const [id, { center, size }] of hills) {
      const dx = (world - center[0]) / (65 + size[0] * 0.46);
      const w = Math.sqrt(size[1]) / (1 + dx * dx) ** 2;
      weight += w;
      for (let i = 0; i < 4; i++) {
        const c = pigments[id][stops[i]];
        for (let j = 0; j < 3; j++) total[i * 3 + j] += w * c[j];
      }
    }
    for (let i = 0; i < 4; i++) {
      const off = ((12 + i) * width + x) * 4;
      for (let j = 0; j < 3; j++) pixels[off + j] = total[i * 3 + j] / weight;
      pixels[off + 3] = 255;
    }
  }
  const texture = new T.DataTexture(new Uint8Array(pixels.buffer), width, rows);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
