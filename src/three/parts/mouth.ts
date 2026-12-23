import * as THREE from 'three';
import { LOWER_TEETH, TOOTH_SCALE, UPPER_TEETH } from '@/data/teeth';
import { HALF_WIDTH, KEYS, LIP, lowerX, upperX } from '../layout';
import { mesh } from '../geometry';
import { clamp, makeRng, noise3, smoothstep } from '../noise';
import { capsule, ellipsoid, meshSDF, smax, smin, type SDF } from '../sdf';
import type { Materials } from '../materials';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fang, graft, rooted, skin } from './flesh';

// Los labios del mimic son dos tablas del cofre: la que hay bajo el panel y la del frente.
// Tabla y encía se modelan juntas, en un solo SDF, para que la carne nazca de la madera.

interface Tooth { x: number; length: number; width: number; lean: number; root: THREE.Vector3; dir: THREE.Vector3 }

/** Tabla con los cantos gastados, infinita a lo ancho. */
const plankField = ({ y: cy, z: cz, half, depth, tilt }: (typeof LIP)['upper' | 'lower']): SDF => {
  const c = Math.cos(tilt), s = Math.sin(tilt), r = 0.055;
  return (x, y, z) => {
    const py = y - cy, pz = z - cz;
    const wear = (noise3(x * 1.7, 5, y, 21) - 0.5) * 0.03;
    const qy = Math.abs(py * c - pz * s) - half + r + wear, qz = Math.abs(py * s + pz * c) - depth + r;
    return Math.hypot(Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qy, qz), 0) - r;
  };
};

/** Tiras de carne que unen las dos encías por las comisuras y se estiran cuando abre la boca. */
export const createWebs = (m: Materials) => {
  // z, y, grosor: gruesas donde se agarran, finas en el medio.
  const path: [number, number, number][] = [
    [0.86, 2.4, 0.21], [1.2, 2.14, 0.13], [1.75, 2.05, 0.098], [2.3, 1.99, 0.09], [2.8, 1.885, 0.1], [3.18, 1.62, 0.125], [3.36, 1.22, 0.15], [3.34, 0.86, 0.2],
  ];
  const webs = [KEYS.left - 0.045, KEYS.right + 0.045].map((cx, s) => {
    const strand: SDF = (x, y, z) => {
      let d = 9;
      for (let i = 1; i < path.length; i++) {
        const [az, ay, ar] = path[i - 1], [bz, by, br] = path[i];
        d = smin(d, capsule(x, y, z, cx, ay, az, cx, by, bz, ar, br), 0.05);
      }
      return d + (noise3(x * 6, y * 6, z * 3 + s * 7, 12) - 0.5) * 0.035;
    };
    const geo = meshSDF(strand, { min: [cx - 0.3, 0.6, 0.6], max: [cx + 0.3, 2.68, 3.62], cell: 0.036, uvScale: 0.5, color: skin });
    return graft(geo, { flesh: () => 0, grain: (x, y) => [x, y], flat: (x, y, z) => [x, y - 0.6, z - 0.4] });
  });
  // El material del panel: al dormirse no deja rastro de madera sobre el cuero.
  return mesh(mergeGeometries(webs), m.patch, 'web');
};

export const createMouth = (m: Materials, upper: boolean) => {
  const lip = upper ? LIP.upper : LIP.lower;
  const board = plankField(lip);
  const front = (y: number) => lip.z + (lip.depth - (y - lip.y) * Math.sin(lip.tilt)) / Math.cos(lip.tilt);
  const mid = (KEYS.left + KEYS.right) / 2, half = (KEYS.right - KEYS.left) / 2;

  // La encía engorda en el centro de la boca, donde están los colmillos grandes.
  const swell = upper
    ? (x: number) => Math.exp(-(((x - 0.25) / 3.1) ** 2))
    : (x: number) => smoothstep(-3.0, -2.1, x) * (1 - smoothstep(2.5, 3.25, x));
  const gumAt = (x: number) => {
    const b = swell(x);
    if (upper) return { y: 2.37 + 0.03 * b, z: front(2.36) + 0.05, ry: 0.16 + 0.07 * b, rz: 0.16 + 0.06 * b };
    // Se hunde en el centro: por ahí asoma la lengua.
    const dip = Math.exp(-(((x + 0.03) / 0.5) ** 4));
    return { y: 0.88 - 0.12 * b - 0.24 * dip, z: 3.25 + 0.1 * b, ry: 0.15 + 0.12 * b, rz: 0.17 + 0.05 * b };
  };
  const rng = makeRng(upper ? 5 : 9);
  const teeth = (upper ? UPPER_TEETH : LOWER_TEETH).map(([px, len]): Tooth => {
    const x = (upper ? upperX : lowerX)(px), length = len * TOOTH_SCALE * 1.04;
    const width = 0.075 + len * 0.0033 + rng() * 0.02, lean = (rng() - 0.5) * 0.24;
    const g = gumAt(x);
    const root = upper ? new THREE.Vector3(x, g.y - 0.03, g.z + g.rz * 0.75 + length * 0.05) : new THREE.Vector3(x, g.y + 0.05, g.z + 0.06);
    // Arriba: salen hacia afuera y se curvan hacia abajo, justo por encima de las teclas negras.
    const drop = upper ? clamp((root.y - 1.96) / length - 0.2, 0.02, 0.62) : 0;
    const dir = upper ? new THREE.Vector3(lean * 0.5, -drop, 0.9) : new THREE.Vector3(lean * 0.6, 1, 0.2);
    return { x, length, width, lean, root, dir: dir.normalize() };
  });
  /** Reborde de encía que abraza el diente a la salida, como un cuello subido. */
  const cuff = (x: number, y: number, z: number, { root, dir, width }: Tooth) => {
    const qx = x - root.x, qy = y - root.y, qz = z - root.z;
    const along = qx * dir.x + qy * dir.y + qz * dir.z;
    const rx = (qx - along * dir.x) / (width * 0.5);
    const ry = Math.hypot(qy - along * dir.y, qz - along * dir.z) / (width * 0.36);
    const out = (Math.hypot(rx, ry) - 1) * width * 0.4;
    return Math.hypot(out, along - 0.08) - (0.05 + width * 0.17);
  };

  // El filtrado por cercanía se guarda por columna de x: la malla recorre x muchas veces.
  const cache = new Map<number, Tooth[]>();
  const close = (x: number) => {
    const key = Math.round(x * 10);
    let list = cache.get(key);
    if (!list) { list = teeth.filter((t) => Math.abs(t.x - key / 10) < 0.8); cache.set(key, list); }
    return list;
  };

  const flesh: SDF = (x, y, z) => {
    const g = gumAt(x);
    const dy = (y - g.y) / g.ry, dz = (z - g.z) / g.rz;
    let d = (Math.sqrt(dy * dy + dz * dz) - 1) * Math.min(g.ry, g.rz);
    d = smax(d, Math.abs(x - mid) - half + 0.03, 0.18);
    if (d > 0.75) return d;
    const list = close(x), way = upper ? 1 : -1;
    for (let i = 0; i < list.length; i++) {
      const t = list[i], r = t.root;
      // Cada diente empuja su propio lóbulo, que se afila hacia la tabla: los festones del dibujo.
      const lobe = capsule(x, y, z, t.x, g.y, r.z - 0.12, t.x - t.lean * 0.5, g.y + way * (0.1 + t.length * 0.24), r.z - 0.18, t.width * 0.45 + 0.09, 0.1);
      const collar = ellipsoid(x, y, z, t.x, r.y + way * 0.05, r.z - 0.045, t.width * 0.6 + 0.07, 0.13 + t.length * 0.07, 0.14 + t.length * 0.04);
      d = smin(d, smin(lobe, smin(collar, cuff(x, y, z, t), 0.06), 0.07), 0.07);
      // Entre diente y diente la encía baja en pico.
      const next = list[i + 1];
      if (next) {
        const mx = (t.x + next.x) / 2, rn = next.root, my = (r.y + rn.y) / 2, mz = (r.z + rn.z) / 2;
        d = smin(d, capsule(x, y, z, mx, my + way * 0.04, mz - 0.1, mx, my - way * 0.09, mz - 0.02, 0.085, 0.035), 0.09);
      }
    }
    if (Math.abs(d) < 0.15) d += (noise3(x * 3.4, y * 3.4, z * 3.4, 2) - 0.5) * 0.035 + (noise3(x * 8, y * 8, z * 8, 6) - 0.5) * 0.014;
    return d;
  };

  const gum = meshSDF((x, y, z) => smin(board(x, y, z), flesh(x, y, z), 0.13), {
    min: [-HALF_WIDTH - 0.04, upper ? 1.95 : -0.02, upper ? 0.3 : 2.95],
    max: [HALF_WIDTH + 0.04, upper ? 3.05 : 1.35, upper ? 1.3 : 3.85],
    cell: 0.044,
    uvScale: 0.5,
    color: (c, x, y, z, ao) => {
      skin(c, x, y, z, ao);
      for (const t of close(x)) {
        // Aguada oscura alrededor de cada raíz.
        const { root: r, dir } = t, at = 0.2;
        const d = Math.hypot((x - r.x - dir.x * at) / (t.width * 0.5 + 0.02), (y - r.y - dir.y * at) / (t.width * 0.36 + 0.03), (z - r.z - dir.z * at) / (t.width * 0.36 + 0.06));
        const k = smoothstep(0.75, 1.45, d);
        c.r *= 0.62 + 0.38 * k; c.g *= 0.45 + 0.55 * k; c.b *= 0.48 + 0.52 * k;
      }
    },
  });
  graft(gum, {
    flesh,
    grain: (x, y) => (upper ? [x * 0.13 + 0.33, y * 0.26 + 0.61] : [x * 0.12 + 0.1, y * 0.24 + 0.2]),
    flat: (x, y, z) => {
      if (upper) return [x, y, Math.min(z, front(y))];
      const top = lip.y + lip.half;
      return z > front(y) - 0.03 ? [x, Math.min(y, top - 0.02), front(y)] : [x, Math.min(y, top), z];
    },
  });

  const up = new THREE.Vector3(0, 1, 0);
  const fangs = teeth.map((t, i) => {
    const { root: r, dir } = t, sink = 0.09;
    const base = r.clone().addScaledVector(dir, -sink);
    const geo = fang(t.length + sink, t.width, t.lean * 0.4, upper ? 0.2 : -0.16, i + (upper ? 1 : 40));
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(base.x, base.y, base.z);
    return rooted(geo, new THREE.Vector3(t.x, upper ? r.y : lip.y + 0.2, lip.z));
  });

  const group = new THREE.Group();
  group.name = upper ? 'upper-jaw' : 'lower-jaw';
  group.add(mesh(gum, m.flesh, 'gum'), mesh(mergeGeometries(fangs), m.fang, 'fangs'));
  return group;
};
