// Medidas del mimic, sacadas de public/synthmicfrontal.png.
// x: ancho, y: alto, z: hacia quien toca. La mesa está en y = 0.

export const HALF_WIDTH = 6.4; // interior, sin los costados
export const SIDE = 0.62; // grosor de los costados de cuero

export const KEYS = { left: -4.95, right: 5.35, back: 0.62, front: 2.98, top: 1.62 } as const;

/** Panel de control inclinado: x recorre el ancho, v sube desde su borde inferior. */
export const PANEL = { y: 2.95, z: 0.42, length: 2.7, tilt: 0.49 } as const;

/** Convierte píxeles del dibujo frontal en coordenadas del panel. */
export const onPanel = (px: number, py: number): [number, number] => [
  ((px - 1328) / 1910) * 12.7,
  ((632 - py) / 362) * PANEL.length,
];

/** Convierte la x de un diente del dibujo en x del modelo (arriba y abajo tienen perspectiva distinta). */
export const upperX = (px: number) => KEYS.left + ((px - 578) / 1577) * (KEYS.right - KEYS.left);
export const lowerX = (px: number) => KEYS.left + ((px - 505) / 1707) * (KEYS.right - KEYS.left);
