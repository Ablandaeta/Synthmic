import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const { engine } = vi.hoisted(() => {
  const methods = new Map<string, ReturnType<typeof vi.fn>>();
  return {
    engine: new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
      get: (_, name: string) => {
        if (!methods.has(name)) methods.set(name, vi.fn());
        return methods.get(name);
      },
    }),
  };
});

vi.mock('@/hooks', async (original) => ({ ...(await original<object>()), useSynth: () => engine }));
// jsdom no tiene WebGL, y el sinte clásico ya tiene sus propias pruebas.
vi.mock('@/components/modules/MimicStage', () => ({ MimicStage: () => <div data-testid="stage" /> }));
vi.mock('@/pages/Classic/Classic', () => ({ default: () => <h1>Classic</h1> }));

const go = async (hash: string) => {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
};

describe('<App />', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  });
  beforeEach(async () => { await go(''); vi.clearAllMocks(); });

  it('debería abrir en la portada, con el mimic detrás', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Careful');
    expect(screen.getByTestId('stage')).toBeInTheDocument();
  });

  it('#play debería cambiar el texto por los controles sin volver a montar el mimic', async () => {
    render(<App />);
    const stage = screen.getByTestId('stage');
    await go('#play');
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByTestId('stage')).toBe(stage);
    fireEvent.click(screen.getByRole('button', { name: 'Controls' }));
    expect(screen.getByRole('complementary', { name: 'Controls' })).toBeInTheDocument();
  });

  it('#classic debería mostrar el sinte original', async () => {
    render(<App />);
    await go('#classic');
    expect(await screen.findByRole('heading', { name: 'Classic' })).toBeInTheDocument();
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('#flat debería mostrar el panel en plano, sin la escena 3D', async () => {
    render(<App />);
    await go('#flat');
    expect(await screen.findByRole('heading', { name: 'The panel, flat' })).toBeInTheDocument();
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('los botones de la portada deberían cambiarle el humor, y tocar lo anuncia', async () => {
    render(<App />);
    const angry = screen.getByRole('button', { name: 'Angry' });
    fireEvent.click(angry);
    expect(angry).toHaveAttribute('aria-pressed', 'true');
    await go('#play');
    expect(screen.getByText('Angry')).toBeInTheDocument();
  });

  it('debería tocar con el teclado de la computadora: A es do central', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'a' });
    expect(engine.playTone.mock.calls[0][0]).toBeCloseTo(261.63, 1);
    fireEvent.keyUp(window, { key: 'a' });
    expect(engine.stopTone.mock.calls[0][0]).toBeCloseTo(261.63, 1);
  });

  it('debería callarse si la ventana pierde el foco', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 'a' });
    engine.stopAll.mockClear();
    fireEvent.blur(window);
    expect(engine.stopAll).toHaveBeenCalled();
  });
});
