import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeAudio, type FakeNode } from '@/Test/fakeAudio';
import { Looper } from './Looper';

describe('Looper', () => {
  let audio: ReturnType<typeof createFakeAudio>;
  let looper: Looper;
  let tape: { port: { onmessage: ((e: { data: Float32Array }) => void) | null; postMessage: ReturnType<typeof vi.fn> } };
  const addModule = vi.fn().mockResolvedValue(undefined);
  const note = Float32Array.from({ length: 500 }, (_, i) => Math.sin(i));

  beforeEach(() => {
    addModule.mockClear();
    audio = createFakeAudio();
    Object.assign(audio.ctx, { audioWorklet: { addModule } });
    vi.stubGlobal('AudioWorkletNode', vi.fn(function () {
      tape = { port: { onmessage: null, postMessage: vi.fn() } };
      return { ...tape, connect: vi.fn(), disconnect: vi.fn() };
    }));
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:tape' }));
    looper = new Looper(audio.ctx);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const feed = async () => { await looper.swallow(); tape.port.onmessage!({ data: note }); tape.port.onmessage!({ data: note }); };

  it('debería grabar, y al masticar poner el bucle en marcha', async () => {
    await feed();
    expect(looper.chew(() => 0.5)).toBeCloseTo(1, 1);
    const [loop] = audio.all('source') as (FakeNode & { start: ReturnType<typeof vi.fn> })[];
    expect(loop.loop).toBe(true);
    expect(loop.start).toHaveBeenCalledOnce();
    expect(tape.port.postMessage).toHaveBeenCalledWith('stop');
  });

  it('sin nada en la cinta no debería sonar nada', async () => {
    await looper.swallow();
    expect(looper.chew()).toBe(0);
    expect(audio.all('source')).toHaveLength(0);
    looper.burp();
    expect(audio.all('source')).toHaveLength(0);
  });

  it('burp() debería callar el bucle y quedarse vacío', async () => {
    await feed();
    looper.chew(() => 0.5);
    const loop = audio.all('source')[0] as FakeNode & { stop: ReturnType<typeof vi.fn> };
    looper.burp();
    expect(loop.stop).toHaveBeenCalledOnce();
    const after = audio.nodes.length;
    looper.burp();
    expect(audio.nodes).toHaveLength(after);
  });

  it('debería cargar la cinta una sola vez', async () => {
    await feed();
    await feed();
    expect(addModule).toHaveBeenCalledOnce();
  });
});
