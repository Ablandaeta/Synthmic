import type { AudioEngine } from '@/audio/AudioEngine';
import { PARAMS, PARAM_IDS, type ParamId } from './params';

export type Patch = Record<ParamId, number>;

export const initialPatch = () =>
  Object.fromEntries(PARAM_IDS.map((id) => [id, PARAMS[id].initial])) as Patch;

/**
 * Fuente única de verdad de los controles. El modelo 3D, el cajón de controles
 * y los presets escriben aquí; el store avisa al motor y a quien esté escuchando.
 */
export class PatchStore {
  private values: Patch = initialPatch();
  private listeners = new Set<() => void>();
  private engine: AudioEngine;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.applyAll();
  }

  /** Copia inmutable: cambia de referencia solo cuando cambia algún valor. */
  get snapshot() {
    return this.values;
  }

  get(id: ParamId) {
    return this.values[id];
  }

  set(id: ParamId, value: number) {
    this.load({ [id]: value });
  }

  load(changes: Partial<Patch>) {
    const next = { ...this.values };
    for (const id of Object.keys(changes) as ParamId[]) {
      const { min, max } = PARAMS[id];
      next[id] = Math.min(max, Math.max(min, changes[id]!));
    }
    // El glide solo existe con una voz: subir uno mueve al otro.
    if (next.glide > 0 && next.voices > 1) {
      if (changes.glide !== undefined && changes.voices === undefined) next.voices = 1;
      else next.glide = 0;
    }
    const touched = PARAM_IDS.filter((id) => next[id] !== this.values[id]);
    if (!touched.length) return;
    this.values = next;
    for (const id of touched) PARAMS[id].apply?.(this.engine, next[id]);
    this.listeners.forEach((listen) => listen());
  }

  /** Reenvía todo al motor, por si otra vista lo cambió. */
  applyAll() {
    for (const id of PARAM_IDS) PARAMS[id].apply?.(this.engine, this.values[id]);
  }

  subscribe = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };
}
