import { carve } from './carve';
import type { Part } from './plan';

// Tallar cuesta un par de segundos: aquí no congela los mandos.
self.onmessage = ({ data: { part, scale } }: MessageEvent<{ part: Part; scale: number }>) => {
  const slab = carve(part, scale);
  self.postMessage({ part, slab }, { transfer: [slab.data.buffer] });
};
