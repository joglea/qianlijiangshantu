import { packSplats } from "./splat-pack.js";

self.onmessage = ({ data: { id, records } }) => {
  try {
    const packed = packSplats(records);
    self.postMessage({ id, packed }, [packed.bytes.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
