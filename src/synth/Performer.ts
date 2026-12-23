import type { AudioEngine } from '@/audio/AudioEngine';
import { EVEN } from '@/audio/Voice';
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
  /** Teclas que aprieta el propio mimic cuando tararea o contesta. */
  private ghosts = new Map<number, number>();
  private strengths = new Map<number, number>();
  private listeners = new Set<() => void>();
  /** Teclas que suenan ahora. Cambia de referencia cuando cambia, para quien la dibuja. */
  pressed: ReadonlySet<number> = new Set<number>();
  /** Avisa de cada nota tuya: así el mimic sabe cómo lo tratas. */
  onNote: ((midi: number, velocity: number) => void) | null = null;
  onRelease: ((midi: number) => void) | null = null;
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
    return this.pressed.has(midi);
  }

  /** Con cuánta fuerza se tocó una tecla por última vez, 0..1. */
  strength(midi: number) {
    return this.strengths.get(midi) ?? EVEN;
  }

  /** Hay alguna tecla tuya apretada. Las que toca él solo no cuentan. */
  get busy() {
    return this.sounding.size > 0;
  }

  noteOn(midi: number, velocity = EVEN) {
    if (this.latched.has(midi)) { this.release(midi); return; }
    if (this.sounding.has(midi)) return;
    // Primero avisa: si estaba contestando se calla, y así no se pisan en la misma tecla.
    this.onNote?.(midi, velocity);
    const frequency = this.frequencyOf(midi);
    this.sounding.set(midi, frequency);
    this.strengths.set(midi, velocity);
    this.lastMidi = midi;
    this.changed();
    this.engine.playTone(frequency, velocity);
  }

  /** El mimic toca solo: la tecla baja, pero ni Hold la engancha ni cuenta como que tocas tú. */
  ghostOn(midi: number, velocity: number) {
    if (this.sounding.has(midi) || this.ghosts.has(midi)) return;
    const frequency = this.frequencyOf(midi);
    this.ghosts.set(midi, frequency);
    this.strengths.set(midi, velocity);
    this.changed();
    this.engine.playTone(frequency, velocity);
  }

  ghostOff(midi: number) {
    const frequency = this.ghosts.get(midi);
    if (frequency === undefined) return;
    this.ghosts.delete(midi);
    this.changed();
    this.engine.stopTone(frequency);
  }

  noteOff(midi: number) {
    if (!this.sounding.has(midi)) return;
    if (!this.latched.has(midi)) this.onRelease?.(midi);
    if (this.patch.get('hold')) { this.latched.add(midi); return; }
    this.release(midi);
  }

  allOff() {
    this.sounding.clear();
    this.ghosts.clear();
    this.latched.clear();
    this.changed();
    this.engine.stopAll();
  }

  subscribe = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };

  private frequencyOf(midi: number) {
    return midiToFrequency(midi + this.patch.get('octave') * 12);
  }

  private changed() {
    this.pressed = new Set([...this.sounding.keys(), ...this.ghosts.keys()]);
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
