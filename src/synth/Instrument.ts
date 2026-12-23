import type { AudioEngine } from '@/audio/AudioEngine';
import { Ear, replyTo, type Note } from './answer';
import { FEELINGS, Mood, type MoodName } from './Mood';
import { PatchStore } from './PatchStore';
import { Performer } from './Performer';
import { PRESETS, patchFromRoll } from './presets';
import { scoreSong } from './song';
import { Stomach, type StomachEvent } from './Stomach';

/** Lo que tararea cuando se aburre, en semitonos desde tu última nota. */
const HUM: Note[] = [[0, 0.32, 0], [0.42, 0.32, 3], [0.84, 0.32, 2], [1.26, 0.9, -2]].map(([at, length, midi]) => ({ at, length, midi, velocity: 0.45 }));

/** El mimic como instrumento: junta motor, sonido, teclas, humor y canción. No sabe nada de 3D ni de React. */
export class Instrument {
  readonly engine: AudioEngine;
  readonly patch: PatchStore;
  readonly performer: Performer;
  readonly mood = new Mood();
  readonly stomach: Stomach;
  private ear = new Ear();
  private clock = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private listeners = new Set<() => void>();
  private diners = new Set<(event: StomachEvent) => void>();
  private playing = false;
  /** Lo que está tocando él solo: un tarareo o una respuesta. */
  private soloTimers: ReturnType<typeof setTimeout>[] = [];
  private soloNotes = new Set<number>();
  private touched = false;
  private tinted: { mood: MoodName; temper: number } = { mood: 'calm', temper: -1 };
  /** Último sonido guardado que se cargó; null si el dado lo cambió. */
  preset: number | null = null;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.patch = new PatchStore(engine);
    this.performer = new Performer(engine, this.patch);
    this.performer.onNote = (midi, velocity) => {
      this.stopSolo();
      this.touched = true;
      this.mood.note(velocity);
      if (!this.playing) this.ear.hear(midi, velocity, this.clock);
    };
    this.performer.onRelease = (midi) => this.ear.release(midi, this.clock);
    this.stomach = new Stomach(engine);
    this.stomach.onEvent = (event) => {
      if (event === 'chew') this.mood.treat();
      // Mientras come no contesta: con la boca llena no se habla.
      this.ear.forget();
      this.diners.forEach((tell) => tell(event));
    };
  }

  /** Pasa el tiempo para el mimic: lo llama quien esté dibujándolo. */
  tick(dt: number) {
    this.clock += dt;
    this.stomach.tick(dt);
    // Masticando no se aburre ni se duerme.
    this.mood.update(dt, this.performer.busy || this.stomach.state !== 'empty');
    const phrase = this.ear.listen(dt);
    if (phrase && this.patch.get('answer') && this.stomach.state === 'empty') this.solo(replyTo(phrase, this.mood.name));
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
    this.engine.plain();
    this.tinted.temper = -1;
    this.engine.setMood(FEELINGS.calm.sound);
  }

  /** Tararea solo para llamar la atención. Nunca antes de que alguien haya tocado algo. */
  hum() {
    if (!this.touched || this.playing || this.performer.busy || !this.patch.get('temper')) return;
    const root = Math.min(76, Math.max(48, this.performer.lastMidi ?? 60));
    this.solo(HUM.map((n) => ({ ...n, midi: root + n.midi })));
  }

  /** Toca él solo. Se calla en cuanto tocas tú. */
  private solo(notes: Note[]) {
    this.stopSolo();
    for (const { at, length, midi, velocity } of notes) {
      this.soloTimers.push(setTimeout(() => { this.soloNotes.add(midi); this.performer.ghostOn(midi, velocity); }, at * 1000));
      this.soloTimers.push(setTimeout(() => { this.soloNotes.delete(midi); this.performer.ghostOff(midi); }, (at + length) * 1000));
    }
    const end = Math.max(0, ...notes.map((n) => n.at + n.length));
    this.soloTimers.push(setTimeout(() => { this.soloTimers = []; }, end * 1000 + 50));
  }

  /** Está contestando o tarareando. */
  get isSoloing() {
    return this.soloTimers.length > 0;
  }

  private stopSolo() {
    this.soloTimers.forEach(clearTimeout);
    this.soloTimers = [];
    for (const midi of this.soloNotes) this.performer.ghostOff(midi);
    this.soloNotes.clear();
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
    this.stopSolo();
    this.ear.forget();
    this.stomach.empty();
    this.performer.allOff();
    this.setPlaying(false);
  }

  subscribeStomach = (listen: (event: StomachEvent) => void) => {
    this.diners.add(listen);
    return () => { this.diners.delete(listen); };
  };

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
