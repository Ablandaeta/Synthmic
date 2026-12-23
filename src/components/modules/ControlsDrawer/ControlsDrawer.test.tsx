import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '@/audio/AudioEngine';
import { PatchStore } from '@/synth/PatchStore';
import { PARAMS, PARAM_IDS } from '@/synth/params';
import { ControlsDrawer } from './ControlsDrawer';

// Cualquier método del motor vale: aquí solo importa el cajón.
const engine = new Proxy({}, { get: () => vi.fn() }) as AudioEngine;

describe('<ControlsDrawer />', () => {
  let patch: PatchStore;
  beforeEach(() => { patch = new PatchStore(engine); });

  it('debería ofrecer todos los controles que cambian el sonido', () => {
    render(<ControlsDrawer patch={patch} onClose={vi.fn()} />);
    // El bend vuelve solo al centro y la lengua no suena.
    const audible = PARAM_IDS.filter((id) => id !== 'pitch' && id !== 'tongue');
    expect(screen.getAllByRole('slider')).toHaveLength(audible.length);
    for (const id of audible) expect(screen.getByRole('slider', { name: new RegExp(`^${PARAMS[id].label}`) })).toBeInTheDocument();
  });

  it('debería escribir en el patch al mover un deslizador', () => {
    render(<ControlsDrawer patch={patch} onClose={vi.fn()} />);
    fireEvent.change(screen.getByRole('slider', { name: /^Cave/ }), { target: { value: '0.9' } });
    expect(patch.get('cave')).toBeCloseTo(0.9);
  });

  it('debería reflejar los cambios hechos desde el modelo 3D', () => {
    render(<ControlsDrawer patch={patch} onClose={vi.fn()} />);
    act(() => patch.set('wave', 3));
    expect(screen.getByRole('slider', { name: /^Wave/ })).toHaveAttribute('aria-valuetext', 'sawtooth');
  });

  it('debería cerrarse con su botón', () => {
    const onClose = vi.fn();
    render(<ControlsDrawer patch={patch} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
