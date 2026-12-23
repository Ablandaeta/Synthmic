import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeAudio, paramOf, type FakeNode } from '@/Test/fakeAudio';
import { EVEN, NO_FLESH, OPEN_THROAT, Voice, loudnessOf, type VoiceSettings } from './Voice';

const plain: VoiceSettings = {
  frequency: 440, waveform: 'triangle', detune: 0, velocity: EVEN, throat: OPEN_THROAT, flesh: NO_FLESH,
  envelope: { attack: 0.01, decay: 0.1, sustain: 0.8, release: 0.2 },
};

describe('Voice', () => {
  let audio: ReturnType<typeof createFakeAudio>;
  const output = { kind: 'bus' } as unknown as AudioNode;
  const sing = (settings: Partial<VoiceSettings> = {}) => new Voice(audio.ctx, { ...plain, ...settings }, output);
  /** Lo último antes de la salida: la fuerza de la nota. */
  const strength = () => paramOf(audio.nodes.find((n) => n.outputs.includes(output)), 'gain').value;
  const cutoff = () => paramOf(audio.all('filter').find((f) => f.type === 'lowpass'), 'frequency').value;

  beforeEach(() => { vi.useFakeTimers(); audio = createFakeAudio(); });
  afterEach(() => { vi.useRealTimers(); });

  it('sin adornos debería ser un solo oscilador con el filtro abierto', () => {
    sing();
    expect(audio.all('oscillator')).toHaveLength(1);
    expect(audio.all('source')).toHaveLength(0);
    expect(cutoff()).toBe(20000);
    for (const f of audio.all('filter')) expect(paramOf(f, 'detune').plan).toHaveLength(0);
  });

  it('Fat, Sub y Breath deberían añadir su capa solo cuando se piden, también a media nota', () => {
    const voice = sing({ flesh: { fat: 0.5, sub: 0, breath: 0 } });
    const [main, twin] = audio.all('oscillator');
    // Desafinados a los dos lados: la nota, en el centro, sigue afinada.
    expect(paramOf(main, 'detune').value).toBeLessThan(0);
    expect(paramOf(twin, 'detune').value).toBeCloseTo(-paramOf(main, 'detune').value);

    voice.setFlesh({ fat: 0.5, sub: 0.6, breath: 0.4 });
    voice.setFlesh({ fat: 0.5, sub: 0.7, breath: 0.4 });
    expect(audio.all('oscillator')).toHaveLength(3);
    expect(paramOf(audio.all('oscillator')[2], 'frequency').value).toBe(220);
    expect(audio.all('source')).toHaveLength(1);
  });

  it('más fuerte debería sonar más alto y más brillante', () => {
    sing({ velocity: 0.3, throat: { ...OPEN_THROAT, open: 1000 } });
    const soft = [strength(), cutoff()];
    audio = createFakeAudio();
    sing({ velocity: 1, throat: { ...OPEN_THROAT, open: 1000 } });
    expect(strength()).toBeGreaterThan(soft[0] * 1.8);
    expect(cutoff()).toBeGreaterThan(soft[1] * 1.8);
    expect(loudnessOf(EVEN)).toBeCloseTo(1);
  });

  it('Gulp debería abrir el filtro de golpe y Snap devolverlo a su sitio', () => {
    sing({ throat: { open: 800, bite: 4, gulp: 0.5, snap: 0.6 } });
    const plan = paramOf(audio.all('filter')[0], 'detune').plan;
    expect(plan.map(([method]) => method)).toEqual(['set', 'line', 'target']);
    expect(plan[1][1]).toBeGreaterThan(1200); // más de una octava
    expect(plan[2][1]).toBe(0);
  });

  it('mover Open con la nota apretada debería notarse, y las notas agudas abren más', () => {
    const voice = sing({ frequency: 261.63, throat: { ...OPEN_THROAT, open: 1000 } });
    expect(cutoff()).toBeCloseTo(1000, 0);
    voice.setThroat({ ...OPEN_THROAT, open: 400 });
    expect(cutoff()).toBeCloseTo(400, 0);
    voice.glideFrequency(1046.5, 0.1);
    expect(cutoff()).toBeGreaterThan(500);
  });

  it('stop() debería apagar todas las capas y luego soltar los nodos, una sola vez', () => {
    const voice = sing({ flesh: { fat: 0.5, sub: 0.5, breath: 0.5 } });
    voice.stop();
    voice.stop();
    vi.runAllTimers();
    const sources = [...audio.all('oscillator'), ...audio.all('source')] as (FakeNode & { stop: ReturnType<typeof vi.fn> })[];
    expect(sources).toHaveLength(4);
    for (const s of sources) expect(s.stop).toHaveBeenCalledOnce();
    for (const g of [...audio.all('gain'), ...audio.all('filter')]) expect(g.outputs).toHaveLength(0);
  });
});
