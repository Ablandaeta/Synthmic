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
    tex.userData.mimeType = 'image/jpeg'; // para el .glb: son opacas y en PNG pesan el triple
    return tex;
  };
  return { map: texture(color, true), normalMap: texture(normal), roughnessMap: texture(rough) };
};

/**
 * Madera modelada en arcilla: surcos anchos tallados con espátula, pintura oscura
 * asentada en el fondo y pincel seco en las crestas.
 */
export const woodSurface = (seed: number, light: RGB, mid: RGB, dark: RGB, { grooves = 13, wet = 0, carve = 1 } = {}) => {
  const knots = [0, 1, 2].map((i) => ({
    u: noise2(i * 7.3, 1.1, seed), v: noise2(i * 3.1, 9.7, seed), s: 0.035 + 0.035 * noise2(i, 4, seed),
  }));
  return paint(1024, 512, 5, (u, v, out) => {
    let bend = (fbm2(u * 3, v * 3, 3, seed, 3, 3) - 0.5) * 0.1;
    let knot = 0;
    for (const k of knots) {
      const du = (u - k.u) * 0.5, dv = v - k.v, r2 = (du * du + dv * dv) / (k.s * k.s);
      bend += Math.exp(-r2) * (dv > 0 ? 0.035 : -0.035);
      knot = Math.max(knot, Math.exp(-r2 / 0.16));
    }
    const y = v + bend;
    // Cada surco tiene principio y fin: el ruido lo abre y lo cierra a lo largo de la tabla.
    const wave = Math.abs(Math.sin(y * grooves * Math.PI));
    const depth = smoothstep(0.32, 0.72, noise2(u * 5, Math.floor(y * grooves + 0.5) * 3.7, seed + 21, 5, 0));
    const groove = Math.pow(1 - wave, 5) * depth;
    const fine = Math.abs(Math.sin((y * grooves * 3 + fbm2(u * 4, y * 5, 2, seed + 4, 4, 0) * 1.4) * Math.PI));
    const scratch = Math.pow(1 - fine, 4) * smoothstep(0.45, 0.8, noise2(u * 9, y * 24, seed + 31, 9, 0));
    const stain = fbm2(u * 3, v * 3, 3, seed + 11, 3, 3);
    const fiber = fbm2(u * 7, y * 60, 2, seed + 3, 7, 0);
    mix(out, mid, light, clamp(stain * 1.5 - 0.25 + (wave - 0.6) * 0.5));
    shade(out, 0.93 + fiber * 0.14);
    toward(out, dark, clamp(groove * 1.15 * carve + scratch * 0.45 * carve + knot * 0.5 * carve));
    out.h = (Math.sqrt(wave) * 0.7 * depth - groove * 1.1 - scratch * 0.35 - knot * 0.7) * carve + fiber * 0.1;
    out.rough = clamp(0.8 - wet * (0.3 + 0.2 * stain) + groove * 0.15);
  });
};

/** Cuero modelado: liso, con manchas suaves de tinte y alguna arruga marcada a mano. */
export const leatherSurface = (seed: number) =>
  paint(512, 512, 2.2, (u, v, out) => {
    const dye = fbm2(u * 3, v * 3, 3, seed + 5, 3, 3);
    const lump = fbm2(u * 9, v * 9, 3, seed + 2, 9, 9);
    const crease = smoothstep(0.55, 0.95, fbm2(u * 5, v * 5, 4, seed + 9, 5, 5)) * 0.8;
    const [f1] = worley2(u * 60, v * 60, seed, 60, 60);
    mix(out, [96, 47, 31], [142, 77, 50], clamp(dye * 1.6 - 0.3));
    shade(out, 0.94 + lump * 0.12);
    toward(out, [62, 28, 18], crease * 0.5);
    out.h = lump * 0.7 + smoothstep(0, 0.5, f1) * 0.1 - crease * 0.3;
    out.rough = clamp(0.5 + (0.5 - dye) * 0.25 + crease * 0.2);
  });

/** Hueso de arcilla: marfil con vetas anchas a lo largo (eje v) y pintura sucia en los surcos. */
export const boneSurface = (seed: number, dirt: number) =>
  paint(512, 512, 3, (u, v, out) => {
    const streak = fbm2(u * 16, v * 2, 3, seed, 16, 2);
    const blot = fbm2(u * 4, v * 4, 3, seed + 7, 4, 4);
    const split = 1 - Math.abs(noise2(u * 9 + blot * 0.35, v * 2, seed + 13, 0, 2) * 2 - 1);
    const crack = smoothstep(0.95, 1, split) * smoothstep(0.62, 0.8, noise2(u * 5, v * 3, seed + 4, 5, 3)) * clamp(dirt * 1.6);
    mix(out, [214, 188, 140], [246, 234, 206], clamp(streak * 1.1 + blot * 0.5 - 0.2));
    toward(out, [156, 114, 68], clamp((0.5 - blot) * 1.6 * dirt + (0.42 - streak) * dirt * 0.8));
    toward(out, [88, 58, 34], crack * 0.75);
    out.h = streak * 0.55 + blot * 0.3 - crack * 1.1;
    out.rough = clamp(0.46 + (0.5 - blot) * 0.25 + crack * 0.25);
  });

/** Piel de cera: bultitos anchos y alguna vena suave. El color lo pone el SDF por vértice. */
export const fleshSurface = (seed: number) =>
  paint(512, 512, 2.2, (u, v, out) => {
    const lump = fbm2(u * 7, v * 7, 3, seed + 3, 7, 7);
    const [f1] = worley2(u * 15, v * 15, seed, 15, 15);
    const dimple = smoothstep(0.24, 0, f1);
    const vein = smoothstep(0.92, 1, 1 - Math.abs(fbm2(u * 4, v * 4, 3, seed + 8, 4, 4) * 2 - 1));
    mix(out, [226, 206, 204], [255, 250, 246], clamp(lump * 1.5 - 0.25));
    toward(out, [186, 104, 108], vein * 0.3 + dimple * 0.25);
    out.h = lump * 0.8 - dimple * 0.35 + vein * 0.15;
    out.rough = clamp(0.4 + lump * 0.14 + dimple * 0.1);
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

/** Muro de piedra modelado a mano: bloques almohadillados con la junta hundida. */
export const stoneSurface = (seed: number) =>
  paint(1024, 1024, 4.5, (u, v, out) => {
    const rows = 5, cols = 3;
    const wu = u + (fbm2(u * 6, v * 6, 2, seed, 6, 6) - 0.5) * 0.035, wv = v + (fbm2(u * 6, v * 6, 2, seed + 40, 6, 6) - 0.5) * 0.03;
    const row = Math.floor(((wv % 1) + 1) % 1 * rows);
    const fv = ((wv * rows) % 1 + 1) % 1;
    const along = wu * cols + (row % 2) * 0.5 + noise2(row * 5.3, 2, seed) * 0.35;
    const col = ((Math.floor(along) % cols) + cols) % cols, fu = ((along % 1) + 1) % 1;
    const edge = Math.min(Math.min(fu, 1 - fu) * 1.5, Math.min(fv, 1 - fv));
    const pillow = smoothstep(0.02, 0.2, edge);
    const tone = noise2(col * 7.7, row * 3.9, seed + 3);
    const lump = fbm2(u * 10, v * 10, 3, seed + 9, 10, 10);
    const chip = smoothstep(0.66, 0.8, fbm2(u * 16, v * 16, 3, seed + 14, 16, 16));
    mix(out, [112, 101, 88], [158, 145, 126], clamp(tone * 0.8 + lump * 0.6 - 0.25));
    toward(out, [72, 61, 51], (1 - pillow) * 0.75);
    toward(out, [98, 86, 73], chip * 0.35);
    out.h = pillow * 1.5 + lump * 0.7 - chip * 0.5;
    out.rough = 0.92;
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
