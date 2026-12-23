import { vi } from 'vitest';
import type { AudioEngine } from '@/audio/AudioEngine';

/** El motor de audio sin sonido: apunta lo que le piden. */
export const createEngine = () => ({
  initialize: vi.fn().mockResolvedValue(undefined),
  playTone: vi.fn(), stopTone: vi.fn(), stopAll: vi.fn(),
  setEnvelope: vi.fn(), setEQBand: vi.fn(), setGlissando: vi.fn(), setPolyphony: vi.fn(), setWaveform: vi.fn(),
  setThroat: vi.fn(), setFlesh: vi.fn(), setTalk: vi.fn(), setWidth: vi.fn(),
  setModulation: vi.fn(), setModulationRate: vi.fn(), setVolume: vi.fn(), setEcho: vi.fn(), setCave: vi.fn(), setPitchBend: vi.fn(),
  setMood: vi.fn(), plain: vi.fn(),
  swallow: vi.fn().mockResolvedValue(undefined), chew: vi.fn().mockReturnValue(1.5), burp: vi.fn(), spit: vi.fn(),
});

export type MockEngine = ReturnType<typeof createEngine>;
export const asEngine = (mock: MockEngine) => mock as unknown as AudioEngine;
