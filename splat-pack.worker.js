import { packSplats } from "./splat-pack.js";

self.onmessage = ({ data: { id, records } }) => {
  try {
    const packed = packSplats(records);
    const transfer = [packed.bytes.buffer];
    if (packed.buckets)
      transfer.push(
        packed.buckets.ids.buffer,
        packed.buckets.bounds.buffer,
        packed.buckets.xyz.buffer,
        packed.buckets.pads.buffer,
      );
    self.postMessage({ id, packed }, transfer);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
