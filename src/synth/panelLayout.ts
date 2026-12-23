import type { ParamId } from './params';

// Dónde va cada cosa del panel. La vista 2D (#flat) y el modelo 3D leen esta misma
// tabla: mover un control aquí lo mueve en los dos sitios.
//
// Se lee de izquierda a derecha, como viaja el sonido: voz → forma → tono → efectos → salida.
// x: ancho, con 0 en el centro. v: alto, con 0 en el borde de abajo.

export const PANEL_SIZE = { width: 12.8, height: 3.1 } as const;

export type ControlKind = 'knob' | 'fader' | 'wheel' | 'lever' | 'toggle';

export interface Placement {
  id: ParamId;
  kind: ControlKind;
  label: string;
  x: number;
  v: number;
  /** Alto del rótulo. */
  labelV: number;
  /** Recorrido del deslizador, desde `v` hacia arriba. */
  travel?: number;
  scale?: number;
  /** Anillo de carne alrededor. */
  fleshy?: number;
}

const ROW = 2.28, ROW_LABEL = 1.8; // perillas de arriba
const LOW = 0.92, LOW_LABEL = 0.3; // fila de abajo a la izquierda
const DECK = 0.86, DECK_LABEL = 0.2; // tabla inferior derecha

const fader = (id: ParamId, label: string, x: number, travel: number): Placement =>
  ({ id, kind: 'fader', label, x, v: 0.56, labelV: 0.28, travel });

export const PLACEMENTS: Placement[] = [
  { id: 'wave', kind: 'knob', label: 'WAVE', x: -5.78, v: ROW, labelV: ROW_LABEL },
  { id: 'voices', kind: 'knob', label: 'VOICES', x: -5.05, v: ROW, labelV: ROW_LABEL },
  { id: 'glide', kind: 'knob', label: 'GLIDE', x: -4.32, v: ROW, labelV: ROW_LABEL },
  { id: 'octave', kind: 'lever', label: 'OCTAVE', x: -5.78, v: LOW, labelV: LOW_LABEL },
  { id: 'hold', kind: 'toggle', label: 'HOLD', x: -5.05, v: LOW, labelV: LOW_LABEL },
  { id: 'tongue', kind: 'toggle', label: 'TONGUE', x: -4.32, v: LOW, labelV: LOW_LABEL },

  fader('attack', 'ATTACK', -3.52, 1.75),
  fader('decay', 'DECAY', -2.94, 1.75),
  fader('sustain', 'SUSTAIN', -2.36, 1.75),
  fader('release', 'RELEASE', -1.78, 1.75),

  { id: 'lowCut', kind: 'knob', label: 'LOW CUT', x: -1.0, v: ROW, labelV: ROW_LABEL },
  { id: 'highCut', kind: 'knob', label: 'HIGH CUT', x: -0.28, v: ROW, labelV: ROW_LABEL },
  { id: 'bite', kind: 'knob', label: 'BITE', x: 0.44, v: ROW, labelV: ROW_LABEL },
  fader('eq1', '100', -1.0, 0.9),
  fader('eq2', '500', -0.52, 0.9),
  fader('eq3', '2K', -0.04, 0.9),
  fader('eq4', '5K', 0.44, 0.9),

  { id: 'wobble', kind: 'knob', label: 'WOBBLE', x: 1.22, v: DECK, labelV: DECK_LABEL },
  { id: 'echo', kind: 'wheel', label: 'ECHO', x: 1.86, v: DECK, labelV: DECK_LABEL },
  { id: 'cave', kind: 'wheel', label: 'CAVE', x: 2.4, v: DECK, labelV: DECK_LABEL },
  { id: 'temper', kind: 'knob', label: 'TEMPER', x: 3.06, v: DECK, labelV: DECK_LABEL },
  { id: 'volume', kind: 'knob', label: 'VOLUME', x: 5.9, v: DECK, labelV: DECK_LABEL, scale: 1.12, fleshy: 0.31 },
];

/** Las ruedas de expresión se quedan junto a las teclas, a mano izquierda. */
export const CHEEK_WHEELS: { id: ParamId; label: string }[] = [
  { id: 'pitch', label: 'PITCH' },
  { id: 'mod', label: 'MOD' },
];

export interface Section { title: string; x0: number; x1: number; v: number }

export const SECTIONS: Section[] = [
  { title: 'Voice', x0: -6.1, x1: -4.0, v: 2.8 },
  { title: 'Shape', x0: -3.76, x1: -1.54, v: 2.8 },
  { title: 'Tone', x0: -1.28, x1: 0.72, v: 2.8 },
  { title: 'Effects', x0: 0.98, x1: 2.62, v: 1.58 },
  { title: 'Beast', x0: 2.8, x1: 4.16, v: 1.58 },
  { title: 'Sounds', x0: 4.34, x1: 5.26, v: 1.58 },
];

/** Botones de hueso con los sonidos guardados, en el orden de PRESETS. */
export const PRESET_BUTTONS = [1.2, 0.8, 0.4].map((v, i) => ({ x: 4.52, v, label: ['GROWL', 'CRYPT', 'LULLABY'][i] }));

/** Tablas de madera: una grande a la izquierda y dos a la derecha, como en el dibujo. */
const SPLIT = 0.86, SHELF = 1.9, EDGE = PANEL_SIZE.width / 2;
export const BOARDS = [
  { x0: -EDGE, x1: SPLIT, v0: 0, v1: PANEL_SIZE.height, grain: [0.1, 0.05] },
  { x0: SPLIT, x1: EDGE, v0: SHELF, v1: PANEL_SIZE.height, grain: [0.55, 0.4] },
  { x0: SPLIT, x1: EDGE, v0: 0, v1: SHELF, grain: [0.3, 0.72] },
] as const;

export const SCREWS: [number, number][] = [
  [-6.22, 2.95], [-6.22, 0.14], [-3.88, 0.14], [-3.88, 2.95], [-1.4, 0.14], [-1.4, 2.95], [0.72, 0.14],
  [2.6, 2.95], [2.6, 2.04], [6.22, 2.95], [6.22, 2.04],
  [1.0, 1.77], [2.71, 1.77], [4.25, 1.77], [5.36, 0.14], [6.22, 1.76],
];

export const LOGO = { x: 4.35, v: 2.5, width: 3.0 } as const;

/** Los dos ojos: el grande manda; el pequeño vigila la perilla del carácter. */
export const EYE_SPOTS = { big: { x: 1.72, v: 2.42 }, small: { x: 3.76, v: 0.88 } } as const;
