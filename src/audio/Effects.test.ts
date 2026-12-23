import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Effects } from './Effects';

const param = () => ({ value: 0, setTargetAtTime: vi.fn() });
const node = (extra = {}) => ({ connect: vi.fn(), ...extra });

describe('Effects', () => {
  let gains: ReturnType<typeof makeGain>[];
  const makeGain = () => node({ gain: param() }) as { connect: ReturnType<typeof vi.fn>; gain: ReturnType<typeof param> };
  let ctx: AudioContext;
  const samples = new Float32Array(3200);

  beforeEach(() => {
    gains = [];
    ctx = {
      currentTime: 0,
      sampleRate: 1000,
      createGain: vi.fn(() => { const g = makeGain(); gains.push(g); return g; }),
      createDelay: vi.fn(() => node({ delayTime: param() })),
      createBiquadFilter: vi.fn(() => node({ type: '', frequency: param() })),
      createConvolver: vi.fn(() => node({ buffer: null })),
      createBuffer: vi.fn(() => ({ getChannelData: () => samples })),
    } as unknown as AudioContext;
  });

  it('debería dejar pasar la señal seca y arrancar con los efectos en silencio', () => {
    const fx = new Effects(ctx);
    expect(fx.input.connect).toHaveBeenCalledWith(fx.output);
    const [, , , echo, cave] = gains;
    expect(echo.gain.value).toBe(0);
    expect(cave.gain.value).toBe(0);
  });

  it('debería mantener el feedback del eco por debajo de 1 para que no se dispare', () => {
    new Effects(ctx);
    expect(gains[2].gain.value).toBeGreaterThan(0);
    expect(gains[2].gain.value).toBeLessThan(1);
  });

  it('setEcho() y setCave() deberían suavizar el cambio de mezcla', () => {
    const fx = new Effects(ctx);
    fx.setEcho(1);
    fx.setCave(0.5);
    expect(gains[3].gain.setTargetAtTime).toHaveBeenCalledWith(0.7, 0, 0.05);
    expect(gains[4].gain.setTargetAtTime).toHaveBeenCalledWith(0.45, 0, 0.05);
  });

  it('debería generar una cueva que termina en silencio', () => {
    new Effects(ctx);
    const head = Math.max(...samples.slice(0, 300).map(Math.abs));
    const tail = Math.max(...samples.slice(-300).map(Math.abs));
    expect(head).toBeGreaterThan(0.05);
    expect(tail).toBeLessThan(head / 50);
  });
});
