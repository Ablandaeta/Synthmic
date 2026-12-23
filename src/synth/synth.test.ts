import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { asEngine, createEngine } from '@/Test/mockEngine';
import { Instrument } from './Instrument';
import { PARAMS, PARAM_IDS, fromUnit, toUnit } from './params';
import { PRESETS, patchFromRoll } from './presets';
import { EVEN } from '@/audio/Voice';
import { midiToFrequency } from './Performer';
import { scoreSong } from './song';
import { FIRST_MIDI, LAST_MIDI } from '@/data/note';

describe('params', () => {
  it('toUnit() y fromUnit() deberían ser inversas en todo el recorrido', () => {
    for (const id of PARAM_IDS) {
      const { min, max, initial } = PARAMS[id];
      expect(fromUnit(id, toUnit(id, initial))).toBeCloseTo(initial, 5);
      expect(fromUnit(id, 0)).toBeCloseTo(min, 5);
      expect(fromUnit(id, 1)).toBeCloseTo(max, 5);
      expect(fromUnit(id, 7)).toBeCloseTo(max, 5);
    }
  });
});

describe('Instrument', () => {
  let engine: ReturnType<typeof createEngine>;
  let mimic: Instrument;

  beforeEach(() => {
    engine = createEngine();
    mimic = new Instrument(asEngine(engine));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('debería enviar el sonido inicial completo al motor al nacer', () => {
    expect(engine.setVolume).toHaveBeenCalledWith(PARAMS.volume.initial);
    expect(engine.setWaveform).toHaveBeenCalledWith('sawtooth');
  });

  it('set() debería avisar al motor y a los suscriptores una sola vez, y nada si no cambia', () => {
    const listen = vi.fn();
    mimic.patch.subscribe(listen);
    mimic.patch.set('echo', 0.5);
    mimic.patch.set('echo', 0.5);
    expect(engine.setEcho).toHaveBeenLastCalledWith(0.5);
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it('set() debería respetar los límites del parámetro', () => {
    mimic.patch.set('volume', 9);
    expect(mimic.patch.get('volume')).toBe(1);
  });

  it('subir el glide debería pasar a una voz, y subir las voces apagar el glide', () => {
    mimic.patch.set('glide', 0.4);
    expect(mimic.patch.get('voices')).toBe(1);
    mimic.patch.set('voices', 6);
    expect(mimic.patch.get('glide')).toBe(0);
  });

  it('cambiar de octava con una tecla apretada no debería dejar la nota colgada', () => {
    mimic.performer.noteOn(60);
    mimic.patch.set('octave', 1);
    mimic.performer.noteOff(60);
    expect(engine.playTone).toHaveBeenCalledWith(midiToFrequency(60), EVEN);
    expect(engine.stopTone).toHaveBeenCalledWith(midiToFrequency(60));
  });

  it('hold debería sostener la nota, soltarla al repetir la tecla y soltar todo al apagarse', () => {
    mimic.patch.set('hold', 1);
    mimic.performer.noteOn(60); mimic.performer.noteOff(60);
    mimic.performer.noteOn(64); mimic.performer.noteOff(64);
    expect(engine.stopTone).not.toHaveBeenCalled();
    mimic.performer.noteOn(60);
    expect(engine.stopTone).toHaveBeenCalledTimes(1);
    mimic.patch.set('hold', 0);
    expect(engine.stopTone).toHaveBeenCalledTimes(2);
    expect(mimic.performer.busy).toBe(false);
  });

  it('los presets y las tiradas deberían quedar dentro de los límites', () => {
    const rolls = Array.from({ length: 200 }, (_, i) => patchFromRoll(1 + (i % 20)));
    for (const patch of [...PRESETS.map((p) => p.patch), ...rolls]) {
      for (const [id, value] of Object.entries(patch)) {
        const { min, max } = PARAMS[id as keyof typeof PARAMS];
        expect(value).toBeGreaterThanOrEqual(min);
        expect(value).toBeLessThanOrEqual(max);
      }
    }
  });

  it('roll() debería dar un número de d20', () => {
    expect(mimic.roll(() => 0)).toBe(1);
    expect(mimic.roll(() => 0.999)).toBe(20);
  });

  it('sing() debería tocar toda la canción, dentro del teclado, y terminar en silencio', async () => {
    vi.useFakeTimers();
    const notes = scoreSong().flatMap((e) => e.notes);
    expect(Math.min(...notes)).toBeGreaterThanOrEqual(FIRST_MIDI);
    expect(Math.max(...notes)).toBeLessThanOrEqual(LAST_MIDI);

    await mimic.sing();
    expect(mimic.isSinging).toBe(true);
    vi.runAllTimers();
    expect(engine.playTone).toHaveBeenCalledTimes(notes.length);
    expect(mimic.isSinging).toBe(false);
    expect(mimic.performer.busy).toBe(false);
  });

  it('hush() debería cortar la canción a la mitad', async () => {
    vi.useFakeTimers();
    await mimic.sing();
    vi.advanceTimersByTime(900);
    const played = engine.playTone.mock.calls.length;
    mimic.hush();
    vi.runAllTimers();
    expect(engine.playTone).toHaveBeenCalledTimes(played);
    expect(engine.stopAll).toHaveBeenCalled();
  });

  describe('humor', () => {
    it('Temper a cero debería dejar el sonido intacto aunque esté furioso', () => {
      mimic.patch.set('temper', 0);
      mimic.mood.force('angry');
      mimic.tick(0.1);
      const { drive, shine, droop, wobble, shade } = engine.setMood.mock.lastCall![0];
      expect([drive, shine, droop + 0, wobble]).toEqual([0, 0, 0, 0]);
      expect(shade).toBe(20000);
    });

    it('tick() solo debería hablarle al motor cuando algo cambia', () => {
      for (let i = 0; i < 20; i++) mimic.tick(0.02);
      expect(engine.setMood).toHaveBeenCalledTimes(1);
      mimic.mood.force('happy');
      mimic.tick(0.02);
      expect(engine.setMood).toHaveBeenCalledTimes(2);
    });

    it('no debería tararear hasta que alguien haya tocado', () => {
      vi.useFakeTimers();
      mimic.hum();
      vi.runAllTimers();
      expect(engine.playTone).not.toHaveBeenCalled();
    });

    it('tararear debería bajar la tecla sin contar como que tocas tú, ni quedarse colgado con Hold', () => {
      vi.useFakeTimers();
      mimic.performer.noteOn(60);
      mimic.performer.noteOff(60);
      mimic.patch.set('hold', 1);
      engine.playTone.mockClear(); engine.stopTone.mockClear();
      mimic.hum();
      vi.advanceTimersByTime(100);
      expect(engine.playTone).toHaveBeenCalledTimes(1);
      expect(mimic.performer.busy).toBe(false);
      expect(mimic.performer.pressed.size).toBe(1);
      vi.runAllTimers();
      expect(engine.playTone).toHaveBeenCalledTimes(4);
      expect(engine.stopTone).toHaveBeenCalledTimes(4);
      expect(mimic.performer.pressed.size).toBe(0);
    });

    /** Deja pasar el tiempo como lo haría quien lo dibuja. */
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += 0.05) { mimic.tick(0.05); vi.advanceTimersByTime(50); }
    };
    const phrase = (...notes: number[]) => {
      for (const n of notes) { mimic.performer.noteOn(n); live(0.2); mimic.performer.noteOff(n); live(0.05); }
    };

    it('al terminar una frase debería contestar, y no contestarse a sí mismo', () => {
      vi.useFakeTimers();
      phrase(60, 64, 67);
      expect(engine.playTone).toHaveBeenCalledTimes(3);
      live(8);
      const answered = engine.playTone.mock.calls.length;
      expect(answered).toBeGreaterThan(3);
      live(8);
      expect(engine.playTone).toHaveBeenCalledTimes(answered);
      expect(mimic.performer.pressed.size).toBe(0);
    });

    it('no debería contestar a dos notas sueltas ni con Answer apagado', () => {
      vi.useFakeTimers();
      phrase(60, 64);
      live(4);
      expect(engine.playTone).toHaveBeenCalledTimes(2);
      mimic.patch.set('answer', 0);
      phrase(60, 64, 67);
      live(4);
      expect(engine.playTone).toHaveBeenCalledTimes(5);
    });

    it('con la boca llena no debería contestar, y comer debería alegrarlo', () => {
      vi.useFakeTimers();
      mimic.stomach.press();
      phrase(60, 64, 67);
      live(3);
      expect(engine.playTone).toHaveBeenCalledTimes(3);
      mimic.stomach.press();
      expect(engine.chew).toHaveBeenCalledOnce();
      live(0.2);
      expect(mimic.mood.name).toBe('happy');
    });

    it('al irse debería vaciar el estómago y dejar las voces como las del clásico', () => {
      mimic.stomach.press();
      mimic.rest();
      expect(mimic.stomach.state).toBe('empty');
      expect(engine.spit).toHaveBeenCalled();
      expect(engine.plain).toHaveBeenCalled();
    });

    it('tocar una tecla debería callarlo', () => {
      vi.useFakeTimers();
      mimic.performer.noteOn(60);
      mimic.performer.noteOff(60);
      mimic.hum();
      vi.advanceTimersByTime(100);
      engine.playTone.mockClear();
      mimic.performer.noteOn(72);
      vi.runAllTimers();
      expect(engine.playTone).toHaveBeenCalledTimes(1);
    });
  });
});
