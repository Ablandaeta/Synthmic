import { describe, it, expect } from 'vitest';
import { BOARDS, CHEEK_WHEELS, DRAWER_ONLY, EAT_BUTTON, PANEL_SIZE, PLACEMENTS, PRESET_BUTTONS, SCREWS, SECTIONS } from './panelLayout';
import { PARAM_IDS } from './params';
import { PRESETS } from './presets';

const HALF = PANEL_SIZE.width / 2;
/** Medio ancho y alto que ocupa cada tipo de control, en unidades del panel. */
const SIZE = { knob: [0.3, 0.3], fader: [0.2, 0], wheel: [0.21, 0.5], lever: [0.2, 0.42], toggle: [0.14, 0.3] } as const;

const boxes = PLACEMENTS.map((p) => {
  const [w, h] = SIZE[p.kind];
  const k = p.scale ?? 1;
  return { id: p.id as string, x0: p.x - w * k, x1: p.x + w * k, v0: p.v - (p.kind === 'fader' ? 0.08 : h * k), v1: p.v + (p.travel ?? h * k) };
});

describe('panelLayout', () => {
  it('cada parámetro debería tener un sitio, y solo uno', () => {
    const placed = [...[...PLACEMENTS, ...CHEEK_WHEELS].map((p) => p.id), ...DRAWER_ONLY];
    expect([...placed].sort()).toEqual([...PARAM_IDS].sort());
  });

  it('todo debería caber dentro del panel', () => {
    for (const b of boxes) {
      expect(b.x0, b.id).toBeGreaterThan(-HALF);
      expect(b.x1, b.id).toBeLessThan(HALF);
      expect(b.v0, b.id).toBeGreaterThan(0);
      expect(b.v1, b.id).toBeLessThan(PANEL_SIZE.height);
    }
  });

  it('ningún control debería pisar a otro', () => {
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      const apart = a.x1 <= b.x0 || b.x1 <= a.x0 || a.v1 <= b.v0 || b.v1 <= a.v0;
      expect(apart, `${a.id} y ${b.id}`).toBe(true);
    }));
  });

  it('ningún control debería pisar el rótulo de otro ni el botón de comer', () => {
    for (const p of PLACEMENTS) {
      const half = p.label.length * 0.043;
      for (const b of boxes) {
        if (b.id === p.id) continue;
        const over = b.x0 < p.x + half && b.x1 > p.x - half && b.v0 < p.labelV + 0.05 && b.v1 > p.labelV - 0.05;
        expect(over, `${b.id} sobre ${p.label}`).toBe(false);
      }
    }
    for (const b of boxes) expect(b.v1 < EAT_BUTTON.v - EAT_BUTTON.fleshy || b.x1 < EAT_BUTTON.x - EAT_BUTTON.fleshy, b.id).toBe(true);
  });

  it('ningún tornillo debería tapar un rótulo', () => {
    for (const p of PLACEMENTS) {
      const half = p.label.length * 0.043;
      for (const [x, v] of SCREWS) {
        const over = Math.abs(x - p.x) < half + 0.05 && Math.abs(v - p.labelV) < 0.12;
        expect(over, `tornillo ${x},${v} sobre ${p.label}`).toBe(false);
      }
    }
  });

  it('cada control debería estar bajo el título de su sección', () => {
    for (const p of PLACEMENTS) {
      if (p.id === 'volume') continue; // va solo, a la salida
      expect(SECTIONS.some((s) => p.x > s.x0 && p.x < s.x1 && p.v < s.v), p.id).toBe(true);
    }
  });

  it('debería haber un botón por sonido guardado y tablas que cubran todo el ancho', () => {
    expect(PRESET_BUTTONS).toHaveLength(PRESETS.length);
    expect(Math.min(...BOARDS.map((b) => b.x0))).toBe(-HALF);
    expect(Math.max(...BOARDS.map((b) => b.x1))).toBe(HALF);
  });
});
