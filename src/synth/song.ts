// "En la gruta del rey de la montaña" (Edvard Grieg, 1875, dominio público):
// un tema de criaturas bajo tierra que empieza de puntillas y acaba corriendo.

/** [nota MIDI o null para silencio, duración en corcheas] */
type Step = [number | number[] | null, number];

const B = 47; // si2
const THEME: Step[] = [
  [B, 1], [B + 2, 1], [B + 3, 1], [B + 5, 1], [B + 7, 1], [B + 3, 1], [B + 7, 2],
  [B + 6, 1], [B + 2, 1], [B + 6, 2], [B + 5, 1], [B + 1, 1], [B + 5, 2],
  [B, 1], [B + 2, 1], [B + 3, 1], [B + 5, 1], [B + 7, 1], [B + 3, 1], [B + 7, 1], [B + 12, 1],
  [B + 10, 1], [B + 7, 1], [B + 3, 1], [B + 7, 1], [B + 10, 4],
];
const ANSWER: Step[] = [
  [B + 7, 1], [B + 9, 1], [B + 11, 1], [B + 12, 1], [B + 14, 1], [B + 11, 1], [B + 14, 2],
  [B + 15, 1], [B + 11, 1], [B + 15, 2], [B + 14, 1], [B + 11, 1], [B + 14, 2],
  [B + 7, 1], [B + 9, 1], [B + 11, 1], [B + 12, 1], [B + 14, 1], [B + 11, 1], [B + 14, 2],
  [B + 15, 1], [B + 11, 1], [B + 15, 2], [B + 14, 4],
];
const up = (steps: Step[], n: number): Step[] =>
  steps.map(([note, length]) => [typeof note === 'number' ? note + n : note, length]);

export const SONG: Step[] = [
  ...THEME, ...ANSWER, ...up(THEME, 12),
  [null, 2], [[B, B + 12, B + 15, B + 19, B + 24], 2], [null, 2], [[B, B + 12, B + 15, B + 19, B + 24], 5],
];

const FIRST_STEP = 0.23, LAST_STEP = 0.125;

export interface SongEvent { at: number; until: number; notes: number[] }

/** Convierte los pasos en tiempos absolutos (segundos), acelerando sin parar. */
export const scoreSong = (): SongEvent[] => {
  const total = SONG.reduce((sum, [, length]) => sum + length, 0);
  const events: SongEvent[] = [];
  let time = 0, beat = 0;
  for (const [note, length] of SONG) {
    const step = FIRST_STEP + (LAST_STEP - FIRST_STEP) * (beat / total);
    const span = step * length;
    if (note !== null) events.push({ at: time, until: time + span * 0.86, notes: Array.isArray(note) ? note : [note] });
    time += span;
    beat += length;
  }
  return events;
};
