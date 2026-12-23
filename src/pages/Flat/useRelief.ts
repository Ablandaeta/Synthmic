import { useEffect, useRef } from 'react';
import type { Slab } from './clay';
import { W, type Part } from './plan';

const BODY: Part[] = ['body', 'upper', 'lower', 'ivory'];

/** Cuántos píxeles de verdad hacen falta. Más de uno y medio por unidad ya no se nota: la arcilla es blanda. */
const scaleFor = () => Math.min(1.5, Math.max(1, (Math.min(window.innerWidth, 1500) * window.devicePixelRatio) / W));

/**
 * Talla el mimic en segundo plano y va colgando cada pieza en su lienzo. Mientras tanto
 * (o si no hay workers) se ve la silueta plana, y todo se puede tocar ya.
 */
export const useRelief = () => {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    const page = root.current!;
    const urls: string[] = [];
    // Dos manos: una talla el cuerpo y otra las encías y el fondo.
    const hands = [0, 1].map(() => new Worker(new URL('./carve.worker.ts', import.meta.url), { type: 'module' }));
    const hang = ({ data: { part, slab } }: MessageEvent<{ part: Part; slab: Slab }>) => {
      const canvas = BODY.includes(part) ? page.querySelector<HTMLCanvasElement>(`[data-part="${part}"]`)! : document.createElement('canvas');
      canvas.width = slab.width;
      canvas.height = slab.height;
      canvas.getContext('2d')!.putImageData(new ImageData(slab.data, slab.width, slab.height), 0, 0);
      canvas.dataset.done = '';
      if (BODY.includes(part)) return;
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        page.style.setProperty(`--${part}`, `url(${url})`);
      }, 'image/jpeg', 0.86);
    };
    hands.forEach((hand) => { hand.onmessage = hang; });
    hands[0].postMessage({ part: 'body', scale: scaleFor() });
    for (const part of ['upper', 'lower', 'ivory'] satisfies Part[]) hands[1].postMessage({ part, scale: scaleFor() });
    for (const part of ['table', 'wall'] satisfies Part[]) hands[1].postMessage({ part, scale: 1 });
    return () => { hands.forEach((hand) => hand.terminate()); urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, []);

  return root;
};
