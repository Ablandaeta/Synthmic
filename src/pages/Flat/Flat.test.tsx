import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Instrument } from '@/synth/Instrument';
import { PLACEMENTS } from '@/synth/panelLayout';
import { PARAMS } from '@/synth/params';
import { asEngine, createEngine } from '@/Test/mockEngine';
import Flat from './Flat';

describe('Flat', () => {
  let engine: ReturnType<typeof createEngine>;
  let mimic: Instrument;

  beforeEach(() => {
    engine = createEngine();
    mimic = new Instrument(asEngine(engine));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('debería ofrecer todos los controles del panel por su nombre', () => {
    render(<Flat mimic={mimic} />);
    for (const { id } of PLACEMENTS) {
      const { label, step, min, max } = PARAMS[id];
      expect(screen.getByRole(step === max - min ? 'switch' : 'slider', { name: label })).toBeInTheDocument();
    }
  });

  it('las flechas deberían mover un control y su valor anunciado', () => {
    render(<Flat mimic={mimic} />);
    const volume = screen.getByRole('slider', { name: PARAMS.volume.label });
    const before = mimic.patch.get('volume');
    fireEvent.keyDown(volume, { key: 'ArrowDown' });
    expect(mimic.patch.get('volume')).toBeLessThan(before);
    expect(Number(volume.getAttribute('aria-valuenow'))).toBeCloseTo(mimic.patch.get('volume'), 5);
  });

  it('un botón de hueso debería cargar su sonido', () => {
    render(<Flat mimic={mimic} />);
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(mimic.preset).toBe(1);
  });

  it('debería contar el humor en texto', () => {
    vi.useFakeTimers();
    render(<Flat mimic={mimic} />);
    act(() => { mimic.mood.force('angry'); });
    expect(screen.getByRole('status')).toHaveTextContent('Angry');
    act(() => { vi.advanceTimersByTime(200); });
    expect(engine.setMood).toHaveBeenLastCalledWith(expect.objectContaining({ drive: expect.any(Number) }));
    expect(engine.setMood.mock.lastCall![0].drive).toBeGreaterThan(0);
  });

  it('al salir debería dejar el motor sin humor para el sinte clásico', () => {
    const { unmount } = render(<Flat mimic={mimic} />);
    act(() => { mimic.mood.force('angry'); });
    mimic.tick(0.1);
    unmount();
    expect(engine.setMood).toHaveBeenLastCalledWith({ drive: 0, shade: 20000, shine: 0, droop: 0, wobble: 0 });
  });
});
