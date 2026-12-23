import type { AudioEngine } from '@/audio/AudioEngine';
import { FEELINGS, Mood, type MoodName } from './Mood';
import { PatchStore } from './PatchStore';
import { Performer, midiToFrequency } from './Performer';
import { PRESETS, patchFromRoll } from './presets';
import { scoreSong } from './song';

/** Lo que tararea cuando se aburre, en semitonos desde tu última nota: [cuándo, cuánto, nota]. */
const HUM: [number, number, number][] = [[0, 0.32, 0], [0.42, 0.32, 3], [0.84, 0.32, 2], [1.26, 0.9, -2]];

/** El mimic como instrumento: junta motor, sonido, teclas, humor y canción. No sabe nada de 3D ni de React. */
export class Instrument {
  readonly engine: AudioEngine;
  readonly patch: PatchStore;
  readonly performer: Performer;
  readonly mood = new Mood();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private listeners = new Set<() => void>();
  private playing = false;
  private humTimers: ReturnType<typeof setTimeout>[] = [];
  private humNote: number | null = null;
  private touched = false;
  private tinted: { mood: MoodName; temper: number } = { mood: 'calm', temper: -1 };
  /** Último sonido guardado que se cargó; null si el dado lo cambió. */
  preset: number | null = null;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.patch = new PatchStore(engine);
    this.performer = new Performer(engine, this.patch);
    this.performer.onNote = () => {
      this.stopHumming();
      this.touched = true;
      this.mood.note();
    };
  }

  /** Pasa el tiempo para el mimic: lo llama quien esté dibujándolo. */
  tick(dt: number) {
    this.mood.update(dt, this.performer.busy);
    const temper = this.patch.get('temper');
    if (this.mood.name === this.tinted.mood && temper === this.tinted.temper) return;
    this.tinted = { mood: this.mood.name, temper };
    const { drive, shade, shine, droop, wobble } = this.mood.feeling.sound;
    this.engine.setMood({
      drive: drive * temper, shine: shine * temper, droop: droop * temper, wobble: wobble * temper,
      // El tono se percibe por octavas, y las de arriba casi no se notan: la raíz adelanta el efecto.
      shade: 20000 * Math.pow(shade / 20000, Math.sqrt(temper)),
    });
  }

  /** Deja el motor neutro para otra vista: el humor es de este mimic, no del sinte clásico. */
  rest() {
    this.hush();
    this.tinted.temper = -1;
    this.engine.setMood(FEELINGS.calm.sound);
  }

  /** Tararea solo para llamar la atención. Nunca antes de que alguien haya tocado algo. */
  hum() {
    if (!this.touched || this.playing || this.performer.busy || !this.patch.get('temper')) return;
    this.stopHumming();
    const root = Math.min(76, Math.max(48, this.performer.lastMidi ?? 60));
    // Directo al motor: no aprieta teclas, así que ni Hold la deja colgada ni cuenta como que tocas tú.
    for (const [at, length, step] of HUM) {
      const note = midiToFrequency(root + step);
      this.humTimers.push(setTimeout(() => { this.humNote = note; this.engine.playTone(note); }, at * 1000));
      this.humTimers.push(setTimeout(() => { this.humNote = null; this.engine.stopTone(note); }, (at + length) * 1000));
    }
  }

  private stopHumming() {
    this.humTimers.forEach(clearTimeout);
    this.humTimers = [];
    if (this.humNote !== null) this.engine.stopTone(this.humNote);
    this.humNote = null;
  }

  loadPreset(index: number) {
    const preset = PRESETS[index];
    this.preset = index;
    this.patch.load(preset.patch);
    return preset;
  }

  /** Lanza el d20 y cambia el sonido según lo que salga. */
  roll(random = Math.random) {
    const value = 1 + Math.floor(random() * 20);
    this.preset = null;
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
    this.stopHumming();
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
