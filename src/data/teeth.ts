// Posición y largo (px) de cada diente, medidos sobre public/synthmicfrontal.png.
// Los comparten el dibujo 2D y el modelo 3D: es la misma dentadura.

export const UPPER_TEETH: [number, number][] = [
  [598, 34], [643, 44], [690, 52], [745, 56], [815, 92], [872, 74], [927, 78], [982, 92], [1045, 128], [1133, 126], [1197, 98],
  [1282, 138], [1362, 82], [1420, 76], [1492, 130], [1570, 118], [1645, 122], [1723, 88], [1795, 88], [1866, 82], [1932, 52], [1980, 44], [2028, 42], [2080, 40], [2127, 36],
];
export const LOWER_TEETH: [number, number][] = [
  [530, 92], [587, 62], [647, 44], [703, 80], [765, 62], [833, 56], [895, 74], [977, 142], [1065, 130], [1152, 132], [1216, 92],
  [1420, 86], [1463, 84], [1545, 152], [1637, 154], [1718, 52], [1785, 68], [1857, 52], [1928, 64], [2002, 48], [2085, 78], [2170, 88],
];

/** Dónde cae cada diente a lo largo de la boca, de 0 a 1. Arriba y abajo tienen perspectiva distinta. */
export const upperAt = (px: number) => (px - 578) / 1577;
export const lowerAt = (px: number) => (px - 505) / 1707;
/** De píxeles del dibujo a unidades del modelo. */
export const TOOTH_SCALE = 0.0066;
