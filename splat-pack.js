import { shoulders } from "./shoulders.js";
import { foundations } from "./foundations.js";
import { indexCentres } from "./order-grid.js";
import { ends } from "./rock-grain.js";
// Replacing splats keeps the precise and broad representations mutually exclusive.
// Parent IDs in the differential tile are strictly increasing.
function replaceBank(base, patch, terrace = false) {
  const [magic, n, drop, add] = new Uint32Array(
    patch.buffer,
    patch.byteOffset,
    4,
  );
  if (
    magic !== 0x31474b42 ||
    base.byteLength !== n * 16 ||
    patch.byteLength !== 16 + drop * 4 + add * 16 ||
    drop > n ||
    add > (terrace ? 7 : 3) * drop ||
    add < (terrace ? 1 : 2) * drop
  )
    throw Error("Invalid shoreline range");
  const ids = new Uint32Array(patch.buffer, patch.byteOffset + 16, drop);
  const len = n - drop + add,
    result = new Uint8Array(len * 16);
  for (let i = 0; i < drop; i++)
    if (ids[i] >= n || (i && ids[i] <= ids[i - 1]))
      throw Error("Invalid shoreline index");
  for (let plane = 0; plane < 16; plane++) {
    let out = len * plane;
    for (let i = 0, j = 0; i < n; i++) {
      if (j < drop && i === ids[j]) {
        j++;
        continue;
      }
      result[out++] = base[i + plane * n];
    }
    const start = 16 + drop * 4 + add * plane;
    result.set(patch.subarray(start, start + add), out);
  }
  return result;
}

export function packSplats(job) {
  let { data, key, shore, ledge, fit, accents, ridges, range } = job;
  if (shore) data = replaceBank(data, shore);
  if (ledge) data = replaceBank(data, ledge);
  if (fit) data = replaceBank(data, fit, true);
  const stride = data.byteLength / 16,
    offset = range?.offset ?? 0,
    n = range?.count ?? stride;
  if (!Number.isInteger(stride) || !n || offset < 0 || n + offset > stride)
    throw Error("Incomplete " + key);
  const support = !range && foundations(key),
    trees = job.wood ? job.wood.length / 16 : 0,
    collar = !range && shoulders(key, data, n),
    fill = collar ? collar.length / 16 : 0,
    cap =
      Math.ceil(
        (n +
          fill +
          (key.startsWith("distant") ? trees : 0) +
          (support?.total || 0)) /
          2048,
      ) * 2048;
  const bytes = new Uint8Array(cap * 16);
  for (let k = 0; k < 16; k++)
    for (let i = 0; i < n; i++)
      bytes[i * 16 + k] = data[k * stride + offset + i];

  // Keep the original records first; motion and object ranges index them.
  const extra = accents ? (accents.length + ridges.length) / 16 : 0;
  const packed =
    (!range || range.crest) && /^(peak|rock)\d+$/.test(key)
      ? ends(bytes, n, extra + trees)
      : { bytes, total: n };
  const baseEnd = packed.total;
  if (accents) {
    packed.bytes.set(ridges, baseEnd * 16);
    packed.bytes.set(accents, baseEnd * 16 + ridges.length);
    packed.total += extra;
  }
  if (support)
    for (const part of support.parts) {
      packed.bytes.set(part, packed.total * 16);
      packed.total += part.length / 16;
    }
  if (fill) {
    packed.bytes.set(collar, packed.total * 16);
    packed.total += fill;
  }
  if (trees) {
    packed.bytes.set(job.wood, packed.total * 16);
    packed.total += trees;
  }
  const buckets =
    job.indexed && packed.total > 12000
      ? indexCentres(packed.bytes, packed.total)
      : null;
  return {
    ...packed,
    baseEnd,
    n,
    buckets,
    fill,
    trees,
    footings: support?.total || 0,
    frame: support?.frame?.map((i) => n + i),
  };
}
