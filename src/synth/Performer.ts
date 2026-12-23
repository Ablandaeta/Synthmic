import type { AudioEngine } from '@/audio/AudioEngine';
import type { PatchStore } from './PatchStore';

export const midiToFrequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * Traduce teclas (número MIDI) en notas del motor. Recuerda con qué frecuencia
 * empezó cada una, así cambiar de octava con una tecla apretada no la deja colgada.
 */
export class Performer {
  private engine: AudioEngine;
  private patch: PatchStore;
  private sounding = new Map<number, number>();
  private latched = new Set<number>();
  private listeners = new Set<() => void>();
  /** Teclas que suenan ahora. Cambia de referencia cuando cambia, para quien la dibuja. */
  pressed: ReadonlySet<number> = new Set<number>();
  /** Avisa de cada nota nueva: así el mimic sabe cómo lo tratas. */
  onNote: (() => void) | null = null;
  /** Última tecla tocada: los ojos la siguen. */
  lastMidi: number | null = null;

  constructor(engine: AudioEngine, patch: PatchStore) {
    this.engine = engine;
    this.patch = patch;
    patch.subscribe(() => {
      if (!patch.get('hold') && this.latched.size) {
        for (const midi of [...this.latched]) this.release(midi);
      }
    });
  }

  isDown(midi: number) {
    return this.sounding.has(midi);
  }

  get busy() {
    return this.sounding.size > 0;
  }

  noteOn(midi: number) {
    if (this.latched.has(midi)) { this.release(midi); return; }
    if (this.sounding.has(midi)) return;
    const frequency = midiToFrequency(midi + this.patch.get('octave') * 12);
    this.sounding.set(midi, frequency);
    this.lastMidi = midi;
    this.onNote?.();
    this.changed();
    this.engine.playTone(frequency);
  }

  noteOff(midi: number) {
    if (!this.sounding.has(midi)) return;
    if (this.patch.get('hold')) { this.latched.add(midi); return; }
    this.release(midi);
  }

  allOff() {
    this.sounding.clear();
    this.latched.clear();
    this.changed();
    this.engine.stopAll();
  }

  subscribe = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };

  private changed() {
    this.pressed = new Set(this.sounding.keys());
    this.listeners.forEach((listen) => listen());
  }

  private release(midi: number) {
    const frequency = this.sounding.get(midi);
    this.sounding.delete(midi);
    this.latched.delete(midi);
    this.changed();
    if (frequency !== undefined) this.engine.stopTone(frequency);
  }
}
