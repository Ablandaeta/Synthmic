import { describe, it, expect } from 'vitest';
import { carve } from './carve';
import type { Slab } from './clay';
import { EYES, KEYS_BOTTOM, KEYS_TOP, PARTS, TEETH, X, Y } from './plan';

const SCALE = 0.5;
const at = ({ data, width, x0, y0 }: Slab, x: number, y: number) => {
  const i = (Math.floor((y - y0) * SCALE) * width + Math.floor((x - x0) * SCALE)) * 4;
  return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
};

describe('carve', () => {
  const upper = carve('upper', SCALE), lower = carve('lower', SCALE);

  it('cada diente debería estar tallado en su sitio', () => {
    for (const { x, length } of TEETH.upper) expect(at(upper, x, KEYS_TOP - 8 + length * 0.4).a).toBeGreaterThan(200);
    for (const { x, length } of TEETH.lower) expect(at(lower, x, KEYS_BOTTOM + 24 - length * 0.4).a).toBeGreaterThan(200);
  });

  it('las encías deberían dejar ver las teclas', () => {
    const middle = (KEYS_TOP + KEYS_BOTTOM) / 2 - 10;
    for (let x = PARTS.lower.x0 + 80; x < PARTS.lower.x1 - 80; x += 40) expect(at(lower, x, middle).a).toBe(0);
  });

  it('el cuerpo debería tener madera en las tablas y carne alrededor del ojo', () => {
    const body = carve('body', SCALE);
    // La media de un corro de puntos: uno suelto puede caer en un brillo.
    const redness = (x: number, y: number, rx: number, ry: number) => {
      let r = 0, g = 0;
      for (let i = 0; i < 24; i++) {
        const p = at(body, x + Math.cos(i * 0.26) * rx, y + Math.sin(i * 0.26) * ry);
        expect(p.a).toBe(255);
        r += p.r; g += p.g;
      }
      return r / g;
    };
    const [{ x, y, a, b }] = EYES;
    expect(redness(x, y, a + 10, b + 12)).toBeGreaterThan(redness(X(-4.7), Y(1.6), 20, 12) * 1.4);
  });
});
