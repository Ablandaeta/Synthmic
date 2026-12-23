import { describe, expect, it } from 'vitest';
import { chew, trim } from './chew';

const RATE = 1000;
/** Una frase con ataque claro: fuerte al principio y floja al final. */
const phrase = Float32Array.from({ length: 800 }, (_, i) => Math.sin(i * 0.6) * (1 - i / 900));
const loud = (a: Float32Array) => Math.sqrt(a.reduce((sum, v) => sum + v * v, 0) / a.length);

describe('trim', () => {
  it('debería quitar el silencio de los lados', () => {
    const tape = new Float32Array(3000);
    tape.set(phrase, 1000);
    const cut = trim(tape, RATE)!;
    expect(cut.length).toBeGreaterThan(750);
    expect(cut.length).toBeLessThan(950);
  });

  it('debería devolver null si no hay nada que masticar', () => {
    expect(trim(new Float32Array(2000), RATE)).toBeNull();
    expect(trim(new Float32Array(0), RATE)).toBeNull();
    expect(trim(new Float32Array(2000).fill(0.5, 1000, 1010), RATE)).toBeNull();
  });
});

describe('chew', () => {
  const out = chew(phrase, RATE, () => 0.5);

  it('debería devolver cuatro bocados, ninguno mudo y sin pasarse de volumen', () => {
    expect(out).toHaveLength(phrase.length * 4);
    for (let i = 0; i < 4; i++) expect(loud(out.slice(i * 800, (i + 1) * 800))).toBeGreaterThan(0.1);
    expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(1);
  });

  it('el primero debería ser la frase del revés', () => {
    expect(out[400]).toBeCloseTo(phrase[799 - 400]);
    expect(loud(out.slice(600, 800))).toBeGreaterThan(loud(out.slice(0, 200)));
  });

  it('debería empezar y acabar en cero: en bucle, un salto chasquea', () => {
    expect(out[0]).toBeCloseTo(0);
    expect(out.at(-1)).toBeCloseTo(0);
  });

  it('no debería tocar la frase original, y con el mismo azar masticar igual', () => {
    const before = phrase.slice();
    expect(chew(phrase, RATE, () => 0.5)).toEqual(out);
    expect(phrase).toEqual(before);
  });
});
