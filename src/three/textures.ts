import * as THREE from 'three';
import { clamp, fbm2, lerp, noise2, smoothstep, worley2 } from './noise';

// Texturas pintadas píxel a píxel: color, relieve y brillo salen de la misma función,
// así la grieta que se ve oscura también está hundida y es mate.

export interface Surface {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

interface Texel { r: number; g: number; b: number; h: number; rough: number }
type Painter = (u: number, v: number, out: Texel) => void;
type RGB = [number, number, number];

const mix = (out: Texel, a: RGB, b: RGB, t: number) => {
  out.r = lerp(a[0], b[0], t); out.g = lerp(a[1], b[1], t); out.b = lerp(a[2], b[2], t);
};
const shade = (out: Texel, k: number) => { out.r *= k; out.g *= k; out.b *= k; };
const toward = (out: Texel, c: RGB, t: number) => {
  out.r = lerp(out.r, c[0], t); out.g = lerp(out.g, c[1], t); out.b = lerp(out.b, c[2], t);
};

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
    return tex;
  };
  return { map: texture(color, true), normalMap: texture(normal), roughnessMap: texture(rough) };
};

/** Madera vieja y seca: veta estirada, nudos y grietas profundas. */
export const woodSurface = (seed: number, light: RGB, mid: RGB, dark: RGB, wet = 0) => {
  const knots = [0, 1, 2].map((i) => ({
    u: noise2(i * 7.3, 1.1, seed), v: noise2(i * 3.1, 9.7, seed), s: 0.03 + 0.04 * noise2(i, 4, seed),
  }));
  return paint(1024, 512, 3.2, (u, v, out) => {
    let bend = (fbm2(u * 4, v * 4, 3, seed, 4, 4) - 0.5) * 0.06;
    let knot = 0;
    for (const k of knots) {
      const du = (u - k.u) * 0.55, dv = v - k.v;
      const g = Math.exp(-(du * du + dv * dv) / (k.s * k.s));
      bend += g * (dv > 0 ? 0.03 : -0.03);
      knot = Math.max(knot, Math.exp(-(du * du + dv * dv) / (k.s * k.s * 0.12)));
    }
    const y = v + bend;
    const fiber = fbm2(u * 6, y * 96, 3, seed + 3, 6, 0);
    const band = 0.5 + 0.5 * Math.sin((y * 15 + fbm2(u * 3, y * 6, 3, seed + 5, 3, 0) * 3) * Math.PI * 2);
    const stain = fbm2(u * 3, v * 3, 4, seed + 11, 3, 3);
    const split = 1 - Math.abs(noise2(u * 5, y * 26, seed + 21, 5, 0) * 2 - 1);
    const crack = smoothstep(0.955, 0.995, split) * smoothstep(0.42, 0.62, noise2(u * 6, y * 9, seed + 31, 6, 0));
    mix(out, mid, light, clamp(fiber * 0.75 + stain * 0.55 - 0.15));
    toward(out, dark, clamp(band * band * 0.42 + (0.45 - stain) * 0.7 + (0.5 - fiber) * 0.6));
    toward(out, [dark[0] * 0.3, dark[1] * 0.28, dark[2] * 0.26], clamp(crack * 0.95 + knot * 0.75));
    out.h = fiber * 0.55 - band * 0.16 - crack * 1.6 - knot * 0.35;
    out.rough = clamp(0.92 - fiber * 0.16 - wet * (0.35 + 0.25 * stain) + crack * 0.2);
  });
};

/** Cuero curtido: poro fino, arrugas y zonas gastadas por el roce. */
export const leatherSurface = (seed: number) =>
  paint(512, 512, 1.5, (u, v, out) => {
    const [f1, f2] = worley2(u * 46, v * 46, seed, 46, 46);
    const pore = smoothstep(0.02, 0.34, f2 - f1);
    const wear = fbm2(u * 4, v * 4, 5, seed + 5, 4, 4);
    const crease = 1 - Math.abs(fbm2(u * 7, v * 7, 3, seed + 9, 7, 7) * 2 - 1);
    const fold = smoothstep(0.9, 1, crease);
    mix(out, [64, 34, 22], [142, 86, 54], clamp(wear * 1.7 - 0.38));
    shade(out, 0.84 + pore * 0.18);
    toward(out, [36, 19, 13], fold * 0.55);
    out.h = pore * 0.34 + wear * 0.5 - fold * 0.5;
    out.rough = clamp(0.62 - wear * 0.2 + (1 - pore) * 0.2);
  });

/** Hueso: marfil con vetas sucias a lo largo (eje v) y fisuras finas. */
export const boneSurface = (seed: number, dirt: number) =>
  paint(512, 512, 2.4, (u, v, out) => {
    const streak = fbm2(u * 34, v * 3, 4, seed, 34, 3);
    const blot = fbm2(u * 5, v * 5, 4, seed + 7, 5, 5);
    const split = 1 - Math.abs(noise2(u * 13 + blot * 1.4, v * 3, seed + 13, 0, 3) * 2 - 1);
    const crack = smoothstep(0.97, 1, split) * smoothstep(0.62, 0.8, noise2(u * 9, v * 6, seed + 4, 9, 6));
    mix(out, [196, 170, 124], [240, 228, 200], clamp(streak * 0.9 + blot * 0.6 - 0.2));
    toward(out, [122, 88, 50], clamp((0.52 - blot) * 2.2 * dirt + (0.42 - streak) * dirt));
    toward(out, [58, 38, 22], crack * 0.85);
    out.h = streak * 0.4 + blot * 0.35 - crack * 1.2;
    out.rough = clamp(0.5 + (0.5 - blot) * 0.35 + crack * 0.3);
  });

/** Relieve de piel húmeda: el color lo pone el SDF por vértice; esto añade poros y venas. */
export const fleshSurface = (seed: number) =>
  paint(512, 512, 3, (u, v, out) => {
    const [f1, f2] = worley2(u * 22, v * 22, seed, 22, 22);
    const cell = smoothstep(0, 0.5, f2 - f1);
    const lump = fbm2(u * 9, v * 9, 4, seed + 3, 9, 9);
    const vein = smoothstep(0.9, 1, 1 - Math.abs(fbm2(u * 6, v * 6, 4, seed + 8, 6, 6) * 2 - 1));
    mix(out, [205, 178, 178], [255, 246, 240], clamp(lump * 1.5 - 0.25));
    shade(out, 0.86 + cell * 0.14);
    toward(out, [150, 60, 74], vein * 0.4);
    out.h = cell * 0.22 + lump * 0.8 + vein * 0.2;
    out.rough = clamp(0.34 + (1 - cell) * 0.2 + lump * 0.12);
  });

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
