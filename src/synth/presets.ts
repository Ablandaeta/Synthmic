import { initialPatch, type Patch } from './PatchStore';
import { PARAMS, fromUnit, type ParamId } from './params';

export interface Preset { name: string; line: string; patch: Partial<Patch> }

/** El ecualizador en plano: los sonidos se hacen en la garganta, no aquí. */
const FLAT_EQ = { eq1: 0, eq2: 0, eq3: 0, eq4: 0, lowCut: PARAMS.lowCut.initial, highCut: PARAMS.highCut.initial };

// Los tres botones de hueso del panel.
export const PRESETS: Preset[] = [
  {
    name: 'Growl', line: 'One voice, all throat. Move Mod to make it talk',
    patch: {
      ...FLAT_EQ, wave: 3, voices: 1, glide: 0.05, octave: -1, fat: 0.5, sub: 0.65, breath: 0.12,
      attack: 0.006, decay: 0.4, sustain: 0.7, release: 0.2, open: 420, bite: 9, gulp: 0.62, snap: 0.32,
      talk: 0.55, mod: 45, wobble: 5, echo: 0.1, cave: 0.24, width: 0.25,
    },
  },
  {
    name: 'Crypt choir', line: 'Stone walls, wet air, too many mouths',
    patch: {
      ...FLAT_EQ, wave: 3, voices: 12, glide: 0, octave: 0, fat: 0.7, sub: 0.35, breath: 0.42,
      attack: 0.16, decay: 0.5, sustain: 0.9, release: 1.3, open: 5200, bite: 0.7, gulp: 0.08, snap: 0.6,
      talk: 0.85, mod: 38, wobble: 5.6, echo: 0.06, cave: 0.78, width: 0.85,
    },
  },
  {
    name: 'Lullaby', line: 'It only wants you to relax',
    patch: {
      ...FLAT_EQ, wave: 1, voices: 12, glide: 0, octave: 1, fat: 0.18, sub: 0.12, breath: 0.16,
      attack: 0.005, decay: 1.2, sustain: 0.08, release: 1.8, open: 900, bite: 3, gulp: 0.55, snap: 0.5,
      talk: 0, mod: 5, wobble: 3.2, echo: 0.5, cave: 0.52, width: 0.9,
    },
  },
];

const ROLLED: ParamId[] = ['attack', 'decay', 'sustain', 'release', 'eq1', 'eq2', 'eq3', 'eq4', 'open', 'bite', 'gulp', 'snap', 'fat', 'sub', 'breath', 'wobble', 'echo', 'cave', 'width'];

/**
 * Un sonido al azar. Cuanto más alto el dado, más lejos del sonido inicial:
 * un 1 apenas lo mueve y un 20 lo deja irreconocible.
 */
export const patchFromRoll = (roll: number, random = Math.random): Partial<Patch> => {
  const reach = roll / 20;
  const base = initialPatch();
  const patch: Partial<Patch> = {
    wave: Math.floor(random() * 4), octave: 0, mod: Math.round(random() * 100 * reach), highCut: base.highCut, lowCut: base.lowCut,
    // Los dados altos lo hacen hablar.
    talk: random() < reach * 0.7 ? 0.3 + random() * 0.6 : 0,
  };
  for (const id of ROLLED) {
    const wild = fromUnit(id, random());
    patch[id] = base[id] + (wild - base[id]) * reach;
  }
  const mono = random() < 0.35 * reach + 0.1;
  patch.voices = mono ? 1 : 10;
  patch.glide = mono ? 0.02 + random() * 0.2 : 0;
  // Que siempre se oiga algo: ni ataques eternos ni filtros cerrados del todo.
  patch.attack = Math.min(patch.attack!, 0.5);
  patch.open = Math.max(patch.open!, 260);
  return patch;
};
