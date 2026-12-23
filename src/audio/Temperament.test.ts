import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Temperament } from './Temperament';

const param = () => ({ value: 0, setTargetAtTime: vi.fn() });

describe('Temperament', () => {
  let gains: { connect: ReturnType<typeof vi.fn>; gain: ReturnType<typeof param> }[];
  let filters: { connect: ReturnType<typeof vi.fn>; type: string; frequency: ReturnType<typeof param>; gain: ReturnType<typeof param>; Q: ReturnType<typeof param> }[];
  let throat: { connect: ReturnType<typeof vi.fn>; curve: Float32Array | null; oversample: string };
  let tremble: { connect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; frequency: ReturnType<typeof param> };
  let ctx: AudioContext;

  beforeEach(() => {
    gains = []; filters = [];
    tremble = { connect: vi.fn(), start: vi.fn(), frequency: param() };
    throat = { connect: vi.fn(), curve: null, oversample: 'none' };
    ctx = {
      currentTime: 0,
      createGain: () => { const g = { connect: vi.fn(), gain: { ...param(), value: 1 } }; gains.push(g); return g; },
      createBiquadFilter: () => { const f = { connect: vi.fn(), type: '', frequency: param(), gain: param(), Q: param() }; filters.push(f); return f; },
      createWaveShaper: () => throat,
      createOscillator: () => tremble,
    } as unknown as AudioContext;
  });

  it('debería nacer transparente: filtro abierto y gruñido en silencio', () => {
    new Temperament(ctx);
    const [, , clean, growl] = gains; // antes van las dos del temblor
    expect(filters[0].frequency.value).toBe(20000);
    expect(filters[1].gain.value).toBe(0);
    expect(clean.gain.value).toBe(1);
    expect(growl.gain.value).toBe(0);
  });

  it('la distorsión debería ser simétrica, creciente y sin pasarse de 1', () => {
    new Temperament(ctx);
    const curve = throat.curve!;
    for (let i = 1; i < curve.length; i++) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
    expect(curve[512]).toBeCloseTo(0, 6);
    expect(curve[0]).toBeCloseTo(-curve[1024], 6);
    expect(curve[1024]).toBeLessThanOrEqual(1);
  });

  it('la garganta no debería retrasar la señal: sumada a la limpia, se cancelarían', () => {
    new Temperament(ctx);
    expect(throat.oversample).toBe('none');
    expect(tremble.start).toHaveBeenCalledOnce();
  });

  it('set() debería cambiar despacio y bajar lo limpio cuando sube el gruñido', () => {
    const temper = new Temperament(ctx);
    temper.set({ drive: 1, shade: 1300, shine: 4 });
    const [, , clean, growl] = gains; // antes van las dos del temblor
    expect(filters[0].frequency.setTargetAtTime).toHaveBeenCalledWith(1300, 0, expect.any(Number));
    expect(filters[1].gain.setTargetAtTime).toHaveBeenCalledWith(4, 0, expect.any(Number));
    expect(clean.gain.setTargetAtTime.mock.calls[0][0]).toBeLessThan(1);
    expect(growl.gain.setTargetAtTime.mock.calls[0][0]).toBeGreaterThan(0);
  });
});
