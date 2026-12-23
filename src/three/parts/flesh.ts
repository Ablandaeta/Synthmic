import * as THREE from 'three';
import { KEYS, onPanel, PANEL, lowerX, upperX } from '../layout';
import { merge, mesh } from '../geometry';
import { clamp, lerp, makeRng, noise3, smoothstep } from '../noise';
import { capsule, ellipsoid, meshSDF, smax, smin, type SDF } from '../sdf';
import type { Materials } from '../materials';

const skin = (warm = 0) => (out: THREE.Color, x: number, y: number, z: number, ao: number) => {
  const mottle = noise3(x * 3.1 + 9, y * 3.1, z * 3.1, 4) * 0.65 + noise3(x * 9, y * 9, z * 9, 8) * 0.35;
  const k = smoothstep(0.18, 0.95, ao);
  const r = lerp(0.24, lerp(0.56, 0.75, mottle), k);
  const g = lerp(0.07, lerp(0.31, 0.49, mottle) + warm * 0.08, k);
  const b = lerp(0.08, lerp(0.31, 0.46, mottle) + warm * 0.05, k);
  out.setRGB(r, g, b, THREE.SRGBColorSpace);
};

// ── Colmillos ────────────────────────────────────────────────────────────────

interface Tooth { x: number; length: number; width: number; lean: number }

const fang = (length: number, width: number, bend: number, seed: number) => {
  const rings = 16, sides = 18;
  const pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = Math.pow(1 - Math.pow(t, 1.75), 0.92) * (0.84 + 0.16 * Math.sin(clamp(t / 0.3) * Math.PI / 2));
    const root = smoothstep(0, 0.42, t);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const facet = 1 + 0.035 * Math.sin(a * 5 + seed) * (1 - t);
      pos.push(Math.cos(a) * width * 0.5 * r * facet + bend * t * t * length, t * length, Math.sin(a) * width * 0.4 * r * facet);
      uv.push(j / sides / 2 + seed * 0.31, t * length * 0.7 + seed * 0.17);
      const dirt = 0.85 + 0.15 * Math.sin(a * 3 + seed * 4);
      color.push(lerp(0.3, 1, root) * dirt, lerp(0.17, 0.98, root) * dirt, lerp(0.08, 0.92, root) * dirt);
    }
  }
  const row = sides + 1;
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * row + j, b = a + row;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

// Posición (px) y largo (px) de cada diente, medidos sobre synthmicfrontal.png.
const UPPER: [number, number][] = [
  [598, 34], [643, 44], [690, 52], [745, 56], [815, 92], [872, 74], [927, 78], [982, 92], [1045, 128], [1133, 126], [1197, 98],
  [1282, 138], [1362, 82], [1420, 76], [1492, 130], [1570, 118], [1645, 122], [1723, 88], [1795, 88], [1866, 82], [1932, 52], [1980, 44], [2028, 42], [2080, 40], [2127, 36],
];
const LOWER: [number, number][] = [
  [530, 92], [587, 62], [647, 44], [703, 80], [765, 62], [833, 56], [895, 74], [977, 142], [1065, 130], [1152, 132], [1216, 92],
  [1420, 86], [1463, 84], [1545, 152], [1637, 154], [1718, 52], [1785, 68], [1857, 52], [1928, 64], [2002, 48], [2085, 78], [2170, 88],
];
const PX = 0.0066;

const toTeeth = (list: [number, number][], toX: (px: number) => number, seed: number): Tooth[] => {
  const rng = makeRng(seed);
  return list.map(([px, len]) => ({
    x: toX(px), length: len * PX, width: 0.13 + len * 0.0019 + rng() * 0.03, lean: (rng() - 0.5) * 0.26,
  }));
};

const nearTeeth = (teeth: Tooth[], x: number) => teeth.filter((t) => Math.abs(t.x - x) < 0.75);

/** z de la cara de la tabla que hay detrás de la encía superior. */
const woodAt = (y: number) => 0.58 - (y - 2.55) * 0.2;

/** Encía + dientes. El SDF abulta la carne en cada raíz para que el diente nazca de ella. */
const createJaw = (upper: boolean, m: Materials) => {
  const teeth = toTeeth(upper ? UPPER : LOWER, upper ? upperX : lowerX, upper ? 5 : 9);
  const mid = (KEYS.left + KEYS.right) / 2, half = (KEYS.right - KEYS.left) / 2;
  const swell = upper
    ? (x: number) => Math.exp(-(((x - 0.25) / 3.1) ** 2))
    : (x: number) => smoothstep(-2.95, -2.1, x) * (1 - smoothstep(2.5, 3.15, x));

  const gumAt = (x: number) => {
    const b = swell(x);
    // La encía inferior se hunde en el centro: por ahí asoma la lengua.
    const dip = Math.exp(-(((x + 0.03) / 0.52) ** 4));
    return upper
      ? { y: 2.06 + 0.05 * b, z: 0.64 + 0.03 * b, ry: 0.36 + 0.06 * b, rz: 0.27 + 0.08 * b }
      : { y: 0.92 - 0.12 * b - 0.27 * dip, z: 3.27 + 0.08 * b, ry: (0.16 + 0.2 * b) * (1 - 0.45 * dip), rz: 0.17 + 0.1 * b };
  };
  const rootOf = (t: Tooth) => {
    const g = gumAt(t.x);
    return upper ? { y: g.y + 0.03, z: g.z + g.rz * 0.72 } : { y: g.y + g.ry * 0.45, z: g.z + 0.05 };
  };

  // El filtrado por cercanía se guarda por columna de x: la malla recorre x muchas veces.
  const cache = new Map<number, Tooth[]>();
  const close = (x: number) => {
    const key = Math.round(x * 10);
    let list = cache.get(key);
    if (!list) { list = nearTeeth(teeth, key / 10); cache.set(key, list); }
    return list;
  };

  const field: SDF = (x, y, z) => {
    const g = gumAt(x);
    const dy = (y - g.y) / g.ry, dz = (z - g.z) / g.rz;
    let d = (Math.sqrt(dy * dy + dz * dz) - 1) * Math.min(g.ry, g.rz);
    if (upper) {
      // Faldón: una lámina de carne que sube por la tabla y se afina hasta fundirse con ella.
      const top = 2.56 + 0.12 * swell(x) + (noise3(x * 1.6, 3, 0, 12) - 0.5) * 0.24 + (noise3(x * 4.6, 7, 0, 13) - 0.5) * 0.12;
      const s = Math.max(0, (y - 1.95) / (top - 1.95));
      const fold = Math.sin(x * 17 + noise3(x * 2, y * 3, 0, 14) * 7) * 0.02 * smoothstep(0.1, 0.5, s) * smoothstep(1.02, 0.7, s);
      const sheet = smax((z - woodAt(y) - 0.3 * (1 - s * s)) * 0.72 + fold, 1.95 - y, 0.1);
      d = smin(d, sheet, 0.14);
    }
    d = smax(d, Math.abs(x - mid) - half + 0.03, 0.18);
    if (d > 0.7) return d;
    for (const t of close(x)) {
      const r = rootOf(t);
      const rx = t.width * 0.66 + 0.035;
      const tall = 0.1 + t.length * 0.2;
      const lobe = ellipsoid(x, y, z, t.x, r.y + (upper ? 0.03 : -0.02), r.z - 0.01, rx, tall, upper ? 0.16 : 0.13 + t.length * 0.05);
      // Cresta de la raíz: sube (o baja) por la encía desde cada diente.
      const crest = upper
        ? capsule(x, y, z, t.x, r.y, r.z, t.x - t.lean * 0.4, g.y + g.ry * 0.75, g.z + 0.05, rx * 0.8, rx * 0.5)
        : capsule(x, y, z, t.x, r.y, r.z, t.x + t.lean * 0.4, g.y - g.ry * 0.75, g.z + g.rz * 0.5, rx * 0.8, rx * 0.45);
      d = smin(d, smin(lobe, crest, 0.05), 0.065);
    }
    if (Math.abs(d) < 0.12) d += (noise3(x * 5.5, y * 5.5, z * 5.5, 2) - 0.5) * 0.055 + (noise3(x * 15, y * 15, z * 15, 6) - 0.5) * 0.016;
    return d;
  };

  const paint = skin();
  const gum = meshSDF(field, {
    min: [KEYS.left - 0.15, upper ? 1.7 : 0.2, upper ? 0.3 : 2.85],
    max: [KEYS.right + 0.15, upper ? 2.98 : 1.35, upper ? 1.25 : 3.8],
    cell: 0.042,
    uvScale: 0.55,
    color: (c, x, y, z, ao) => {
      paint(c, x, y, z, ao);
      // Raíz amoratada alrededor de cada diente.
      for (const t of close(x)) {
        const r = rootOf(t);
        const d = Math.hypot((x - t.x) / (t.width * 0.75), (y - r.y - (upper ? -0.06 : 0.1)) / 0.17, (z - r.z - 0.06) / 0.2);
        c.multiplyScalar(lerp(0.42, 1, smoothstep(0.65, 1.35, d)));
      }
    },
  });

  const up = new THREE.Vector3(0, 1, 0);
  const fangs = teeth.map((t, i) => {
    const r = rootOf(t);
    // Los largos salen casi horizontales para pasar por encima de las teclas negras.
    const dir = upper ? new THREE.Vector3(t.lean * 0.5, -clamp((r.y - 1.94) / t.length, 0.14, 0.5), 0.95) : new THREE.Vector3(t.lean * 0.55, 1, 0.16);
    const sink = 0.1;
    const geo = fang(t.length + sink, t.width, t.lean * 0.35, i + (upper ? 1 : 40));
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()));
    const n = dir.normalize().multiplyScalar(-sink);
    return geo.translate(t.x + n.x, r.y + n.y, r.z + n.z);
  });

  const group = new THREE.Group();
  group.name = upper ? 'upper-jaw' : 'lower-jaw';
  group.add(mesh(gum, m.flesh, 'gum'), mesh(merge(fangs), m.fang, 'fangs'));
  if (upper) group.add(rootShadow());
  return group;
};

/** Sombra de contacto y piel irritada sobre la tabla, justo por encima de la encía. */
const rootShadow = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(1024, 128);
  for (let py = 0; py < 128; py++) for (let px = 0; px < 1024; px++) {
    const u = px / 1024, up = 1 - py / 128;
    const edge = 0.8 + 0.16 * Math.exp(-(((u - 0.5) / 0.3) ** 2)) + (noise3(u * 26, up * 2, 0, 3) - 0.5) * 0.3;
    const a = (1 - smoothstep(edge - 0.42, edge, up)) * smoothstep(0, 0.03, u) * smoothstep(1, 0.97, u);
    const k = (py * 1024 + px) * 4;
    img.data.set([58, 16, 14, a * 205], k);
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const height = 0.92, center = 2.52;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(KEYS.right - KEYS.left + 0.5, height).rotateX(-0.2),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  plane.position.set((KEYS.left + KEYS.right) / 2, center, woodAt(center) + 0.012);
  plane.name = 'gum-shadow';
  return plane;
};

export const createMouth = (m: Materials, upper: boolean) => createJaw(upper, m);

// ── Piel sobre el panel ──────────────────────────────────────────────────────

export interface EyeSpec { x: number; y: number; z: number; radius: number; width: number; height: number }

const at = (px: number, py: number) => onPanel(px, py);
const [e1x, e1y] = at(1400, 362);
const [e2x, e2y] = at(1948, 528);
export const EYES: [EyeSpec, EyeSpec] = [
  { x: e1x, y: e1y, z: 0.05, radius: 0.38, width: 0.36, height: 0.235 },
  { x: e2x, y: e2y, z: 0.02, radius: 0.27, width: 0.265, height: 0.165 },
];

/** Almendra 2D (vesica): el contorno del ojo abierto. */
const almond = (x: number, y: number, a: number, b: number) => {
  const r = (a * a + b * b) / (2 * b), o = r - b;
  return Math.max(Math.hypot(x, y + o) - r, Math.hypot(x, y - o) - r);
};

const eyeField = (e: EyeSpec, body: SDF): SDF => (x, y, z) => {
  const lx = x - e.x, ly = y - e.y;
  const open = almond(lx, ly, e.width, e.height);
  let d = body(x, y, z);
  // Arrugas concéntricas que se apagan al alejarse del ojo.
  if (d < 0.2 && open > 0) {
    const fade = smoothstep(0.03, 0.1, open) * (1 - smoothstep(0.26, 0.5, open));
    d += Math.sin(open * 62 + noise3(x * 4, y * 4, 0, 3) * 5) * 0.015 * fade;
  }
  // Borde grueso del párpado, pegado a la esfera del ojo.
  const s = e.radius + 0.012;
  const surf = e.z + Math.sqrt(Math.max(0.0004, s * s - lx * lx - ly * ly));
  const rim = Math.hypot(open - 0.035, z - surf) - 0.05;
  d = smin(d, rim, 0.07);
  d = smax(d, -Math.max(open, -(z - e.z)), 0.03);
  if (Math.abs(d) < 0.08) d += (noise3(x * 8, y * 8, z * 8, 5) - 0.5) * 0.022;
  return d;
};

const ring = (cx: number, cy: number, R: number, r: number): SDF => (x, y, z) => {
  const a = Math.atan2(y - cy, x - cx);
  const rr = r * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7));
  return Math.hypot(Math.hypot(x - cx, y - cy) - R, (z - 0.02) * 0.9) - rr + (noise3(x * 9, y * 9, z * 9, 2) - 0.5) * 0.03;
};

export const createPanelFlesh = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'panel-flesh';
  const add = (f: SDF, min: [number, number, number], max: [number, number, number], cell = 0.026) =>
    group.add(mesh(meshSDF(f, { min, max, cell, uvScale: 0.9, color: skin() }), m.flesh, 'skin'));

  // Ojo grande con su papada y la verruga enroscada.
  const [bx, by] = at(1470, 478);
  const big = eyeField(EYES[0], (x, y, z) => {
    let d = ellipsoid(x, y, z, e1x + 0.02, e1y + 0.02, 0, 0.66, 0.55, 0.36);
    d = smin(d, ellipsoid(x, y, z, e1x - 0.12, e1y - 0.38, 0, 0.5, 0.27, 0.22), 0.2);
    d = smin(d, ellipsoid(x, y, z, e1x + 0.52, e1y - 0.1, 0, 0.26, 0.36, 0.16), 0.2);
    return smin(d, ellipsoid(x, y, z, e1x - 0.56, e1y - 0.02, 0, 0.22, 0.2, 0.14), 0.16);
  });
  const wart: SDF = (x, y, z) => {
    const dx = x - bx, dy = y - by;
    const swirl = Math.sin(Math.atan2(dy, dx) + Math.hypot(dx, dy) * 34) * 0.014;
    return ellipsoid(x, y, z, bx, by, 0.02, 0.2, 0.21, 0.17) + swirl;
  };
  add((x, y, z) => smin(big(x, y, z), wart(x, y, z), 0.05), [e1x - 0.92, by - 0.3, -0.06], [e1x + 0.92, PANEL.length + 0.05, 0.62]);

  // Ojo pequeño con cola de renacuajo y dos quistes.
  const [tx, ty] = at(1812, 604), [kx, ky] = at(1885, 572);
  const [c1x, c1y] = at(1712, 494), [c2x, c2y] = at(1712, 586);
  const small = eyeField(EYES[1], (x, y, z) => {
    let d = ellipsoid(x, y, z, e2x, e2y, 0, 0.47, 0.37, 0.27);
    d = smin(d, capsule(x, y, z, e2x - 0.15, e2y - 0.12, 0.04, kx, ky, 0.05, 0.22, 0.16), 0.14);
    return smin(d, capsule(x, y, z, kx, ky, 0.05, tx, ty, 0.04, 0.15, 0.115), 0.08);
  });
  add(small, [tx - 0.25, Math.max(0.01, ty - 0.2), -0.06], [e2x + 0.62, e2y + 0.5, 0.5]);
  add((x, y, z) => smin(
    ellipsoid(x, y, z, c1x, c1y, 0, 0.13, 0.125, 0.12),
    capsule(x, y, z, c2x - 0.08, c2y + 0.05, 0.01, c2x + 0.09, c2y - 0.05, 0.01, 0.095, 0.1), 0.03,
  ) + (noise3(x * 10, y * 10, z * 10, 7) - 0.5) * 0.02, [c1x - 0.28, c2y - 0.2, -0.06], [c1x + 0.3, c1y + 0.2, 0.25]);

  // Anillos de carne que abrazan dos perillas.
  const [r1x, r1y] = at(970, 352), [r2x, r2y] = at(2150, 536);
  add(ring(r1x, r1y, 0.255, 0.1), [r1x - 0.45, r1y - 0.45, -0.06], [r1x + 0.45, r1y + 0.45, 0.2]);
  add(ring(r2x, r2y, 0.31, 0.125), [r2x - 0.55, r2y - 0.52, -0.06], [r2x + 0.55, r2y + 0.55, 0.24]);
  return group;
};

// ── Pústulas de la mejilla derecha ───────────────────────────────────────────

export interface Pustule { index: number; object: THREE.Group; dome: THREE.Mesh; rest: number; press: number }

export const createPustules = (m: Materials, top: (z: number) => number) => {
  const group = new THREE.Group();
  group.name = 'pustules';
  const domeSkin = m.flesh.clone();
  domeSkin.vertexColors = false;
  domeSkin.color.set('#e59a92');
  const list: Pustule[] = [[5.9, 1.08, 0.31], [5.86, 1.83, 0.235], [5.88, 2.5, 0.25]].map(([x, z, r], index) => {
    const object = new THREE.Group();
    object.position.set(x, top(z), z);
    const mound = meshSDF((px, py, pz) => {
      const a = Math.atan2(pz, px);
      const lump = 1 + 0.1 * Math.sin(a * 3 + index * 2) + 0.06 * Math.sin(a * 5);
      let d = ellipsoid(px, py, pz, 0, 0, 0, r * 1.38 * lump, r * 0.66, r * 1.3 * lump);
      d = smin(d, Math.hypot(Math.hypot(px, pz) - r * 0.95, py - r * 0.42) - r * 0.24, r * 0.25);
      d = smax(d, -(Math.hypot(px, py - r * 0.55, pz) - r * 0.72), r * 0.16);
      return d + (noise3(px * 9 + index * 5, py * 9, pz * 9, 3) - 0.5) * 0.03;
    }, { min: [-r * 1.8, -0.06, -r * 1.8], max: [r * 1.8, r * 1.1, r * 1.8], cell: 0.026, uvScale: 0.9, color: skin() });
    const dome = mesh(new THREE.SphereGeometry(r * 0.76, 36, 24).scale(1, 0.78, 1), domeSkin, 'dome');
    const rest = r * 0.52;
    dome.position.y = rest;
    object.add(mesh(mound, m.flesh, 'mound'), dome);
    group.add(object);
    const rig: Pustule = { index, object, dome, rest, press: 0 };
    object.traverse((o) => { o.userData.pustule = rig; });
    return rig;
  });
  return { group, list };
};
