import { PANEL_SIZE } from '@/synth/panelLayout';
import { lowerAt, upperAt } from '@/data/teeth';

// Medidas del mimic, sacadas de public/synthmicfrontal.png.
// x: ancho, y: alto, z: hacia quien toca. La mesa está en y = 0.

export const HALF_WIDTH = PANEL_SIZE.width / 2; // interior, sin los costados
export const SIDE = 0.62; // grosor de los costados de cuero

export const KEYS = { left: -4.95, right: 5.35, back: 0.62, front: 2.98, top: 1.62 } as const;

/** Panel de control inclinado: x recorre el ancho, v sube desde su borde inferior. */
export const PANEL = { y: 2.95, z: 0.42, length: PANEL_SIZE.height, tilt: 0.49 } as const;

/** Convierte la x de un diente del dibujo en x del modelo. */
export const upperX = (px: number) => KEYS.left + upperAt(px) * (KEYS.right - KEYS.left);
export const lowerX = (px: number) => KEYS.left + lowerAt(px) * (KEYS.right - KEYS.left);

/** Las tablas que hacen de labios: su veta tiene que seguir en la carne que crece sobre ellas. */
export const LIP = {
  upper: { y: 2.52, z: 0.48, half: 0.47, depth: 0.1, tilt: 0.2 },
  lower: { y: 0.41, z: 3.2, half: 0.38, depth: 0.15, tilt: 0 },
} as const;
