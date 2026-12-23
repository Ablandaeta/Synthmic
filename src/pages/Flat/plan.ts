import { LOWER_TEETH, TOOTH_SCALE, UPPER_TEETH, lowerAt, upperAt } from '@/data/teeth';
import { FIRST_MIDI, LAST_MIDI, isBlackKey } from '@/data/note';
import { EYE_SPOTS, PANEL_SIZE } from '@/synth/panelLayout';

// Las medidas del mimic visto de frente, en píxeles del dibujo. Las comparten lo tallado
// (la madera, el cuero, las encías) y lo que se mueve encima (mandos, teclas, ojos).

export const U = 100; // píxeles por unidad del modelo
export const SIDE = 64; // costados de cuero
export const LID = 92; // la tapa, de canto
export const STRIP = 74; // la tabla de la que nace la encía de arriba
export const KEYBED = 232;
export const BASE = 96; // la tabla de abajo
export const TABLE = 112; // la mesa que asoma por delante: ahí se tumba la lengua

export const PANEL_BOTTOM = LID + PANEL_SIZE.height * U;
export const KEYS_TOP = PANEL_BOTTOM + STRIP;
export const KEYS_BOTTOM = KEYS_TOP + KEYBED;
export const FLOOR = KEYS_BOTTOM + BASE;
export const W = PANEL_SIZE.width * U + SIDE * 2;
export const H = FLOOR + TABLE;
export const KEYS_LEFT = SIDE + 145, KEYS_WIDTH = 1030, KEYS_RIGHT = KEYS_LEFT + KEYS_WIDTH;
export const KEY_TOP = KEYS_TOP - 16, KEY_BOTTOM = KEYS_BOTTOM + 4; // las teclas nacen debajo de la encía
export const WHITES = Array.from({ length: LAST_MIDI - FIRST_MIDI + 1 }, (_, i) => FIRST_MIDI + i).filter((n) => !isBlackKey(n));
export const KEY_STEP = KEYS_WIDTH / WHITES.length;

export const X = (x: number) => SIDE + (x + PANEL_SIZE.width / 2) * U;
export const Y = (v: number) => PANEL_BOTTOM - v * U;

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Las piezas talladas y el trozo del dibujo que ocupa cada una. Muro y mesa son azulejos que se repiten. */
export type Part = 'body' | 'upper' | 'lower' | 'ivory' | 'wall' | 'table';
export const PARTS: Record<Part, Box> = {
  wall: { x0: 0, y0: 0, x1: 640, y1: 640 },
  table: { x0: 0, y0: 0, x1: 760, y1: 300 },
  body: { x0: 0, y0: 0, x1: W, y1: H },
  ivory: { x0: KEYS_LEFT, y0: KEY_TOP, x1: KEYS_RIGHT, y1: KEY_BOTTOM },
  upper: { x0: KEYS_LEFT - 40, y0: KEYS_TOP - 86, x1: KEYS_RIGHT + 40, y1: KEYS_TOP + 96 },
  lower: { x0: KEYS_LEFT - 40, y0: KEYS_TOP - 40, x1: KEYS_RIGHT + 40, y1: KEYS_BOTTOM + 106 },
};

/** Las ruedas de Pitch y Mod, en el cuero junto a las teclas. */
export const CHEEK_WHEEL = { x: (i: number) => SIDE + 42 + i * 58, y: KEYS_TOP + 92, w: 30, h: 122 } as const;
export const LOCK = { x: (KEYS_RIGHT + W - SIDE) / 2 + 4, y: KEYS_TOP + 92 } as const;
export const STRAPS = [X(-2.5), X(1.05)] as const;

export interface Tooth { x: number; length: number; width: number; lean: number; seed: number }
const teethOf = (list: [number, number][], at: (px: number) => number, scale: number): Tooth[] => list.map(([px, len], i) => ({
  x: KEYS_LEFT + at(px) * KEYS_WIDTH, length: len * TOOTH_SCALE * U * scale, width: 11 + len * 0.25, lean: Math.sin(i * 4.1) * 0.11, seed: i + 1,
}));
export const TEETH = { upper: teethOf(UPPER_TEETH, upperAt, 0.94), lower: teethOf(LOWER_TEETH, lowerAt, 0.86) };

/** A qué altura va cada encía. La de abajo se hunde en el centro: por ahí sale la lengua. */
export const TONGUE_X = X(0.02);
export const gumLine = (upper: boolean, x: number) => {
  const k = (x - KEYS_LEFT) / KEYS_WIDTH;
  if (upper) return KEYS_TOP - 15 - 5 * Math.exp(-(((k - 0.52) / 0.3) ** 2));
  const dip = Math.exp(-(((x - TONGUE_X) / 46) ** 4));
  return KEYS_BOTTOM + 30 + 9 * Math.exp(-(((k - 0.5) / 0.28) ** 4)) + 16 * dip;
};

export const EYES = [
  { x: X(EYE_SPOTS.big.x), y: Y(EYE_SPOTS.big.v), a: 35, b: 23, r: 37 },
  { x: X(EYE_SPOTS.small.x), y: Y(EYE_SPOTS.small.v), a: 26.5, b: 16.5, r: 27 },
] as const;
