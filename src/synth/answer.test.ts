import { describe, expect, it } from 'vitest';
import { Ear, SILENCE, guessScale, replyTo, walk, type Note } from './answer';
import { FEELINGS, type MoodName } from './Mood';

const phrase = (...midis: number[]): Note[] => midis.map((midi, i) => ({ at: i * 0.3, length: 0.25, midi, velocity: 0.75 }));
const inScale = (notes: Note[], { root, steps }: { root: number; steps: number[] }) => notes.every(({ midi }) => steps.includes((midi - root + 120) % 12));
const lasts = (notes: Note[]) => Math.max(...notes.map((n) => n.at + n.length));

describe('guessScale()', () => {
  it('debería reconocer do mayor, la menor y sol mayor', () => {
    expect(guessScale(phrase(60, 62, 64, 65, 67, 60)).root).toBe(0);
    expect(guessScale(phrase(57, 60, 64, 62, 59, 57))).toMatchObject({ root: 9, steps: [0, 2, 3, 5, 7, 8, 10] });
    expect(guessScale(phrase(67, 71, 74, 78, 79)).root).toBe(7);
  });
});

describe('walk()', () => {
  it('debería moverse por la escala, también al cruzar de octava', () => {
    const c = { root: 0, steps: [0, 2, 4, 5, 7, 9, 11] };
    expect(walk(60, 2, c)).toBe(64);
    expect(walk(71, 1, c)).toBe(72);
    expect(walk(60, -1, c)).toBe(59);
    expect(walk(60, 7, c)).toBe(72);
  });
});

describe('replyTo()', () => {
  const said = phrase(60, 64, 67, 65, 62);
  const scale = guessScale(said);

  it('dormido no debería contestar', () => {
    expect(replyTo(said, 'asleep')).toEqual([]);
  });

  it('todas las respuestas deberían ir en orden y caber en el teclado, hasta con notas extremas', () => {
    for (const mood of Object.keys(FEELINGS) as MoodName[]) for (const p of [said, phrase(24, 28, 31), phrase(100, 103, 108)]) {
      const reply = replyTo(p, mood);
      reply.forEach((n, i) => {
        expect(n.midi, mood).toBeGreaterThanOrEqual(36);
        expect(n.midi, mood).toBeLessThanOrEqual(98);
        expect(n.length).toBeGreaterThan(0);
        if (i) expect(n.at).toBeGreaterThanOrEqual(reply[i - 1].at);
      });
    }
  });

  it('tranquilo y contento deberían responder en tu escala y descansar en la tónica', () => {
    for (const mood of ['calm', 'happy'] as const) {
      const reply = replyTo(said, mood);
      expect(inScale(reply, scale), mood).toBe(true);
      expect((reply.at(-1)!.midi - scale.root + 120) % 12, mood).toBe(0);
    }
    expect(lasts(replyTo(said, 'happy'))).toBeLessThan(lasts(said) * 1.2);
  });

  it('con sueño debería ser más lento, más grave y con menos notas', () => {
    const reply = replyTo(said, 'sleepy');
    expect(reply.length).toBeLessThan(said.length);
    expect(lasts(reply)).toBeGreaterThan(lasts(said) * 1.4);
    expect(reply[0].midi).toBeLessThan(said[0].midi);
  });

  it('enfadado debería desafinar a propósito y a gritos', () => {
    const reply = replyTo(said, 'angry', () => 0.1);
    expect(inScale(reply, scale)).toBe(false);
    expect(reply.every((n) => n.velocity === 1)).toBe(true);
  });

  it('aburrido debería dejarla a medias', () => {
    expect(replyTo(phrase(60, 62, 64, 65, 67, 69), 'bored')).toHaveLength(4);
  });
});

describe('Ear', () => {
  const say = (ear: Ear, n: number) => { for (let i = 0; i < n; i++) { ear.hear(60 + i, 0.75, i); ear.release(60 + i, i + 0.5); } };

  it('debería entregar la frase una sola vez, tras el silencio, contada desde cero', () => {
    const ear = new Ear();
    ear.hear(60, 0.75, 5); ear.release(60, 5.5);
    ear.hear(62, 0.75, 6); ear.release(62, 6.5);
    ear.hear(64, 0.75, 7); ear.release(64, 7.5);
    expect(ear.listen(SILENCE / 2)).toBeNull();
    expect(ear.listen(SILENCE)).toMatchObject([{ at: 0, length: 0.5, midi: 60 }, { at: 1, midi: 62 }, { at: 2, midi: 64 }]);
    expect(ear.listen(SILENCE * 2)).toBeNull();
  });

  it('con una tecla apretada debería seguir esperando', () => {
    const ear = new Ear();
    say(ear, 3);
    ear.hear(70, 0.75, 9);
    expect(ear.listen(SILENCE * 3)).toBeNull();
    ear.release(70, 12);
    expect(ear.listen(SILENCE * 1.1)).toHaveLength(4);
  });

  it('debería recordar solo las últimas notas', () => {
    const ear = new Ear();
    say(ear, 40);
    expect(ear.listen(SILENCE * 1.1)).toHaveLength(16);
  });
});
