import { BOARDS, EAT_BUTTON, EYE_SPOTS, PANEL_SIZE, PLACEMENTS } from '@/synth/panelLayout';
import { noise3, smoothstep } from './noise';
import { capsule, ellipsoid, smax, smin, type SDF } from './shapes';

// La carne que asoma por el panel: dos ojos, el anillo del volumen y la boca del estómago.
// Son formas puras, en unidades del panel: el modelo 3D las convierte en malla y el panel
// plano las aplasta contra la tabla.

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

/** Un trozo de carne y la caja que lo contiene: x, alto y hasta dónde sobresale. */
export interface Lump { flesh: SDF; min: [number, number]; max: [number, number]; top: number }

const eyeLumps = (): Lump[] => {
  const { x: bx, v: by } = big, { x: sx, v: sy } = small;
  // La piel termina con su tabla: si pasara a la de abajo, taparía el rótulo.
  const shelf = BOARDS.find((b) => bx > b.x0 && bx < b.x1 && by > b.v0 && by < b.v1)!.v0;
  return [
    {
      flesh: eyeField(EYES[0], (x, y, z) => {
        let d = ellipsoid(x, y, z, bx + 0.02, by + 0.02, 0, 0.6, 0.48, 0.34);
        d = smin(d, ellipsoid(x, y, z, bx - 0.14, by - 0.32, 0, 0.42, 0.22, 0.2), 0.2);
        d = smin(d, ellipsoid(x, y, z, bx + 0.5, by - 0.04, 0, 0.22, 0.22, 0.13), 0.2);
        d = smin(d, ellipsoid(x, y, z, bx + 0.58, by - 0.4, 0, 0.13, 0.12, 0.12), 0.07);
        return smin(d, ellipsoid(x, y, z, bx - 0.52, by - 0.02, 0, 0.2, 0.17, 0.13), 0.16);
      }),
      min: [bx - 0.98, Math.max(by - 0.78, shelf + 0.02)], max: [bx + 0.98, by + 0.8], top: 0.62,
    },
    {
      // El ojo pequeño va justo: a los lados tiene rótulos que no puede tapar.
      flesh: eyeField(EYES[1], (x, y, z) => {
        const d = ellipsoid(x, y, z, sx, sy, 0, 0.36, 0.34, 0.27);
        return smin(d, capsule(x, y, z, sx - 0.16, sy - 0.16, 0.03, sx - 0.28, sy - 0.3, 0.02, 0.13, 0.06), 0.12);
      }),
      min: [sx - 0.46, sy - 0.62], max: [sx + 0.46, sy + 0.62], top: 0.5,
    },
  ];
};

const ringLumps = (): Lump[] => [...PLACEMENTS, EAT_BUTTON].flatMap(({ x: cx, v: cy, fleshy }) => (fleshy ? [{
  flesh: (x: number, y: number, z: number) => {
    const a = Math.atan2(y - cy, x - cx);
    const r = 0.12 * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7));
    return Math.hypot(Math.hypot(x - cx, y - cy) - fleshy, (z - 0.02) * 0.9) - r + (noise3(x * 5, y * 5, z * 5, 2) - 0.5) * 0.025;
  },
  min: [cx - fleshy - 0.3, cy - fleshy - 0.3] as [number, number],
  max: [Math.min(PANEL_SIZE.width / 2 - 0.04, cx + fleshy + 0.3), cy + fleshy + 0.3] as [number, number], top: 0.24,
}] : []));

/** Toda la carne del panel. */
export const panelLumps = () => [...eyeLumps(), ...ringLumps()];

/** La tabla forma parte del bulto: la piel se levanta de ella en vez de estar pegada encima. */
export const rooted = (flesh: SDF): SDF => (x, y, z) => smin(flesh(x, y, z), z - 0.007, 0.11);
