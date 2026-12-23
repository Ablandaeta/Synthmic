import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeAudio, paramOf, type FakeNode } from '@/Test/fakeAudio';
import { Effects, ROOMS, roomName, roomsAt } from './Effects';

describe('Effects', () => {
  let audio: ReturnType<typeof createFakeAudio>;
  let fx: Effects;
  beforeEach(() => { audio = createFakeAudio(); fx = new Effects(audio.ctx); });

  /** Los nodos que entran directamente en la salida. */
  const intoOutput = () => audio.nodes.filter((n) => n.outputs.includes(fx.output));

  it('debería dejar pasar la señal seca y arrancar con los efectos en silencio', () => {
    const [dry, ...wet] = intoOutput();
    expect(dry).toBe(fx.input as unknown as FakeNode);
    expect(wet).toHaveLength(2); // eco y coro: las salas no existen todavía
    for (const w of wet) expect(paramOf(w, 'gain').value).toBe(0);
  });

  it('el eco debería ir de un lado al otro y apagarse solo', () => {
    const echoes = audio.all('delay').filter((d) => paramOf(d, 'delayTime').value > 0.1);
    expect(echoes).toHaveLength(2);
    // Cada retraso vuelve al otro, no a sí mismo, siempre con menos fuerza.
    echoes.forEach((echo, i) => {
      const back = audio.all('gain').filter((g) => g.outputs.includes(echo) && (g as unknown) !== fx.input);
      expect(back).toHaveLength(1);
      expect(paramOf(back[0], 'gain').value).toBeLessThan(1);
      const tone = audio.all('filter').find((f) => f.outputs.includes(back[0]))!;
      expect(echoes[1 - i].outputs).toContain(tone);
    });
  });

  it('setWidth() debería separar los ecos y abrir el coro', () => {
    fx.setWidth(1);
    const pans = audio.all('panner').map((p) => paramOf(p, 'pan').value).sort();
    expect(pans).toEqual([-1, -1, 1, 1]);
    fx.setWidth(0);
    expect(audio.all('panner').filter((p) => paramOf(p, 'pan').value === 0)).toHaveLength(2);
  });

  it('setCave() debería construir cada sala solo al entrar, y dejar de alimentarla al salir', () => {
    vi.useFakeTimers();
    expect(audio.all('convolver')).toHaveLength(0);
    fx.setCave(0.25);
    fx.setCave(0.25);
    expect(audio.all('convolver')).toHaveLength(1);
    const cupboard = audio.all('convolver')[0];
    expect((fx.input as unknown as FakeNode).outputs).toContain(cupboard);
    fx.setCave(1);
    vi.runAllTimers();
    expect(audio.all('convolver')).toHaveLength(2);
    expect((fx.input as unknown as FakeNode).outputs).not.toContain(cupboard);
    vi.useRealTimers();
  });

  it('una sala debería terminar en silencio', () => {
    fx.setCave(0.5);
    const buffer = audio.all('convolver')[0].buffer as AudioBuffer;
    const data = buffer.getChannelData(0);
    const loud = (part: Float32Array) => Math.max(...part.map(Math.abs));
    expect(loud(data.slice(0, 200))).toBeGreaterThan(0.05);
    expect(loud(data.slice(-50))).toBeLessThan(loud(data.slice(0, 200)) / 50);
  });
});

describe('las salas', () => {
  it('al aire no debería sonar ninguna, y nunca más de dos a la vez', () => {
    expect(roomsAt(0).every((level) => level === 0)).toBe(true);
    for (let v = 0.01; v <= 1; v += 0.01) {
      const open = roomsAt(v).filter((level) => level > 0.001);
      expect(open.length).toBeGreaterThan(0);
      expect(open.length).toBeLessThanOrEqual(2);
    }
  });

  it('la rueda debería pasar por todas, cada vez más grandes', () => {
    expect([0, 0.25, 0.5, 0.75, 1].map(roomName)).toEqual(['open air', 'cupboard', 'cellar', 'crypt', 'cavern']);
    for (let i = 1; i < ROOMS.length; i++) expect(ROOMS[i].seconds).toBeGreaterThan(ROOMS[i - 1].seconds);
  });
});
