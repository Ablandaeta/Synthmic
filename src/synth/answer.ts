import type { MoodName } from './Mood';

// El mimic contesta. Escucha una frase, adivina en qué escala está y devuelve otra
// que depende de su humor. Todo son funciones puras: la misma frase y el mismo azar
// dan la misma respuesta.

export interface Note {
  /** Segundos desde el principio de la frase. */
  at: number;
  length: number;
  midi: number;
  velocity: number;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];

export interface Scale { root: number; steps: number[] }

/** La escala que mejor explica las notas. Pesan más la primera, la última y las largas. */
export const guessScale = (phrase: Note[]): Scale => {
  let best: Scale = { root: 0, steps: MAJOR }, top = -Infinity;
  const last = phrase.length - 1;
  for (const steps of [MAJOR, MINOR]) for (let root = 0; root < 12; root++) {
    let score = 0;
    phrase.forEach(({ midi, length }, i) => {
      const step = (midi - root + 120) % 12, weight = 1 + Math.min(1, length);
      score += steps.includes(step) ? weight : -2.5 * weight;
      if (step === 0) score += (i === last ? 1.4 : 0) + (i === 0 ? 1 : 0) + 0.3;
      if (step === steps[2] || step === 7) score += 0.2;
    });
    if (score > top) { top = score; best = { root, steps }; }
  }
  return best;
};

/** Sube o baja por la escala, no por semitonos: así nunca desafina sin querer. */
export const walk = (midi: number, by: number, { root, steps }: Scale) => {
  const step = (midi - root + 120) % 12, octave = Math.floor((midi - root) / 12);
  let nearest = 0;
  steps.forEach((s, i) => { if (Math.abs(s - step) < Math.abs(steps[nearest] - step)) nearest = i; });
  const at = nearest + by;
  return root + (octave + Math.floor(at / 7)) * 12 + steps[((at % 7) + 7) % 7];
};

/** La tónica más cercana: donde una frase descansa. */
const home = (midi: number, { root }: Scale) => midi + ((((root - midi) % 12) + 18) % 12) - 6;

const LOW = 38, HIGH = 86;
const reach = (midi: number) => { let m = midi; while (m < LOW) m += 12; while (m > HIGH) m -= 12; return m; };

const stretch = (phrase: Note[], k: number) => phrase.map((n) => ({ ...n, at: n.at * k, length: n.length * k }));

/** Lo que contesta. Dormido, nada. */
export const replyTo = (phrase: Note[], mood: MoodName, random = Math.random): Note[] => {
  if (mood === 'asleep' || phrase.length < 2) return [];
  const scale = guessScale(phrase);
  const pivot = phrase[0].midi;
  const settle = (notes: Note[]) => notes.map((n, i) => ({ ...n, midi: reach(i === notes.length - 1 ? home(n.midi, scale) : n.midi) }));

  switch (mood) {
    // Más arriba, más rápido y con un saltito al final.
    case 'happy': {
      const up = stretch(phrase, 0.86).map((n) => ({ ...n, midi: walk(n.midi, 2, scale), velocity: 0.8 }));
      const end = up.at(-1)!;
      const hop = Math.max(0.09, end.length * 0.4);
      const tonic = home(end.midi, scale);
      return settle([...up.slice(0, -1), { ...end, midi: tonic, length: hop }, { at: end.at + hop * 1.25, length: hop * 2, midi: tonic + 12, velocity: 0.9 }]);
    }
    // Lento, grave, y se salta notas: se está quedando dormido.
    case 'sleepy':
      return settle(stretch(phrase, 1.7)
        .filter((_, i) => i % 2 === 0 || i === phrase.length - 1)
        .map((n, i, all) => ({ ...n, midi: n.midi - 12, velocity: 0.5 - 0.25 * (i / all.length) })));
    // Mal a propósito: te imita a gritos, medio tono al lado, y machaca la última.
    case 'angry': {
      const mock = stretch(phrase, 0.72).map((n) => ({ ...n, midi: reach(n.midi + (random() < 0.45 ? (random() < 0.5 ? 1 : -1) : 0)), length: n.length * 0.7, velocity: 1 }));
      const end = mock.at(-1)!;
      return [...mock, ...[1, 2, 3].map((i) => ({ ...end, at: end.at + i * 0.13, length: 0.09, midi: reach(end.midi + (i === 3 ? -11 : 1)) }))];
    }
    // Empieza y se cansa.
    case 'bored': {
      const start = stretch(phrase, 1.15).slice(0, 3).map((n) => ({ ...n, velocity: 0.55 }));
      const end = start.at(-1)!;
      return [...start.slice(0, -1).map((n) => ({ ...n, midi: reach(n.midi) })), { ...end, length: 0.18, midi: reach(end.midi) }, { at: end.at + 0.22, length: 0.9, midi: reach(end.midi - 5), velocity: 0.35 }];
    }
    // Pregunta y respuesta: el mismo ritmo, la melodía en espejo, y termina en casa.
    default:
      return settle(phrase.map((n) => ({ ...n, midi: walk(pivot, -Math.round((n.midi - pivot) * 7 / 12), scale), velocity: 0.7 })));
  }
};

export const SILENCE = 1.3; // s callado antes de contestar
const LONGEST = 16; // notas que recuerda
const FEWEST = 3; // con menos no es una frase, es un tanteo

/** El oído: junta las notas en frases y avisa cuando te callas. */
export class Ear {
  private notes: (Note & { held: boolean })[] = [];
  private quiet = 0;

  hear(midi: number, velocity: number, now: number) {
    this.notes.push({ at: now, length: 0, midi, velocity, held: true });
    if (this.notes.length > LONGEST) this.notes.shift();
    this.quiet = 0;
  }

  release(midi: number, now: number) {
    const note = this.notes.find((n) => n.midi === midi && n.held);
    if (note) { note.held = false; note.length = Math.max(0.05, now - note.at); }
  }

  /** Devuelve la frase una sola vez, cuando llevas un rato sin tocar. */
  listen(dt: number): Note[] | null {
    if (!this.notes.length || this.notes.some((n) => n.held)) { this.quiet = 0; return null; }
    this.quiet += dt;
    if (this.quiet < SILENCE) return null;
    const [first] = this.notes;
    const phrase = this.notes.map(({ at, length, midi, velocity }) => ({ at: at - first.at, length, midi, velocity }));
    this.forget();
    return phrase.length < FEWEST ? null : phrase;
  }

  forget() {
    this.notes = [];
    this.quiet = 0;
  }
}
