import { describe, expect, it } from 'vitest';
import { createFakeAudio, paramOf, type FakeNode } from '@/Test/fakeAudio';
import { Vowel, formantsAt, lipsAt } from './Vowel';

const pitches = (shape: number) => formantsAt(shape).map(([hz]) => Math.round(hz));

describe('Vowel', () => {
  it('Mod debería recorrer u, a, i', () => {
    expect(pitches(0)).toEqual([310, 870, 2240]);
    expect(pitches(0.5)).toEqual([730, 1090, 2440]);
    expect(pitches(1)).toEqual([280, 2250, 3010]);
    expect(pitches(9)).toEqual(pitches(1));
  });

  it('los labios deberían hacer un gesto distinto para cada vocal', () => {
    expect(lipsAt(0)).toEqual({ pucker: 1, gape: 0, grin: 0 });
    expect(lipsAt(0.5)).toEqual({ pucker: 0, gape: 1, grin: 0 });
    expect(lipsAt(1)).toEqual({ pucker: 0, gape: 0, grin: expect.closeTo(1) });
  });

  it('callado debería dejar pasar el sonido tal cual, y hablando, solo su boca', () => {
    const audio = createFakeAudio();
    const mouth = new Vowel(audio.ctx);
    const [clean, talk] = audio.nodes.filter((n) => n.outputs.includes(mouth.output)).map((n: FakeNode) => paramOf(n, 'gain'));
    expect([clean.value, talk.value]).toEqual([1, 0]);
    mouth.setTalk(1);
    expect(clean.value).toBeCloseTo(0);
    expect(talk.value).toBeGreaterThan(1);
  });
});
