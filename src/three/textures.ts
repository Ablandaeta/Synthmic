import * as THREE from 'three';
import { clamp, fbm2, lerp, noise2, smoothstep, worley2 } from './noise';
import { bonePainter, fleshPainter, leatherPainter, mix, shade, stonePainter, toward, type Painter, type Texel } from './painters';

// Texturas pintadas píxel a píxel: color, relieve y brillo salen de la misma función,
// así la grieta que se ve oscura también está hundida y es mate.

export interface Surface {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const canvasOf = (data: Uint8ClampedArray, w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  return canvas;
};

const paint = (w: number, h: number, relief: number, painter: Painter): Surface => {
  const color = new Uint8ClampedArray(w * h * 4);
  const rough = new Uint8ClampedArray(w * h * 4);
  const normal = new Uint8ClampedArray(w * h * 4);
  const height = new Float32Array(w * h);
  const t: Texel = { r: 0, g: 0, b: 0, h: 0, rough: 1 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    painter(x / w, y / h, t);
    const i = y * w + x, p = i * 4;
    color[p] = t.r; color[p + 1] = t.g; color[p + 2] = t.b; color[p + 3] = 255;
    rough[p] = 255; rough[p + 1] = t.rough * 255; rough[p + 3] = 255;
    height[i] = t.h;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = height[y * w + ((x + w - 1) % w)], r = height[y * w + ((x + 1) % w)];
    const u = height[((y + h - 1) % h) * w + x], d = height[((y + 1) % h) * w + x];
    const nx = (l - r) * relief, ny = (d - u) * relief;
    const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
    const p = (y * w + x) * 4;
    normal[p] = nx * k + 127.5; normal[p + 1] = ny * k + 127.5; normal[p + 2] = k + 127.5; normal[p + 3] = 255;
  }
  const texture = (data: Uint8ClampedArray, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvasOf(data, w, h));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.mimeType = 'image/jpeg'; // para el .glb: son opacas y en PNG pesan el triple
    return tex;
  };
  return { map: texture(color, true), normalMap: texture(normal), roughnessMap: texture(rough) };
};

export const woodSurface = (painter: Painter) => paint(1024, 512, 5, painter);
export const leatherSurface = (seed: number) => paint(512, 512, 2.2, leatherPainter(seed));
export const boneSurface = (seed: number, dirt: number) => paint(512, 512, 3, bonePainter(seed, dirt));
export const fleshSurface = (seed: number) => paint(512, 512, 2.2, fleshPainter(seed));

/** Lengua: papilas pequeñas y surco central más oscuro (u = contorno, v = largo). */
export const tongueSurface = (seed: number) =>
  paint(512, 1024, 2.2, (u, v, out) => {
    const [f1] = worley2(u * 40, v * 110, seed, 40, 110);
    const bud = smoothstep(0.55, 0.1, f1);
    const mottle = fbm2(u * 6, v * 18, 4, seed + 2, 6, 18);
    // u=0.25 es la cara superior de la lengua
    const across = Math.abs(u - 0.25);
    const groove = Math.exp(-(across * across) / 0.0009);
    const belly = smoothstep(0.2, 0.42, across);
    mix(out, [116, 74, 128], [168, 118, 176], clamp(mottle * 1.5 - 0.25 + bud * 0.12));
    toward(out, [74, 40, 92], groove * 0.75);
    toward(out, [146, 82, 132], belly * 0.5);
    out.h = bud * 0.3 + mottle * 0.7 - groove * 0.4;
    out.rough = clamp(0.36 - bud * 0.06 + mottle * 0.1);
  });

/** Ébano, hierro y plástico viejo: mismo desgaste, distinto tinte (lo pone el material). */
export const wornSurface = (seed: number) =>
  paint(512, 512, 1.6, (u, v, out) => {
    const pit = fbm2(u * 30, v * 30, 4, seed, 30, 30);
    const scratch = smoothstep(0.985, 1, 1 - Math.abs(noise2(u * 5 + v * 9, v * 40, seed + 4) * 2 - 1));
    const smear = fbm2(u * 4, v * 4, 4, seed + 6, 4, 4);
    const k = clamp(0.55 + pit * 0.5 + scratch * 0.35);
    out.r = out.g = out.b = 255 * k;
    out.h = pit * 0.6 - scratch * 0.5;
    out.rough = clamp(0.28 + smear * 0.35 + scratch * 0.3 + pit * 0.12);
  });

/** Pergamino para los rollos. */
export const paperSurface = (seed: number) =>
  paint(512, 512, 1.8, (u, v, out) => {
    const cloud = fbm2(u * 5, v * 5, 5, seed, 5, 5);
    const fiber = fbm2(u * 50, v * 50, 2, seed + 3, 50, 50);
    mix(out, [146, 112, 70], [216, 192, 148], clamp(cloud * 1.6 - 0.3));
    shade(out, 0.9 + fiber * 0.16);
    out.h = cloud * 0.5 + fiber * 0.3;
    out.rough = 0.88;
  });

export const stoneSurface = (seed: number) => paint(1024, 1024, 4.5, stonePainter(seed));

/** Resina marmolada de los dados. */
export const resinColor = (ctx: CanvasRenderingContext2D, w: number, h: number, seed: number) => {
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h;
    const warp = fbm2(u * 6, v * 6, 4, seed);
    const swirl = fbm2(u * 7 + warp * 4, v * 7 - warp * 3, 4, seed + 9);
    const a = smoothstep(0.35, 0.65, swirl);
    const p = (y * w + x) * 4;
    img.data[p] = lerp(18, 74, a); img.data[p + 1] = lerp(34, 26, a) + 22 * smoothstep(0.62, 0.8, warp);
    img.data[p + 2] = lerp(62, 104, a); img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
};
