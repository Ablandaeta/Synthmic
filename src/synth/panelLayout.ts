import type { ParamId } from './params';

// Dónde va cada cosa del panel. La vista 2D (#flat) y el modelo 3D leen esta misma
// tabla: mover un control aquí lo mueve en los dos sitios.
//
// Se lee de izquierda a derecha, como viaja el sonido: voz → forma → garganta → efectos → salida.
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
const UP = 1.13, UP_LABEL = 0.79, DOWN = 0.5; // la misma tabla, a dos pisos
const SMALL = 0.8; // perillas de los dos pisos

const fader = (id: ParamId, label: string, x: number): Placement =>
  ({ id, kind: 'fader', label, x, v: 0.56, labelV: 0.28, travel: 1.75 });

export const PLACEMENTS: Placement[] = [
  { id: 'wave', kind: 'knob', label: 'WAVE', x: -5.8, v: ROW, labelV: ROW_LABEL },
  { id: 'fat', kind: 'knob', label: 'FAT', x: -5.08, v: ROW, labelV: ROW_LABEL },
  { id: 'sub', kind: 'knob', label: 'SUB', x: -4.36, v: ROW, labelV: ROW_LABEL },
  { id: 'breath', kind: 'knob', label: 'BREATH', x: -3.64, v: ROW, labelV: ROW_LABEL },
  { id: 'octave', kind: 'lever', label: 'OCTAVE', x: -5.8, v: LOW, labelV: LOW_LABEL },
  { id: 'voices', kind: 'knob', label: 'VOICES', x: -5.08, v: LOW - 0.08, labelV: LOW_LABEL },
  { id: 'glide', kind: 'knob', label: 'GLIDE', x: -4.36, v: LOW - 0.08, labelV: LOW_LABEL },
  { id: 'hold', kind: 'toggle', label: 'HOLD', x: -3.64, v: LOW, labelV: LOW_LABEL },

  fader('attack', 'ATTACK', -2.86),
  fader('decay', 'DECAY', -2.3),
  fader('sustain', 'SUSTAIN', -1.74),
  fader('release', 'RELEASE', -1.18),

  fader('open', 'OPEN', -0.6),
  fader('bite', 'BITE', -0.18),
  fader('gulp', 'GULP', 0.24),
  fader('snap', 'SNAP', 0.66),

  { id: 'wobble', kind: 'knob', label: 'WOBBLE', x: 1.26, v: UP, labelV: UP_LABEL, scale: SMALL },
  { id: 'width', kind: 'knob', label: 'WIDTH', x: 1.26, v: DOWN, labelV: DECK_LABEL - 0.04, scale: SMALL },
  { id: 'echo', kind: 'wheel', label: 'ECHO', x: 1.86, v: DECK, labelV: DECK_LABEL },
  { id: 'cave', kind: 'wheel', label: 'CAVE', x: 2.38, v: DECK, labelV: DECK_LABEL },
  { id: 'temper', kind: 'knob', label: 'TEMPER', x: 2.88, v: UP, labelV: UP_LABEL, scale: SMALL },
  { id: 'talk', kind: 'knob', label: 'TALK', x: 2.88, v: DOWN, labelV: DECK_LABEL - 0.04, scale: SMALL },
  { id: 'tongue', kind: 'toggle', label: 'TONGUE', x: 4.28, v: UP, labelV: UP_LABEL, scale: 0.74 },
  { id: 'answer', kind: 'toggle', label: 'ANSWER', x: 4.28, v: DOWN, labelV: DECK_LABEL - 0.04, scale: 0.74 },
  { id: 'volume', kind: 'knob', label: 'VOLUME', x: 5.98, v: DECK, labelV: DECK_LABEL, scale: 1.08, fleshy: 0.3 },
];

/** No caben todos: el ecualizador vive solo en el cajón Controls. */
export const DRAWER_ONLY: ParamId[] = ['lowCut', 'highCut', 'eq1', 'eq2', 'eq3', 'eq4'];

/** El botón del estómago, encima del volumen: un anillo de carne con un hueso dentro. */
export const EAT_BUTTON = { x: 5.88, v: 2.6, label: 'EAT', labelV: 2.03, fleshy: 0.23 } as const;

/** Las ruedas de expresión se quedan junto a las teclas, a mano izquierda. */
export const CHEEK_WHEELS: { id: ParamId; label: string }[] = [
  { id: 'pitch', label: 'PITCH' },
  { id: 'mod', label: 'MOD' },
];

export interface Section { title: string; x0: number; x1: number; v: number }

export const SECTIONS: Section[] = [
  { title: 'Voice', x0: -6.12, x1: -3.3, v: 2.8 },
  { title: 'Shape', x0: -3.08, x1: -0.98, v: 2.8 },
  { title: 'Throat', x0: -0.8, x1: 0.78, v: 2.8 },
  { title: 'Effects', x0: 0.98, x1: 2.58, v: 1.58 },
  { title: 'Beast', x0: 2.68, x1: 4.46, v: 1.58 },
  { title: 'Sounds', x0: 4.6, x1: 5.46, v: 1.58 },
];

/** Botones de hueso con los sonidos guardados, en el orden de PRESETS. */
export const PRESET_BUTTONS = [1.2, 0.8, 0.4].map((v, i) => ({ x: 4.76, v, label: ['GROWL', 'CRYPT', 'LULLABY'][i] }));

/** Tablas de madera: una grande a la izquierda y dos a la derecha, como en el dibujo. */
const SPLIT = 0.86, SHELF = 1.9, EDGE = PANEL_SIZE.width / 2;
export const BOARDS = [
  { x0: -EDGE, x1: SPLIT, v0: 0, v1: PANEL_SIZE.height, grain: [0.1, 0.05] },
  { x0: SPLIT, x1: EDGE, v0: SHELF, v1: PANEL_SIZE.height, grain: [0.55, 0.4] },
  { x0: SPLIT, x1: EDGE, v0: 0, v1: SHELF, grain: [0.3, 0.72] },
] as const;

export const SCREWS: [number, number][] = [
  [-6.22, 2.95], [-6.22, 0.14], [-3.2, 0.14], [-3.2, 2.95], [-0.89, 0.12], [-0.89, 2.95], [0.72, 0.1],
  [2.6, 2.95], [2.6, 2.04], [6.24, 2.98], [6.24, 2.02],
  [1.0, 1.77], [2.65, 1.77], [4.53, 1.77], [5.42, 0.14], [6.22, 1.76],
];

export const LOGO = { x: 4.12, v: 2.5, width: 2.72 } as const;

/** Los dos ojos: el grande manda; el pequeño vigila la perilla del carácter. */
export const EYE_SPOTS = { big: { x: 1.72, v: 2.42 }, small: { x: 3.58, v: 0.86 } } as const;
