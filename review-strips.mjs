// Generate working inspection strips at native sampling from the full reference.
import fs from "node:fs";
import sharp from "sharp";
const dir = "checks/v6/";
fs.mkdirSync(dir, { recursive: true });
const data = fs.existsSync("checks/base5/items.json")?JSON.parse(fs.readFileSync("checks/base5/items.json")).items:JSON.parse(fs.readFileSync("v5-pending.json")).records.map(o=>({...o,type:o.id[0],scope:"单件",confidence:"待辨"}));
const pending = data.filter(
  (o) => o.confidence === "待辨" && o.scope === "单件",
);
const trees = data.filter((o) => o.type === "T" && o.scope === "单件");
const { data: img, info } = await sharp("reference/scroll.jpg")
  .raw()
  .toBuffer({ resolveWithObject: true });
let sources = {};
for (const line of fs
  .readFileSync("banks.txt", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)) {
  let [ss, ...areas] = line.split(" "),
    i = +ss,
    u = Math.max(0, ((12 - i) * 39974) / 12 - 60),
    k = (39974 / 12 + ([1, 12].includes(i) ? 60 : 120)) / 1250;
  for (const [j, s] of areas.entries()) {
    let [x, y, a, b] = s.split(",").map(Number);
    sources[ss + (j + 41)] = [
      Math.round(u + x * k),
      Math.round(y * k),
      Math.round((a - x) * k),
      Math.round((b - y) * k),
    ];
  }
}
let cuts = [];
for (const [sid, box] of Object.entries(sources).sort()) {
  const list = pending
    .filter((o) => o.basis === "墨线候选" && o.id.startsWith("T-" + sid))
    .sort((a, b) => a.id.localeCompare(b.id));
  cuts.push([sid, box, list]);
}
for (let o of pending.filter((o) => o.basis !== "墨线候选" && o.type !== "P"))
  cuts.push([o.id, o.box, [o]]);
for (let j of ["1041", "1043", "1045", "1047"]) {
  const list = pending.filter(
    (o) => o.id === "P-" + j || o.id === "P-" + (+j + 1),
  );
  let [x, y] = list[0].box;
  cuts.push([
    "P" + j,
    [Math.min(...list.map((o) => o.box[0])) - 17, y - 15, 91, 45],
    list,
  ]);
}
const index = {};
for (const [id, [X, Y, w, h], list] of cuts) {
  const labeled = id.length > 4,
    margin = labeled ? 24 : 15;
  const left = X - margin,
    top = Math.max(0, Y - margin),
    width = w + 2 * margin,
    height = Math.min(h + margin + 18, 1600 - top);
  const z = labeled ? 2.4 : 1.55;
  const W = Math.round(width * z),
    H = Math.round(height * z);
  const svg = [],
    txt = (x, y, t, c = "#ffebae", size = 10) =>
      svg.push(
        `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-family="Arial" text-anchor="middle">${t}</text>`,
      );
  const ln = (a, b, c, d, color, sw = 1) =>
    svg.push(
      `<path d="M${a} ${b} L${c} ${d}" stroke="${color}" stroke-width="${sw}"/>`,
    );
  const ox = margin * z + 16,
    oy = (Y - top) * z + 17;
  for (let i = 0; i <= w; i += 20) {
    let x = ox + i * z;
    txt(x, 14, i, "#c8d6d8");
    ln(x, 17, x, 22, "white");
  }
  for (let i = 0; i <= h; i += 20) {
    let y = oy + i * z;
    txt(8, y + 3, i, "#c8d6d8", 9);
    ln(16, y, 20, y, "white");
  }
  for (const other of trees) {
    if (list.includes(other)) continue;
    let [x, y, w, h] = other.box;
    const [a, b] = other.stem || [x + w / 2, y + h],
      xx = (a - left) * z + 16,
      yy = (b - top) * z + 17;
    if (xx > 16 && xx < W + 16 && yy > 17 && yy < H + 17)
      svg.push(
        `<path d="M${xx - 3} ${yy} h6 M${xx} ${yy - 3} v6" stroke="#55faff" stroke-width="1.7"/>`,
      );
  }
  let used = [];
  for (const [i, o] of list.entries()) {
    const [x, y, w, h] = o.box,
      [a, b, l] = o.stem || [x + w / 2, y + h / 2, 0],
      xx = (a - left) * z + 16,
      yy = (b - top) * z + 17;
    const col = ["#ffdf51", "#ff77ad", "#77fc90"][i % 3];
    if (!o.stem)
      svg.push(
        `<rect x="${(x - left) * z + 16}" y="${(y - top) * z + 17}" width="${w * z}" height="${h * z}" stroke="${col}" fill="none"/>`,
      );
    else {
      svg.push(
        `<circle cx="${xx}" cy="${yy}" r="3" stroke="${col}" stroke-width="1.6" fill="none"/>`,
      );
      ln(xx + l * z - 2, yy - h * z, xx + l * z + 2, yy - h * z, col, 1.5);
      let level = 0;
      while (used.some(([a, b]) => a === level && Math.abs(b - xx) < 13))
        level++;
      used.push([level, xx]);
      ln(xx, yy + 3, xx, H + 20 + level * 12, col, 0.68);
      txt(xx, H + 30 + level * 12, i + 1, col, 11);
    }
  }
  const realW = Math.max(W + 18, 130),
    realH = H + 39 + Math.max(...used.map((t) => t[0]), 0) * 12;
  const overlay = Buffer.from(
    `<svg width="${realW}" height="${realH}">${svg.join("")}</svg>`,
  );
  const original = await sharp(img, { raw: info })
    .extract({ left, top, width, height })
    .resize(W, H, { fit: "fill" })
    .linear(1.6, -24)
    .png()
    .toBuffer();
  const title = Buffer.from(
    `<svg width="${realW}" height="19"><text x="15" y="15" fill="#fff" font-size="15" font-family="Arial">${id} · ${list.length}</text></svg>`,
  );
  await sharp({
    create: {
      width: realW,
      height: realH + 19,
      channels: 3,
      background: "#111b21",
    },
  })
    .composite([
      { input: title, top: 0, left: 0 },
      { input: original, top: 36, left: 16 },
      { input: overlay, top: 19, left: 0 },
    ])
    .jpeg({ quality: 96, chromaSubsampling: "4:4:4" })
    .toFile(dir + id + ".jpg");
  index[id] = [X, Y, w, h, list.length];
}
fs.writeFileSync(dir + "cuts.json", JSON.stringify(index));
console.log(
  Object.keys(index).length,
  cuts.reduce((n, c) => n + c[2].length, 0),
);
