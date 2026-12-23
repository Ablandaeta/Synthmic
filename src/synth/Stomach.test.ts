import { beforeEach, describe, expect, it, vi } from 'vitest';
import { asEngine, createEngine, type MockEngine } from '@/Test/mockEngine';
import { FULL, Stomach } from './Stomach';

describe('Stomach', () => {
  let engine: MockEngine;
  let stomach: Stomach;
  const told = vi.fn();
  beforeEach(() => { told.mockClear(); engine = createEngine(); stomach = new Stomach(asEngine(engine)); stomach.onEvent = told; });

  const click = () => { stomach.press(); stomach.tick(0.1); stomach.release(); };

  it('a clics debería tragar, masticar y eructar', () => {
    click();
    expect(stomach.state).toBe('swallowing');
    click();
    expect(stomach.state).toBe('chewing');
    expect(stomach.length).toBe(1.5);
    click();
    expect(stomach.state).toBe('empty');
    expect(told.mock.calls.flat()).toEqual(['open', 'chew', 'burp']);
  });

  it('apretado mientras tocas, debería masticar al soltar', () => {
    stomach.press();
    stomach.tick(1);
    stomach.release();
    expect(stomach.state).toBe('chewing');
  });

  it('si no sonó nada debería cerrarse vacío', () => {
    engine.chew.mockReturnValue(0);
    click(); click();
    expect(stomach.state).toBe('empty');
    expect(told).toHaveBeenLastCalledWith('nothing');
  });

  it('cuando ya no le cabe más debería masticar solo', () => {
    click();
    stomach.tick(FULL + 0.1);
    expect(stomach.state).toBe('chewing');
  });

  it('si el navegador no puede grabar debería decirlo y no quedarse con la boca abierta', async () => {
    engine.swallow.mockRejectedValue(new Error('sin AudioWorklet'));
    click();
    await vi.waitFor(() => expect(stomach.state).toBe('empty'));
    expect(told).toHaveBeenLastCalledWith('choke');
  });

  it('si se cierra antes de poder grabar, no debería quedarse grabando', async () => {
    let ready = () => {};
    engine.swallow.mockReturnValue(new Promise<void>((resolve) => { ready = resolve; }));
    engine.chew.mockReturnValue(0);
    click(); click();
    ready();
    await vi.waitFor(() => expect(engine.spit).toHaveBeenCalledOnce());
  });

  it('empty() debería callarlo sin eructo', () => {
    click(); click();
    stomach.empty();
    expect(engine.spit).toHaveBeenCalledOnce();
    expect(engine.burp).not.toHaveBeenCalled();
    expect(stomach.state).toBe('empty');
  });
});
