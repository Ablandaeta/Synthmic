import { vi } from 'vitest';

// Un contexto de audio de mentira que recuerda el cableado: qué nodos hay, a dónde van
// y en qué valor acabó cada parámetro. No suena, pero se le puede preguntar.

export interface FakeParam {
  value: number;
  /** Todo lo programado, en orden: [método, valor, instante]. */
  plan: [string, number, number][];
}

export interface FakeNode {
  kind: string;
  outputs: unknown[];
  connect: (to: unknown) => unknown;
  disconnect: ReturnType<typeof vi.fn>;
  [key: string]: unknown;
}

const createParam = (value = 0): FakeParam => {
  const p: FakeParam = { value, plan: [] };
  const note = (method: string) => (v: number, at: number) => { p.plan.push([method, v, at]); p.value = v; return p; };
  return Object.assign(p, {
    setValueAtTime: note('set'), linearRampToValueAtTime: note('line'), exponentialRampToValueAtTime: note('curve'), setTargetAtTime: note('target'),
    cancelScheduledValues: vi.fn(),
  });
};

export const createFakeAudio = (sampleRate = 1000) => {
  const nodes: FakeNode[] = [];
  const make = (kind: string, params: Record<string, number> = {}, extra: Record<string, unknown> = {}) => () => {
    const node: FakeNode = {
      kind, outputs: [],
      connect(to) { node.outputs.push(to); return to; },
      disconnect: vi.fn((to?: unknown) => { node.outputs = to ? node.outputs.filter((o) => o !== to) : []; }),
      ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, createParam(v)])),
      ...extra,
    };
    nodes.push(node);
    return node;
  };
  const playable = () => ({ start: vi.fn(), stop: vi.fn() });
  const ctx = {
    currentTime: 0, sampleRate, destination: { kind: 'destination' },
    createGain: make('gain', { gain: 1 }),
    createDelay: make('delay', { delayTime: 0 }),
    createBiquadFilter: make('filter', { frequency: 350, detune: 0, Q: 1, gain: 0 }, { type: 'lowpass' }),
    createStereoPanner: make('panner', { pan: 0 }),
    createConvolver: make('convolver', {}, { buffer: null }),
    createOscillator: () => Object.assign(make('oscillator', { frequency: 440, detune: 0 }, { type: 'sine' })(), playable()),
    createBufferSource: () => Object.assign(make('source', { playbackRate: 1 }, { buffer: null, loop: false })(), playable()),
    createBuffer: (channels: number, length: number, rate: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate: rate, numberOfChannels: channels, getChannelData: (i: number) => data[i] };
    },
  };
  return {
    ctx: ctx as unknown as AudioContext,
    nodes,
    all: (kind: string) => nodes.filter((n) => n.kind === kind),
  };
};

/** El valor de un parámetro de un nodo de mentira. */
export const paramOf = (node: unknown, name: string) => (node as Record<string, FakeParam>)[name];
