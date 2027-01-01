// Tapered dry-brush bands in a seamless, multi-scale stone material.
// Several partial strokes follow a broken ledge. Keep their ink pressure
// and white mineral lips, even when filtered to a smaller footprint.
import sharp from "sharp";
import { random } from "./survey.js";
export async function makeBrush(out) {
  const rng = random(52743);
  const marks = [],
    N = 1536;
  const r = (low, high) => low + rng() * (high - low);
  const f = (x) => x.toFixed(2);
  for (let j = 0; j < 360; j++) {
    let x = r(0, N),
      y = r(0, N),
      s = 42 + rng() ** 2 * 224,
      slant = r(-42, 42);
    let count = 5 + Math.floor(rng() * 13);
    const flip = rng() < 0.5 ? -1 : 1;
    const u = r(-0.23, 0.3),
      v = r(0.16, 0.55);
    let group = "";
    const draw = (d, c, o) => {
      group += '<path d="' + d + '" fill="' + c + '" opacity="' + f(o) + '"/>';
    };
    for (let k = 0; k < count; k++) {
      let z = k / count,
        fw = r(0.41, 1.1) * (1 - 0.67 * z),
        left = -s * fw * 0.54,
        right = s * fw * 0.53;
      let y0 = (z - 0.5) * 0.56 * s,
        notch = s * u * 0.44;
      const width = r(0.5, 2.8) * (k === 0 ? 1.85 : 1);
      const pressure = r(0.15, 0.84);
      const points = Array.from({ length: 19 }, (_, i) => {
        let t = i / 18;
        return [
          left + t * (right - left),
          y0 +
            Math.abs(t - 0.42) * v * s * 0.78 +
            Math.sin(t * 7.4 + u) * s * 0.06 +
            notch * t +
            r(-1.6, 1.6),
        ];
      });
      function trace(a, b, off, strength) {
        let start = [],
          end = [];
        for (let i = a; i <= b; i++) {
          let [x, y] = points[i],
            w =
              width *
              strength *
              Math.sin((Math.PI * (i - a)) / (b - a)) *
              r(0.5, 1.5);
          start.push(f(x) + "," + f(y + off - w));
          end.unshift(f(x) + "," + f(y + off + w));
        }
        return "M" + start.concat(end).join(" ") + "Z";
      }
      let a = k === 0 ? 0 : Math.floor(r(0, 7)),
        b = Math.floor(r(12, 19));
      if (k === 0) draw(trace(0, 18, 2, 4), "#0b0b0b", 0.18);
      draw(trace(a, b, -width * 2, 1.13), "#fbfbfb", pressure * 0.77);
      draw(trace(a, b, 0, 1.0), "#070707", pressure);
      for (let q = 0; q < 3; q++) {
        let [x, y] = points[Math.floor(r(a, b))];
        group +=
          '<ellipse cx="' +
          f(x) +
          '" cy="' +
          f(y + r(-9, 9)) +
          '" rx="' +
          f(r(0.36, 2.6)) +
          '" ry="' +
          f(r(0.7, 1.9)) +
          '" fill="' +
          (rng() > 0.45 ? "#222" : "#eee") +
          '" opacity="' +
          f(r(0.3, 0.94)) +
          '"/>';
      }
    }
    for (let i of [-N, 0, N])
      for (let k of [-N, 0, N]) {
        if (x + i < -s || y + k < -s || x + i > N + s || y + k > N + s)
          continue;
        marks.push(
          '<g transform="translate(' +
            f(x + i) +
            " " +
            f(y + k) +
            ") rotate(" +
            f(slant) +
            ") scale(" +
            flip +
            ' 1)">' +
            group +
            "</g>",
        );
      }
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    N +
    '" height="' +
    N +
    '"><rect width="100%" height="100%" fill="#808080"/>' +
    marks.join("") +
    "</svg>";
  await sharp(Buffer.from(svg))
    .greyscale()
    .jpeg({ quality: 94 })
    .toFile(out + "marks.jpg");
}
