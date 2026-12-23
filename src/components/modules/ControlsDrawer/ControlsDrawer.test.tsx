import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Instrument } from '@/synth/Instrument';
import type { PatchStore } from '@/synth/PatchStore';
import { PARAMS, PARAM_IDS } from '@/synth/params';
import { asEngine, createEngine } from '@/Test/mockEngine';
import { ControlsDrawer } from './ControlsDrawer';

describe('<ControlsDrawer />', () => {
  let mimic: Instrument;
  let patch: PatchStore;
  beforeEach(() => { mimic = new Instrument(asEngine(createEngine())); ({ patch } = mimic); });
  afterEach(() => { Reflect.deleteProperty(navigator, 'requestMIDIAccess'); });

  it('debería ofrecer todos los controles del panel', () => {
    render(<ControlsDrawer mimic={mimic} onClose={vi.fn()} />);
    // El bend vuelve solo al centro: en un cajón no tiene sentido.
    const steady = PARAM_IDS.filter((id) => id !== 'pitch');
    expect(screen.getAllByRole('slider')).toHaveLength(steady.length);
    for (const id of steady) expect(screen.getByRole('slider', { name: new RegExp(`^${PARAMS[id].label}`) })).toBeInTheDocument();
  });

  it('debería escribir en el patch al mover un deslizador', () => {
    render(<ControlsDrawer mimic={mimic} onClose={vi.fn()} />);
    fireEvent.change(screen.getByRole('slider', { name: /^Cave/ }), { target: { value: '0.9' } });
    expect(patch.get('cave')).toBeCloseTo(0.9);
  });

  it('debería reflejar los cambios hechos desde el modelo 3D', () => {
    render(<ControlsDrawer mimic={mimic} onClose={vi.fn()} />);
    act(() => patch.set('wave', 3));
    expect(screen.getByRole('slider', { name: /^Wave/ })).toHaveAttribute('aria-valuetext', 'sawtooth');
  });

  it('sin MIDI en el navegador no debería ofrecerlo; con MIDI, debería decir qué teclado escucha', async () => {
    const { unmount } = render(<ControlsDrawer mimic={mimic} onClose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /MIDI/ })).not.toBeInTheDocument();
    unmount();

    const input = { name: 'Bone 61', onmidimessage: null };
    Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => ({ inputs: new Map([['1', input]]) }) });
    render(<ControlsDrawer mimic={mimic} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /MIDI/ }));
    expect(await screen.findByText(/Bone 61/)).toBeInTheDocument();
  });

  it('debería cerrarse con su botón', () => {
    const onClose = vi.fn();
    render(<ControlsDrawer mimic={mimic} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
