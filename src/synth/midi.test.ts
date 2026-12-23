import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asEngine, createEngine, type MockEngine } from '@/Test/mockEngine';
import { Instrument } from './Instrument';
import { connectMidi, handleMidi } from './midi';
import { midiToFrequency } from './Performer';

describe('MIDI', () => {
  let engine: MockEngine;
  let mimic: Instrument;
  beforeEach(() => { engine = createEngine(); mimic = new Instrument(asEngine(engine)); });

  it('una nota debería sonar con la fuerza con que se tocó', () => {
    handleMidi(mimic, [0x90, 69, 127]);
    expect(engine.playTone).toHaveBeenCalledWith(midiToFrequency(69), 1);
    handleMidi(mimic, [0x80, 69, 0]);
    expect(engine.stopTone).toHaveBeenCalledWith(midiToFrequency(69));
  });

  it('una nota con fuerza cero es soltarla, en cualquier canal', () => {
    handleMidi(mimic, [0x93, 60, 64]);
    handleMidi(mimic, [0x93, 60, 0]);
    expect(mimic.performer.busy).toBe(false);
  });

  it('la rueda, el pedal y el bend deberían mover los mandos del panel', () => {
    handleMidi(mimic, [0xb0, 1, 127]);
    expect(mimic.patch.get('mod')).toBe(100);
    handleMidi(mimic, [0xb0, 64, 127]);
    expect(mimic.patch.get('hold')).toBe(1);
    handleMidi(mimic, [0xe0, 0, 64]);
    expect(mimic.patch.get('pitch')).toBeCloseTo(0);
    handleMidi(mimic, [0xe0, 0, 0]);
    expect(mimic.patch.get('pitch')).toBe(-200);
  });

  it('debería escuchar los teclados que haya y los que se enchufen después', async () => {
    const plug = (name: string) => ({ name, onmidimessage: null as ((e: { data: Uint8Array }) => void) | null });
    const inputs = new Map([['1', plug('Bone 61')]]);
    const access = { inputs, onstatechange: null as (() => void) | null };
    const nav = { requestMIDIAccess: vi.fn().mockResolvedValue(access) } as unknown as Navigator;
    expect(await connectMidi(mimic, nav)).toEqual(['Bone 61']);

    inputs.set('2', plug('Fang 25'));
    access.onstatechange!();
    inputs.get('2')!.onmidimessage!({ data: new Uint8Array([0x90, 60, 100]) });
    expect(mimic.performer.busy).toBe(true);
  });
});
