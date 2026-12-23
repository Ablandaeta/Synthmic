import { clamp, fbm2, lerp, noise2, smoothstep, worley2 } from './noise';

// Los materiales del mimic como funciones puras: dado un punto, su color y su relieve.
// No saben de 3D. textures.ts las convierte en texturas y el panel plano (#flat) las talla.

/** Lo que un pintor dice de un punto: color, altura y lo mate que es. */
export interface Texel { r: number; g: number; b: number; h: number; rough: number }
export type Painter = (u: number, v: number, out: Texel) => void;
export type RGB = [number, number, number];

export const mix = (out: Texel, a: RGB, b: RGB, t: number) => {
  out.r = lerp(a[0], b[0], t); out.g = lerp(a[1], b[1], t); out.b = lerp(a[2], b[2], t);
};
export const shade = (out: Texel, k: number) => { out.r *= k; out.g *= k; out.b *= k; };
export const toward = (out: Texel, c: RGB, t: number) => {
  out.r = lerp(out.r, c[0], t); out.g = lerp(out.g, c[1], t); out.b = lerp(out.b, c[2], t);
};

/**
 * Madera modelada en arcilla: surcos anchos tallados con espátula, pintura oscura
 * asentada en el fondo y pincel seco en las crestas.
 */
export const woodPainter = (seed: number, light: RGB, mid: RGB, dark: RGB, { grooves = 13, wet = 0, carve = 1 } = {}): Painter => {
  const knots = [0, 1, 2].map((i) => ({
    u: noise2(i * 7.3, 1.1, seed), v: noise2(i * 3.1, 9.7, seed), s: 0.035 + 0.035 * noise2(i, 4, seed),
  }));
  return (u, v, out) => {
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
  };
};

/** Cuero modelado: liso, con manchas suaves de tinte y alguna arruga marcada a mano. */
export const leatherPainter = (seed: number): Painter =>
  (u, v, out) => {
    const dye = fbm2(u * 3, v * 3, 3, seed + 5, 3, 3);
    const lump = fbm2(u * 9, v * 9, 3, seed + 2, 9, 9);
    const crease = smoothstep(0.55, 0.95, fbm2(u * 5, v * 5, 4, seed + 9, 5, 5)) * 0.8;
    const [f1] = worley2(u * 60, v * 60, seed, 60, 60);
    mix(out, [96, 47, 31], [142, 77, 50], clamp(dye * 1.6 - 0.3));
    shade(out, 0.94 + lump * 0.12);
    toward(out, [62, 28, 18], crease * 0.5);
    out.h = lump * 0.7 + smoothstep(0, 0.5, f1) * 0.1 - crease * 0.3;
    out.rough = clamp(0.5 + (0.5 - dye) * 0.25 + crease * 0.2);
  };

/** Hueso de arcilla: marfil con vetas anchas a lo largo (eje v) y pintura sucia en los surcos. */
export const bonePainter = (seed: number, dirt: number): Painter =>
  (u, v, out) => {
    const streak = fbm2(u * 16, v * 2, 3, seed, 16, 2);
    const blot = fbm2(u * 4, v * 4, 3, seed + 7, 4, 4);
    const split = 1 - Math.abs(noise2(u * 9 + blot * 0.35, v * 2, seed + 13, 0, 2) * 2 - 1);
    const crack = smoothstep(0.95, 1, split) * smoothstep(0.62, 0.8, noise2(u * 5, v * 3, seed + 4, 5, 3)) * clamp(dirt * 1.6);
    mix(out, [214, 188, 140], [246, 234, 206], clamp(streak * 1.1 + blot * 0.5 - 0.2));
    toward(out, [156, 114, 68], clamp((0.5 - blot) * 1.6 * dirt + (0.42 - streak) * dirt * 0.8));
    toward(out, [88, 58, 34], crack * 0.75);
    out.h = streak * 0.55 + blot * 0.3 - crack * 1.1;
    out.rough = clamp(0.46 + (0.5 - blot) * 0.25 + crack * 0.25);
  };

/** Piel de cera: bultitos anchos y alguna vena suave. El color lo pone el SDF por vértice. */
export const fleshPainter = (seed: number): Painter =>
  (u, v, out) => {
    const lump = fbm2(u * 7, v * 7, 3, seed + 3, 7, 7);
    const [f1] = worley2(u * 15, v * 15, seed, 15, 15);
    const dimple = smoothstep(0.24, 0, f1);
    const vein = smoothstep(0.92, 1, 1 - Math.abs(fbm2(u * 4, v * 4, 3, seed + 8, 4, 4) * 2 - 1));
    mix(out, [226, 206, 204], [255, 250, 246], clamp(lump * 1.5 - 0.25));
    toward(out, [186, 104, 108], vein * 0.3 + dimple * 0.25);
    out.h = lump * 0.8 - dimple * 0.35 + vein * 0.15;
    out.rough = clamp(0.4 + lump * 0.14 + dimple * 0.1);
  };

/** Muro de piedra modelado a mano: bloques almohadillados con la junta hundida. */
export const stonePainter = (seed: number): Painter =>
  (u, v, out) => {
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
  };

/** La tabla de los mandos y la del cofre: las mismas en 3D y en plano. */
export const boardPainter = () => woodPainter(12, [166, 148, 121], [136, 117, 91], [82, 62, 45], { grooves: 17, carve: 0.5 });
export const plankPainter = () => woodPainter(7, [160, 142, 116], [126, 107, 83], [60, 44, 32]);

export const IRIS = 0.7; // radio del iris respecto al de la bola

/** El globo del ojo visto de frente, en RGBA: iris de reptil, anillo oscuro y blanco con venas. */
export const irisPixels = (size: number) => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2;
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const t = d / IRIS;
    const turn = (a / Math.PI + 1) / 2;
    // Fibras finas que nacen en la pupila y se abren, con grietas oscuras entre ellas.
    const fiber = fbm2(turn * 72, d * 3.4, 3, 9, 72, 0), strand = fbm2(turn * 26, d * 7, 3, 21, 26, 0);
    const crypt = smoothstep(0.56, 0.72, strand) * smoothstep(0.3, 0.55, t) * (1 - smoothstep(0.82, 0.95, t));
    let r = lerp(226, 104, clamp(t * 1.02)), g = lerp(214, 146, clamp(t * 1.02)), b = lerp(56, 26, clamp(t));
    const k = 0.5 + fiber * 0.95 - crypt * 0.42;
    r *= k; g *= k; b *= k;
    // Corona dorada y dentada alrededor de la pupila.
    const ragged = 0.42 + (noise2(turn * 34, 3, 5, 34) - 0.5) * 0.16;
    const gold = (1 - smoothstep(ragged - 0.05, ragged + 0.07, t)) * 0.75;
    r = lerp(r, 246 * (0.62 + fiber * 0.6), gold); g = lerp(g, 178 * (0.55 + fiber * 0.7), gold); b = lerp(b, 38, gold);
    // Anillo oscuro donde el iris se hunde en el blanco.
    const limbal = smoothstep(0.74, 0.98, t);
    r = lerp(r, 20, limbal); g = lerp(g, 27, limbal); b = lerp(b, 10, limbal);
    const white = smoothstep(0.985, 1.05, t);
    if (white > 0) {
      const vein = smoothstep(0.88, 1, 1 - Math.abs(noise2(a * 7 + fbm2(dx * 6, dy * 6, 3, 3) * 3, d * 5, 6) * 2 - 1));
      const far = smoothstep(1.0, 1.42, t);
      r = lerp(r, lerp(lerp(226, 188, far), 168, vein * 0.8), white);
      g = lerp(g, lerp(lerp(206, 122, far), 52, vein * 0.8), white);
      b = lerp(b, lerp(lerp(158, 92, far), 40, vein * 0.8), white);
    }
    const p = (y * size + x) * 4;
    data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = 255;
  }
  return data;
};
