import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ASLEEP_AFTER, BORED_AFTER, Mood } from './Mood';

/** Toca `rate` notas por segundo durante `seconds`, a 60 fotogramas por segundo. */
const play = (mood: Mood, rate: number, seconds: number) => {
  let next = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (rate && t >= next) { mood.note(); next += 1 / rate; }
    mood.update(1 / 60, false);
  }
};

describe('Mood', () => {
  let mood: Mood;
  beforeEach(() => { mood = new Mood(); });

  it('debería nacer tranquilo', () => {
    expect(mood.name).toBe('calm');
    expect(mood.feeling.sound).toEqual({ drive: 0, shade: 20000, shine: 0, droop: 0, wobble: 0 });
  });

  it('un ritmo constante debería ponerlo contento', () => {
    play(mood, 2.5, 12);
    expect(mood.name).toBe('happy');
  });

  it('unas pocas notas rápidas no deberían enfadarlo; aporrear sí', () => {
    play(mood, 10, 1);
    expect(mood.name).not.toBe('angry');
    play(mood, 12, 5);
    expect(mood.name).toBe('angry');
  });

  it('debería calmarse al bajar el ritmo', () => {
    play(mood, 12, 6);
    play(mood, 1, 12);
    expect(mood.name).not.toBe('angry');
  });

  it('un acorde debería contar como un solo gesto', () => {
    const chords = new Mood();
    for (let i = 0; i < 10; i++) {
      for (let n = 0; n < 6; n++) chords.note();
      for (let f = 0; f < 60; f++) chords.update(1 / 60, false);
    }
    expect(chords.name).not.toBe('angry');
  });

  it('las notas lentas y sueltas deberían adormecerlo', () => {
    play(mood, 0.35, 25);
    expect(mood.name).toBe('sleepy');
  });

  it('debería aburrirse y luego dormirse si nadie toca', () => {
    play(mood, 0, BORED_AFTER + 1);
    expect(mood.name).toBe('bored');
    play(mood, 0, ASLEEP_AFTER - BORED_AFTER);
    expect(mood.name).toBe('asleep');
  });

  it('una tecla mantenida no debería aburrirlo', () => {
    for (let t = 0; t < ASLEEP_AFTER + 5; t += 0.1) mood.update(0.1, true);
    expect(['bored', 'asleep']).not.toContain(mood.name);
  });

  it('dormido no debería notar el cursor, pero sí una tecla', () => {
    play(mood, 0, ASLEEP_AFTER + 1);
    mood.notice();
    mood.update(1 / 60, false);
    expect(mood.name).toBe('asleep');
    mood.note();
    mood.update(1 / 60, false);
    expect(mood.name).toBe('calm');
  });

  it('dos tirones de lengua seguidos deberían enfadarlo; el dado no', () => {
    mood.poke(0.45);
    mood.update(1 / 60, false);
    expect(mood.name).toBe('calm');
    mood.poke(0.45);
    mood.update(1 / 60, false);
    expect(mood.name).toBe('angry');
    const other = new Mood();
    for (let i = 0; i < 9; i++) other.poke();
    other.update(1 / 60, false);
    expect(other.name).toBe('calm');
  });

  it('force() debería durar lo pedido y luego soltarlo', () => {
    mood.force('angry', 2);
    expect(mood.name).toBe('angry');
    play(mood, 0, 1.9);
    expect(mood.name).toBe('angry');
    play(mood, 0, 0.2);
    expect(mood.name).toBe('calm');
  });

  it('debería avisar solo cuando cambia de humor', () => {
    const listen = vi.fn();
    const stop = mood.subscribe(listen);
    mood.force('happy');
    mood.force('happy');
    expect(listen).toHaveBeenCalledTimes(1);
    stop();
    mood.force('angry');
    expect(listen).toHaveBeenCalledTimes(1);
  });
});
