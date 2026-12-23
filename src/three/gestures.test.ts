import { describe, expect, it } from 'vitest';
import { FEELINGS, type MoodName } from '@/synth/Mood';
import { BLINK, NOD, SULK, Spring, blinkAt, gestureOf } from './gestures';

const over = (seconds: number) => Array.from({ length: 200 }, (_, i) => (i / 200) * seconds);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

describe('gestos', () => {
  it('dormido no debería moverse: es un mueble', () => {
    for (const t of over(30)) {
      const { lean, twist, nod, sag, gape, tap } = gestureOf('asleep', t);
      expect([lean, twist, nod, sag, gape, tap]).toEqual([0, 0, 0, 0, 0, 0]);
    }
  });

  it('con sueño debería cerrar los ojos cabeceando y despertarse de un respingo', () => {
    const sinking = gestureOf('sleepy', NOD * 0.72), startled = gestureOf('sleepy', NOD * 0.87);
    expect(sinking.lids).toBeLessThan(0.05);
    expect(sinking.nod).toBeGreaterThan(startled.nod + 0.05);
    expect(startled.lids).toBeGreaterThan(0.7);
  });

  it('aburrido y con sueño no deberían parecerse', () => {
    const sleepy = over(NOD).map((t) => gestureOf('sleepy', t)), bored = over(SULK * 2).map((t) => gestureOf('bored', t));
    const open = (list: typeof bored, mood: MoodName) => mean(list.map((g) => g.lids * FEELINGS[mood].body.lids));
    // Uno se hunde con los ojos cerrados; el otro se ladea, mira lejos, pone los ojos en blanco y tamborilea.
    expect(mean(sleepy.map((g) => g.sag))).toBeGreaterThan(2 * mean(bored.map((g) => g.sag)));
    expect(open(bored, 'bored')).toBeGreaterThan(1.3 * open(sleepy, 'sleepy'));
    expect(mean(bored.map((g) => Math.abs(g.lean)))).toBeGreaterThan(2 * mean(sleepy.map((g) => Math.abs(g.lean))));
    expect(Math.max(...bored.map((g) => g.look![1]))).toBeGreaterThan(0.55);
    expect(Math.max(...sleepy.map((g) => g.look![1]))).toBeLessThan(0);
    expect(Math.max(...sleepy.map((g) => g.tap))).toBe(0);
    expect(Math.max(...bored.map((g) => g.tap))).toBe(1);
  });

  it('un parpadeo debería caer más rápido de lo que sube', () => {
    const frames = over(BLINK).map((t) => blinkAt(t));
    const top = frames.indexOf(Math.max(...frames));
    expect(frames[top]).toBeCloseTo(1, 1);
    expect(top).toBeLessThan(frames.length * 0.4);
    expect(blinkAt(-0.1)).toBe(0);
    expect(blinkAt(BLINK + 0.1)).toBe(0);
  });

  it('el muelle debería pasarse un poco, asentarse y aguantar un cuadro lento', () => {
    const spring = new Spring(0, 120, 0.62);
    const path = Array.from({ length: 240 }, () => spring.step(1, 1 / 60));
    expect(Math.max(...path)).toBeGreaterThan(1.1);
    expect(Math.max(...path)).toBeLessThan(1.5);
    expect(path.at(-1)).toBeCloseTo(1, 2);
    expect(Math.abs(new Spring(0, 260, 0.45).step(1, 0.5) - 1)).toBeLessThan(0.3);
  });
});
