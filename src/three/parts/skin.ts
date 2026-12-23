import * as THREE from 'three';
import { BOARDS, EYE_SPOTS, PLACEMENTS } from '@/synth/panelLayout';
import { PANEL } from '../layout';
import { mesh } from '../geometry';
import { noise3, smoothstep } from '../noise';
import { capsule, ellipsoid, meshSDF, smax, smin, type SDF } from '../sdf';
import type { Materials } from '../materials';
import { graft, skin } from './flesh';

// La carne que asoma por el panel: dos ojos y el anillo del volumen.

export interface EyeSpec { x: number; y: number; z: number; radius: number; width: number; height: number }

const { big, small } = EYE_SPOTS;
export const EYES: [EyeSpec, EyeSpec] = [
  { x: big.x, y: big.v, z: 0.05, radius: 0.37, width: 0.35, height: 0.23 },
  { x: small.x, y: small.v, z: 0.02, radius: 0.27, width: 0.265, height: 0.165 },
];

export const BOARD_GRAIN = 0.115;
/** La veta de la tabla que hay justo debajo de un punto del panel. */
export const grainAt = (x: number, v: number): [number, number] => {
  const board = BOARDS.find((b) => x >= b.x0 && x <= b.x1 && v >= b.v0 && v <= b.v1) ?? BOARDS[0];
  return [x * BOARD_GRAIN + board.grain[0], v * BOARD_GRAIN * 2 + board.grain[1]];
};

/** Almendra 2D (vesica): el contorno del ojo abierto. */
const almond = (x: number, y: number, a: number, b: number) => {
  const r = (a * a + b * b) / (2 * b), o = r - b;
  return Math.max(Math.hypot(x, y + o) - r, Math.hypot(x, y - o) - r);
};

const eyeField = (e: EyeSpec, body: SDF): SDF => (x, y, z) => {
  const lx = x - e.x, ly = y - e.y;
  const open = almond(lx, ly, e.width, e.height);
  let d = body(x, y, z);
  // Pliegues concéntricos marcados con espátula, que se apagan al alejarse del ojo.
  if (d < 0.2 && open > 0) {
    const fade = smoothstep(0.04, 0.1, open) * (1 - smoothstep(0.24, 0.46, open));
    d += Math.pow(0.5 + 0.5 * Math.sin(open * 52 + noise3(x * 2.4, y * 2.4, 0, 3) * 4), 2) * 0.032 * fade;
  }
  // Borde grueso del párpado, pegado a la esfera del ojo.
  const s = e.radius + 0.012;
  const surf = e.z + Math.sqrt(Math.max(0.0004, s * s - lx * lx - ly * ly));
  d = smin(d, Math.hypot(open - 0.035, z - surf) - 0.055, 0.07);
  d = smax(d, -Math.max(open, -(z - e.z)), 0.03);
  if (Math.abs(d) < 0.08) d += (noise3(x * 5, y * 5, z * 5, 5) - 0.5) * 0.018;
  return d;
};

export const createSkin = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'panel-flesh';
  const add = (flesh: SDF, min: [number, number], max: [number, number], top: number, cell = 0.026) => {
    // La tabla forma parte del bulto: la piel se levanta de ella en vez de estar pegada encima.
    const sheet: SDF = (x, y, z) => smin(flesh(x, y, z), z - 0.007, 0.11);
    const geo = meshSDF(sheet, { min: [min[0], Math.max(0.02, min[1]), -0.08], max: [max[0], Math.min(PANEL.length - 0.02, max[1]), top], cell, uvScale: 0.8, color: skin });
    group.add(mesh(graft(geo, { flesh, grain: grainAt, flat: (x, y) => [x, y, 0.006] }), m.patch, 'skin'));
  };

  const { x: bx, v: by } = big;
  add(eyeField(EYES[0], (x, y, z) => {
    let d = ellipsoid(x, y, z, bx + 0.02, by + 0.02, 0, 0.6, 0.48, 0.34);
    d = smin(d, ellipsoid(x, y, z, bx - 0.14, by - 0.32, 0, 0.42, 0.22, 0.2), 0.2);
    d = smin(d, ellipsoid(x, y, z, bx + 0.5, by - 0.04, 0, 0.22, 0.22, 0.13), 0.2);
    d = smin(d, ellipsoid(x, y, z, bx + 0.58, by - 0.4, 0, 0.13, 0.12, 0.12), 0.07);
    return smin(d, ellipsoid(x, y, z, bx - 0.52, by - 0.02, 0, 0.2, 0.17, 0.13), 0.16);
  }), [bx - 0.98, by - 0.78], [bx + 0.98, by + 0.8], 0.62);

  // El ojo pequeño estira la cola hasta la perilla del carácter.
  const { x: sx, v: sy } = small;
  const knob = PLACEMENTS.find((p) => p.id === 'temper')!;
  add(eyeField(EYES[1], (x, y, z) => {
    let d = ellipsoid(x, y, z, sx, sy, 0, 0.43, 0.35, 0.27);
    d = smin(d, capsule(x, y, z, sx - 0.2, sy - 0.14, 0.03, sx - 0.46, sy - 0.32, 0.04, 0.17, 0.11), 0.13);
    return smin(d, capsule(x, y, z, sx - 0.46, sy - 0.32, 0.04, knob.x + 0.02, knob.v - 0.36, 0.02, 0.1, 0.055), 0.07);
  }), [knob.x - 0.3, sy - 0.62], [sx + 0.74, sy + 0.66], 0.5);

  for (const { x: cx, v: cy, fleshy } of PLACEMENTS) {
    if (!fleshy) continue;
    const ring: SDF = (x, y, z) => {
      const a = Math.atan2(y - cy, x - cx);
      const r = 0.12 * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7));
      return Math.hypot(Math.hypot(x - cx, y - cy) - fleshy, (z - 0.02) * 0.9) - r + (noise3(x * 5, y * 5, z * 5, 2) - 0.5) * 0.025;
    };
    add(ring, [cx - fleshy - 0.4, cy - fleshy - 0.4], [Math.min(6.36, cx + fleshy + 0.4), cy + fleshy + 0.4], 0.24);
  }
  return group;
};
