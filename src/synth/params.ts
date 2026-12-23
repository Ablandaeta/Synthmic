import type { AudioEngine } from '@/audio/AudioEngine';

// Una sola tabla describe cada control: el modelo 3D, el cajón de controles
// accesible y los presets leen de aquí, así nunca se contradicen.

export type ParamId =
  | 'attack' | 'decay' | 'sustain' | 'release'
  | 'eq1' | 'eq2' | 'eq3' | 'eq4'
  | 'lowCut' | 'highCut' | 'bite' | 'glide'
  | 'voices' | 'wave' | 'wobble' | 'volume'
  | 'echo' | 'cave' | 'pitch' | 'mod'
  | 'octave' | 'hold' | 'tongue' | 'temper';

export interface ParamDef {
  label: string;
  /** Qué hace, en una frase corta. */
  hint: string;
  min: number;
  max: number;
  initial: number;
  /** 'log' para frecuencias y tiempos: el oído no es lineal. */
  curve?: 'log';
  step?: number;
  /** Vuelve al centro al soltar. */
  spring?: boolean;
  format: (v: number) => string;
  apply?: (engine: AudioEngine, v: number) => void;
}

export const WAVES = ['sine', 'triangle', 'square', 'sawtooth'] as const;

const time = (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const hertz = (v: number) => (v < 1000 ? `${Math.round(v)} Hz` : `${(v / 1000).toFixed(1)} kHz`);
const percent = (v: number) => `${Math.round(v * 100)}%`;
const decibel = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const signed = (v: number) => `${v > 0 ? '+' : ''}${v}`;

const eqBand = (band: 'band1' | 'band2' | 'band3' | 'band4', label: string, hint: string): ParamDef => ({
  label, hint, min: -12, max: 12, initial: 0, format: decibel,
  apply: (e, gain) => e.setEQBand(band, { gain }),
});

export const PARAMS: Record<ParamId, ParamDef> = {
  attack: { label: 'Attack', hint: 'How slowly the note rises', min: 0.005, max: 2, initial: 0.01, curve: 'log', format: time, apply: (e, attack) => e.setEnvelope({ attack }) },
  decay: { label: 'Decay', hint: 'How fast it falls to the sustain level', min: 0.01, max: 2, initial: 0.18, curve: 'log', format: time, apply: (e, decay) => e.setEnvelope({ decay }) },
  sustain: { label: 'Sustain', hint: 'Level while a key is held', min: 0, max: 1, initial: 0.7, format: percent, apply: (e, sustain) => e.setEnvelope({ sustain }) },
  release: { label: 'Release', hint: 'How long it rings after you let go', min: 0.01, max: 5, initial: 0.45, curve: 'log', format: time, apply: (e, release) => e.setEnvelope({ release }) },
  eq1: eqBand('band1', 'EQ 100', 'Belly: gain at 100 Hz'),
  eq2: eqBand('band2', 'EQ 500', 'Chest: gain at 500 Hz'),
  eq3: eqBand('band3', 'EQ 2k', 'Throat: gain at 2 kHz'),
  eq4: eqBand('band4', 'EQ 5k', 'Teeth: gain at 5 kHz'),
  lowCut: { label: 'Low cut', hint: 'Removes sound below this frequency', min: 20, max: 1000, initial: 20, curve: 'log', format: hertz, apply: (e, frequency) => e.setEQBand('lowCut', { frequency }) },
  highCut: { label: 'High cut', hint: 'Removes sound above this frequency', min: 200, max: 20000, initial: 9000, curve: 'log', format: hertz, apply: (e, frequency) => e.setEQBand('highCut', { frequency }) },
  bite: { label: 'Bite', hint: 'Resonance at the high cut', min: 0.7, max: 14, initial: 0.7, curve: 'log', format: (v) => v.toFixed(1), apply: (e, Q) => e.setEQBand('highCut', { Q }) },
  glide: { label: 'Glide', hint: 'Slides between notes. Needs 1 voice', min: 0, max: 1, initial: 0, format: (v) => time(v * 2), apply: (e, v) => e.setGlissando(v) },
  voices: { label: 'Voices', hint: 'How many notes can sound at once', min: 1, max: 16, initial: 10, step: 1, format: String, apply: (e, v) => e.setPolyphony(v) },
  wave: { label: 'Wave', hint: 'Raw shape of the sound', min: 0, max: 3, initial: 1, step: 1, format: (v) => WAVES[v], apply: (e, v) => e.setWaveform(WAVES[v]) },
  wobble: { label: 'Wobble', hint: 'Vibrato speed. Raise Mod to hear it', min: 0.5, max: 14, initial: 5, curve: 'log', format: (v) => `${v.toFixed(1)} Hz`, apply: (e, v) => e.setModulationRate(v) },
  volume: { label: 'Volume', hint: 'Master level', min: 0, max: 1, initial: 0.5, format: percent, apply: (e, v) => e.setVolume(v) },
  echo: { label: 'Echo', hint: 'Repeats that fade away', min: 0, max: 1, initial: 0.12, format: percent, apply: (e, v) => e.setEcho(v) },
  cave: { label: 'Cave', hint: 'Size of the dungeon around you', min: 0, max: 1, initial: 0.28, format: percent, apply: (e, v) => e.setCave(v) },
  pitch: { label: 'Pitch', hint: 'Bends two semitones either way', min: -200, max: 200, initial: 0, spring: true, format: (v) => `${signed(Math.round(v))} cents`, apply: (e, v) => e.setPitchBend(v) },
  mod: { label: 'Mod', hint: 'Vibrato depth', min: 0, max: 100, initial: 0, format: (v) => `${Math.round(v)}%`, apply: (e, v) => e.setModulation(v) },
  octave: { label: 'Octave', hint: 'Shifts every key', min: -2, max: 2, initial: 0, step: 1, format: signed },
  hold: { label: 'Hold', hint: 'Notes keep ringing until you switch it off', min: 0, max: 1, initial: 0, step: 1, format: (v) => (v ? 'on' : 'off') },
  tongue: { label: 'Tongue', hint: 'In or out', min: 0, max: 1, initial: 1, step: 1, format: (v) => (v ? 'out' : 'in') },
  temper: { label: 'Temper', hint: 'How much its mood changes your sound', min: 0, max: 1, initial: 0.6, format: percent },
};

export const PARAM_IDS = Object.keys(PARAMS) as ParamId[];

/** Valor real → recorrido del control (0..1). */
export const toUnit = (id: ParamId, value: number) => {
  const { min, max, curve } = PARAMS[id];
  return curve === 'log' ? Math.log(value / min) / Math.log(max / min) : (value - min) / (max - min);
};

/** Recorrido del control (0..1) → valor real, con pasos y límites aplicados. */
export const fromUnit = (id: ParamId, unit: number) => {
  const { min, max, curve, step } = PARAMS[id];
  const t = Math.min(1, Math.max(0, unit));
  const raw = curve === 'log' ? min * Math.pow(max / min, t) : min + (max - min) * t;
  return step ? Math.round(raw / step) * step : raw;
};
