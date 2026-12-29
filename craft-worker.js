import { refine } from "./filaments";
self.onmessage = ({ data }) => {
  try {
    const detail = refine(data);
    self.postMessage(detail, [detail.buffer]);
  } catch (e) {
    self.postMessage({ id: data.entry[0], error: String(e) });
  }
};
