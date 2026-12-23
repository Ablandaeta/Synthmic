import { initialPatch, type Patch } from './PatchStore';
import { fromUnit, type ParamId } from './params';

export interface Preset { name: string; line: string; patch: Partial<Patch> }

// Los tres bultos de la mejilla derecha.
export const PRESETS: Preset[] = [
  {
    name: 'Growl', line: 'One voice, all throat',
    patch: { wave: 3, voices: 1, glide: 0.06, attack: 0.008, decay: 0.35, sustain: 0.6, release: 0.22, highCut: 950, bite: 5.5, eq1: 5, eq2: 2, eq3: 0, eq4: -4, octave: -1, echo: 0.12, cave: 0.22, mod: 8, wobble: 5, lowCut: 30 },
  },
  {
    name: 'Crypt organ', line: 'Stone walls, wet air',
    patch: { wave: 2, voices: 12, glide: 0, attack: 0.045, decay: 0.4, sustain: 0.85, release: 0.9, highCut: 2600, bite: 0.9, eq1: 3, eq2: -2, eq3: 1, eq4: 0, octave: 0, echo: 0, cave: 0.75, mod: 10, wobble: 6.2, lowCut: 60 },
  },
  {
    name: 'Lullaby', line: 'It only wants you to relax',
    patch: { wave: 1, voices: 12, glide: 0, attack: 0.006, decay: 1.1, sustain: 0.12, release: 1.8, highCut: 6500, bite: 0.7, eq1: 0, eq2: 0, eq3: 2, eq4: 3, octave: 1, echo: 0.55, cave: 0.5, mod: 4, wobble: 3.2, lowCut: 120 },
  },
];

const ROLLED: ParamId[] = ['attack', 'decay', 'sustain', 'release', 'eq1', 'eq2', 'eq3', 'eq4', 'highCut', 'bite', 'wobble', 'echo', 'cave'];

/**
 * Un sonido al azar. Cuanto más alto el dado, más lejos del sonido inicial:
 * un 1 apenas lo mueve y un 20 lo deja irreconocible.
 */
export const patchFromRoll = (roll: number, random = Math.random): Partial<Patch> => {
  const reach = roll / 20;
  const base = initialPatch();
  const patch: Partial<Patch> = { wave: Math.floor(random() * 4), octave: 0, mod: Math.round(random() * 40 * reach) };
  for (const id of ROLLED) {
    const wild = fromUnit(id, random());
    patch[id] = base[id] + (wild - base[id]) * reach;
  }
  const mono = random() < 0.35 * reach + 0.1;
  patch.voices = mono ? 1 : 10;
  patch.glide = mono ? 0.02 + random() * 0.2 : 0;
  // Que siempre se oiga algo: ni ataques eternos ni filtros cerrados del todo.
  patch.attack = Math.min(patch.attack!, 0.5);
  patch.highCut = Math.max(patch.highCut!, 450);
  return patch;
};
