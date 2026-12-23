import { clamp } from '@/three/noise';
import type { RGB, Texel } from '@/three/painters';
import type { Box } from './plan';

// Un bajorrelieve: cada píxel tiene color, altura y brillo. Se modela por capas, como con
// arcilla, y al final se ilumina todo de una vez con una sola lámpara. Por eso el panel plano
// se parece al 3D: son los mismos materiales, aplastados.

/** De arriba a la izquierda, como las velas de la escena. */
const LIGHT = { x: -0.44, y: -0.6, z: 0.668 };
/** Mitad de camino entre la luz y quien mira: ahí brilla. */
const HALF = (() => { const l = Math.hypot(LIGHT.x, LIGHT.y, LIGHT.z + 1); return { x: LIGHT.x / l, y: LIGHT.y / l, z: (LIGHT.z + 1) / l }; })();

export interface Dab extends Texel {
  /** Brillo, 0..1. */
  gloss: number;
  /** Cera: la luz la atraviesa y sus sombras son cálidas, no grises. */
  wax: number;
  /** Cuánto tapa lo de debajo, 0..1. */
  cover: number;
}

export interface Slab extends Box { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }

export class Clay {
  readonly box: Box;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  private color: Float32Array;
  private relief: Float32Array;
  private gloss: Float32Array;
  private wax: Float32Array;
  private alpha: Float32Array;

  constructor(box: Box, scale: number) {
    this.box = box;
    this.scale = scale;
    this.width = Math.round((box.x1 - box.x0) * scale);
    this.height = Math.round((box.y1 - box.y0) * scale);
    const n = this.width * this.height;
    this.color = new Float32Array(n * 3);
    this.relief = new Float32Array(n);
    this.gloss = new Float32Array(n);
    this.wax = new Float32Array(n);
    this.alpha = new Float32Array(n);
  }

  /** Pone una capa dentro de una caja. `dab` rellena color, altura y cobertura de cada punto; con cobertura 0 no toca nada. */
  lay(box: Box, dab: (x: number, y: number, out: Dab, under: number) => void) {
    const { width, scale, color, relief, gloss, wax, alpha } = this;
    const x0 = Math.max(0, Math.floor((box.x0 - this.box.x0) * scale)), x1 = Math.min(width, Math.ceil((box.x1 - this.box.x0) * scale));
    const y0 = Math.max(0, Math.floor((box.y0 - this.box.y0) * scale)), y1 = Math.min(this.height, Math.ceil((box.y1 - this.box.y0) * scale));
    const out: Dab = { r: 0, g: 0, b: 0, h: 0, rough: 1, gloss: 0, wax: 0, cover: 0 };
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
      const i = py * width + px;
      out.cover = 1; out.gloss = 0; out.wax = 0;
      dab(this.box.x0 + (px + 0.5) / scale, this.box.y0 + (py + 0.5) / scale, out, relief[i]);
      const k = out.cover;
      if (k <= 0) continue;
      const q = 1 - k, p = i * 3;
      color[p] = color[p] * q + out.r * k; color[p + 1] = color[p + 1] * q + out.g * k; color[p + 2] = color[p + 2] * q + out.b * k;
      relief[i] = relief[i] * q + out.h * k;
      gloss[i] = gloss[i] * q + out.gloss * k;
      wax[i] = wax[i] * q + out.wax * k;
      alpha[i] = Math.max(alpha[i], k);
    }
  }

  /** Tiñe sin cambiar la forma: manchas, rubor y sombras de contacto. */
  stain(x: number, y: number, rx: number, ry: number, tint: RGB, amount: number) {
    this.wash({ x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry }, (px, py) => {
      const d = Math.hypot((px - x) / rx, (py - y) / ry);
      return d >= 1 ? 0 : amount * (1 - d) * (1 - d) * (1 + 2 * d);
    }, tint);
  }

  wash(box: Box, amount: (x: number, y: number) => number, tint: RGB) {
    const { width, scale, color } = this;
    const x0 = Math.max(0, Math.floor((box.x0 - this.box.x0) * scale)), x1 = Math.min(width, Math.ceil((box.x1 - this.box.x0) * scale));
    const y0 = Math.max(0, Math.floor((box.y0 - this.box.y0) * scale)), y1 = Math.min(this.height, Math.ceil((box.y1 - this.box.y0) * scale));
    for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
      const k = clamp(amount(this.box.x0 + (px + 0.5) / scale, this.box.y0 + (py + 0.5) / scale));
      if (!k) continue;
      const p = (py * width + px) * 3;
      for (let c = 0; c < 3; c++) color[p + c] += (tint[c] - color[p + c]) * k;
    }
  }

  /** Enciende la lámpara. */
  light(): Slab {
    const { width: w, height: h, scale, color, relief, gloss, wax, alpha } = this;
    const data = new Uint8ClampedArray(w * h * 4);
    const near = blur(relief, w, h, Math.round(3 * scale)), far = blur(relief, w, h, Math.round(11 * scale));
    // Hacia la lámpara, para ver si algo la tapa.
    const steps = [2.5, 5, 9, 15, 24, 36].map((d) => ({ dx: Math.round(LIGHT.x * d * scale), dy: Math.round(LIGHT.y * d * scale), rise: (d * LIGHT.z) / Math.hypot(LIGHT.x, LIGHT.y) * 0.72 }));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!alpha[i]) continue;
      const here = relief[i];
      const left = x ? relief[i - 1] : here, right = x < w - 1 ? relief[i + 1] : here;
      const up = y ? relief[i - w] : here, down = y < h - 1 ? relief[i + w] : here;
      const nx = (left - right) * 0.5 * scale, ny = (up - down) * 0.5 * scale;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const facing = (nx * LIGHT.x + ny * LIGHT.y + LIGHT.z) * inv;

      let shade = 0;
      for (const { dx, dy, rise } of steps) {
        const sx = x + dx, sy = y + dy;
        if (sx < 0 || sy < 0 || sx >= w) break;
        shade = Math.max(shade, relief[sy * w + sx] - here - rise);
      }
      const lit = 1 - 0.72 * clamp(shade / 9);
      // Los rincones reciben menos luz de alrededor.
      const nook = clamp(1 - clamp((near[i] - here) / 9) * 0.5 - clamp((far[i] - here) / 26) * 0.5, 0.25);

      const k = wax[i];
      const soft = clamp((facing + 0.35 * k) / (1 + 0.35 * k)) * (lit + (1 - lit) * 0.25 * k);
      const key = 1.02 * soft, fill = (0.33 + 0.08 * (ny * inv + 1)) * nook;
      const shine = Math.max(0, (nx * HALF.x + ny * HALF.y + HALF.z) * inv);
      const glint = gloss[i] * lit * (0.5 * Math.pow(shine, 46) + 0.13 * Math.pow(shine, 9));

      const p = i * 3, q = i * 4;
      data[q] = color[p] * (key * 1.03 + fill * (1 + 0.3 * k)) + 255 * glint;
      data[q + 1] = color[p + 1] * (key * 0.98 + fill * 0.96) + 244 * glint;
      data[q + 2] = color[p + 2] * (key * 0.9 + fill) + 222 * glint;
      data[q + 3] = alpha[i] * 255;
    }
    return { ...this.box, data, width: w, height: h };
  }
}

/** Media en caja, dos pasadas. Tarda lo mismo con cualquier radio. */
const blur = (src: Float32Array, w: number, h: number, r: number) => {
  if (r < 1) return src;
  const pass = (from: Float32Array, to: Float32Array, lines: number, count: number, step: number, jump: number) => {
    for (let l = 0; l < lines; l++) {
      const at = l * jump;
      let sum = from[at] * r;
      for (let i = 0; i <= r; i++) sum += from[at + Math.min(i, count - 1) * step];
      for (let i = 0; i < count; i++) {
        to[at + i * step] = sum / (r * 2 + 1);
        sum += from[at + Math.min(i + r + 1, count - 1) * step] - from[at + Math.max(i - r, 0) * step];
      }
    }
  };
  const half = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let n = 0; n < 2; n++) {
    pass(n ? out : src, half, h, w, 1, w);
    pass(half, out, w, h, w, 1);
  }
  return out;
};
