import type { AudioEngine } from '@/audio/AudioEngine';
import { PatchStore } from './PatchStore';
import { Performer } from './Performer';
import { PRESETS, patchFromRoll } from './presets';
import { scoreSong } from './song';

/** El mimic como instrumento: junta motor, sonido, teclas y canción. No sabe nada de 3D ni de React. */
export class Instrument {
  readonly engine: AudioEngine;
  readonly patch: PatchStore;
  readonly performer: Performer;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private listeners = new Set<() => void>();
  private playing = false;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.patch = new PatchStore(engine);
    this.performer = new Performer(engine, this.patch);
  }

  loadPreset(index: number) {
    const preset = PRESETS[index];
    this.patch.load(preset.patch);
    return preset;
  }

  /** Lanza el d20 y cambia el sonido según lo que salga. */
  roll(random = Math.random) {
    const value = 1 + Math.floor(random() * 20);
    this.patch.load(patchFromRoll(value, random));
    return value;
  }

  get isSinging() {
    return this.playing;
  }

  async sing() {
    this.hush();
    this.patch.load({ hold: 0 });
    await this.engine.initialize();
    this.setPlaying(true);
    const score = scoreSong();
    for (const { at, until, notes } of score) {
      this.timers.push(setTimeout(() => notes.forEach((n) => this.performer.noteOn(n)), at * 1000));
      this.timers.push(setTimeout(() => notes.forEach((n) => this.performer.noteOff(n)), until * 1000));
    }
    this.timers.push(setTimeout(() => this.setPlaying(false), (score.at(-1)!.until + 0.1) * 1000));
  }

  /** Corta la canción y suelta todas las notas. */
  hush() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.performer.allOff();
    this.setPlaying(false);
  }

  subscribeSinging = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };

  private setPlaying(on: boolean) {
    if (this.playing === on) return;
    this.playing = on;
    this.listeners.forEach((listen) => listen());
  }
}
