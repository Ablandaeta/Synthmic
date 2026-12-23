// Encuadres. En vez de fijar una posición de cámara, cada vista dice qué mirar,
// desde qué ángulo y cuánto tiene que caber: así funciona igual en un móvil vertical.

export interface View {
  target: [number, number, number];
  /** Giro alrededor del mimic (rad, + = desde la derecha) y altura. */
  azimuth: number;
  elevation: number;
  /** Unidades de mundo que deben caber en pantalla. */
  width: number;
  height: number;
  /** Desplaza la imagen (fracción de pantalla) para dejar sitio al texto. */
  shift: [number, number];
  /** Lo mismo en pantallas verticales, donde el ancho es lo que falta. */
  widthTall?: number;
  shiftTall?: [number, number];
}

export const VIEWS = {
  hero: { target: [0, 2.6, 1], azimuth: 0.33, elevation: 0.36, width: 21.5, widthTall: 17.5, height: 13.2, shift: [0.055, 0.115], shiftTall: [0, 0.12] },
  mouth: { target: [0.2, 1.7, 2.4], azimuth: -0.42, elevation: 0.4, width: 11.5, height: 6, shift: [0.2, 0.02], shiftTall: [0, 0.2] },
  eyes: { target: [2.9, 4.2, -0.2], azimuth: 0.2, elevation: 0.3, width: 9.6, height: 4.6, shift: [-0.2, 0.02], shiftTall: [0, 0.2] },
  moods: { target: [1, 3, 1.2], azimuth: -0.24, elevation: 0.4, width: 15.5, height: 8.4, shift: [-0.17, 0.02], shiftTall: [0, 0.2] },
  panel: { target: [-1.9, 4, 0], azimuth: -0.1, elevation: 0.52, width: 13.4, height: 4.6, shift: [0.17, 0], shiftTall: [0, 0.2], widthTall: 11 },
  dice: { target: [-6.9, 0.4, 5.4], azimuth: -0.2, elevation: 1.02, width: 6.6, height: 4, shift: [-0.2, 0.06], shiftTall: [0, 0.2] },
  play: { target: [0, 2.45, 1.1], azimuth: 0, elevation: 0.62, width: 15.9, height: 11.5, shift: [0, 0.03], shiftTall: [0, 0.05] },
} satisfies Record<string, View>;

export type ViewName = keyof typeof VIEWS;
