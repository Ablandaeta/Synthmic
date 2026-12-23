import * as THREE from 'three';
import { HALF_WIDTH, KEYS, SIDE } from '../layout';
import { band, block, boxUV, extrudeAcross, merge, mesh, offset, roundedPath, stitches, supple, type P2 } from '../geometry';
import type { Materials } from '../materials';

// Perfil lateral (z, y), en sentido antihorario: atril, pendiente del teclado y panel.
const PROFILE: P2[] = [
  [-3.2, 0], [3.5, 0], [3.5, 1.3], [3.18, 1.92], [0.86, 3.02], [-0.87, 6.24], [-1.3, 6.58], [-3.2, 6.58],
];
// La tapa de cuero que corona el panel.
const LID: P2[] = [[-3.12, 5.6], [-1.08, 5.66], [-1.0, 5.98], [-1.36, 6.42], [-3.12, 6.42]];
const STRAPS = [-2.13, 2.13];

const stud = (r = 0.075) => new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1);

const side = (sign: 1 | -1, m: Materials) => {
  const x = sign * (HALF_WIDTH + SIDE / 2);
  const group = new THREE.Group();

  // Tablas del cofre, con una rendija entre cada una.
  const inner = offset(PROFILE, -0.3);
  const cuts = [0, 1.02, 2.06, 3.02, 4.1, 5.2, 6.5];
  const planks = cuts.slice(1).map((hi, i) => {
    const shape = roundedPath(new THREE.Shape(), band(inner, cuts[i] + 0.025, hi - 0.025), 0.09);
    return boxUV(extrudeAcross(shape, SIDE - 0.14 - (i % 2) * 0.03, x, 0.05), 0.15, sign * 0.3 + i * 0.27, i * 0.19);
  });
  group.add(mesh(supple(merge(planks)), m.plank, 'side-planks'));
  group.add(mesh(extrudeAcross(roundedPath(new THREE.Shape(), offset(PROFILE, -0.2), 0.12), SIDE - 0.3, x, 0), m.pit, 'side-core'));

  const frame = roundedPath(new THREE.Shape(), PROFILE, 0.24);
  frame.holes.push(roundedPath(new THREE.Path(), offset(PROFILE, -0.54).reverse(), 0.16));
  group.add(mesh(supple(boxUV(extrudeAcross(frame, SIDE, x, 0.11), 0.42)), m.leather, 'side-frame'));

  const parts: THREE.BufferGeometry[] = [];
  const face = x + sign * (SIDE / 2 + 0.002);
  const loop = (pts: P2[], at: number) => [...pts, pts[0]].map(([z, y]) => new THREE.Vector3(at, y, z));
  parts.push(...stitches(loop(offset(PROFILE, -0.17), face), 0.19, 0.02), ...stitches(loop(offset(PROFILE, -0.41), face), 0.19, 0.02));
  const edge = offset(PROFILE, 0.002).slice(1);
  for (const dx of [-1, 1]) parts.push(...stitches(edge.map(([z, y]) => new THREE.Vector3(x + dx * (SIDE / 2 - 0.15), y, z)), 0.19, 0.02));
  group.add(mesh(merge(parts), m.thread, 'stitches'));

  // Esquineras de hierro con remaches: esto fue un cofre.
  const iron: THREE.BufferGeometry[] = [];
  const cap = (z: number, y: number, dz: 1 | -1) => {
    const shape = roundedPath(new THREE.Shape(), [[0, 0], [0.92 * dz, 0], [0.92 * dz, 0.2], [0.24 * dz, 0.92], [0, 0.92]].map(([a, b]): P2 => [z + a, y + b]), 0.07);
    iron.push(extrudeAcross(shape, SIDE + 0.09, x, 0.035));
    for (const [a, b] of [[0.17, 0.17], [0.62, 0.13], [0.13, 0.66]]) {
      iron.push(stud(0.06).rotateZ(-sign * Math.PI / 2).translate(x + sign * (SIDE / 2 + 0.045), y + b, z + a * dz));
    }
  };
  cap(-3.23, -0.01, 1);
  cap(3.53, -0.01, -1);
  group.add(mesh(supple(boxUV(merge(iron), 0.8)), m.iron, 'corner'));
  return group;
};

/** Tapa acolchada: tres cojines de cuero que se hinchan entre las correas. */
const cushion = (x0: number, x1: number) => {
  const around = roundedPath(new THREE.Path(), LID, 0.2).getSpacedPoints(72);
  const along = 30;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const center = new THREE.Vector2(-2.2, 5.98);
  for (let i = 0; i <= along; i++) for (let j = 0; j <= 72; j++) {
    const u = i / along, p = around[j];
    const puff = 0.1 * (1 - Math.pow(Math.abs(u * 2 - 1), 5)) - 0.03;
    const out = p.clone().sub(center).normalize();
    const x = x0 + (x1 - x0) * u, z = p.x + out.x * puff, y = p.y + out.y * puff * 1.4;
    pos.push(x, y, z);
    uv.push(x * 0.4, (j / 72) * 2.6);
  }
  const row = 73;
  for (let i = 0; i < along; i++) for (let j = 0; j < 72; j++) {
    const a = i * row + j, b = a + row;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

const strap = (x: number, m: Materials) => {
  const group = new THREE.Group();
  const shape = roundedPath(new THREE.Shape(), offset(LID, 0.07), 0.16);
  group.add(mesh(supple(boxUV(extrudeAcross(shape, 0.66, x, 0.06), 0.42, x)), m.leather, 'strap'));
  const top = offset(LID, 0.075).slice(1);
  const parts = [-0.24, 0.24].flatMap((dx) => stitches(top.map(([z, y]) => new THREE.Vector3(x + dx, y, z)), 0.19, 0.02));
  group.add(mesh(merge(parts), m.thread, 'stitches'));
  const rivets = [-1.62, -2.2].map((z) => stud(0.1).translate(x, 6.485, z));
  // La hebilla cae sobre el frente de la tapa.
  const buckle = new THREE.TorusGeometry(0.2, 0.042, 10, 4, Math.PI * 2).rotateZ(Math.PI / 4).scale(1.35, 0.95, 1);
  group.add(mesh(merge([...rivets, buckle.rotateX(-0.22).translate(x, 5.84, -0.94)]), m.brass, 'rivets'));
  return group;
};

/** Asa de hierro del costado, como en los cofres. */
const handle = (sign: 1 | -1, m: Materials) => {
  const x = sign * (HALF_WIDTH + SIDE);
  const out = (d: number) => x + sign * d;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(out(0.12), 2.62, -0.1), new THREE.Vector3(out(0.2), 2.1, -0.16), new THREE.Vector3(out(0.24), 1.72, -0.55),
    new THREE.Vector3(out(0.24), 1.66, -1.05), new THREE.Vector3(out(0.24), 1.72, -1.55), new THREE.Vector3(out(0.2), 2.1, -1.94),
    new THREE.Vector3(out(0.12), 2.62, -2.0),
  ]);
  const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(curve, 48, 0.1, 12)];
  for (const z of [-0.1, -2.0]) {
    const plate = new THREE.CylinderGeometry(0.26, 0.3, 0.09, 24).rotateZ(Math.PI / 2);
    const ring = new THREE.TorusGeometry(0.14, 0.06, 12, 24);
    parts.push(plate.translate(out(-0.04), 2.66, z), ring.translate(out(0.09), 2.66, z));
  }
  return mesh(merge(parts), m.iron, 'handle');
};

/** Cuero a los lados del teclado, ribeteado y con tachuelas. */
const cheeks = (m: Materials) => {
  const group = new THREE.Group();
  const shape = roundedPath(new THREE.Shape(), [[0.4, 0.62], [3.26, 0.62], [3.26, 1.5], [2.98, 1.78], [0.4, 1.94]], 0.26);
  const pads = ([[-HALF_WIDTH, KEYS.left], [KEYS.right, HALF_WIDTH]] as const).map(([x0, x1]) =>
    boxUV(extrudeAcross(shape, x1 - x0 - 0.02, (x0 + x1) / 2, 0.09), 0.4, x0));
  group.add(mesh(supple(merge(pads)), m.leather, 'cheeks'));

  // Un ribete marca el borde junto a las teclas y remata el frente.
  const rim = (x: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    [0.72, 2.0], [1.8, 1.94], [2.7, 1.875], [3.12, 1.72], [3.33, 1.42], [3.35, 0.8],
  ].map(([z, y]) => new THREE.Vector3(x, y, z))), 60, 0.055, 10);
  group.add(mesh(merge([rim(KEYS.left - 0.05), rim(KEYS.right + 0.05)]), m.piping, 'piping'));

  const nails: THREE.BufferGeometry[] = [];
  const row = (x0: number, x1: number, n: number) => {
    for (let i = 0; i < n; i++) nails.push(stud(0.065).rotateX(Math.PI / 2).translate(x0 + ((x1 - x0) * i) / (n - 1), 0.94, 3.35));
  };
  row(-6.18, -5.22, 4);
  row(5.6, 6.18, 3);
  group.add(mesh(merge(nails), m.brass, 'studs'));

  // La cerradura del cofre. Nadie ha encontrado la llave.
  const plate = roundedPath(new THREE.Shape(), [[-0.24, -0.42], [0.24, -0.42], [0.32, 0.1], [0.2, 0.42], [-0.2, 0.42], [-0.32, 0.1]], 0.12);
  const lock = new THREE.ExtrudeGeometry(plate, { depth: 0.05, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 4 });
  const hole = merge([new THREE.CircleGeometry(0.085, 24).translate(0, 0.08, 0), new THREE.PlaneGeometry(0.075, 0.26).translate(0, -0.07, 0)]);
  const pins = [[0, 0.32], [0, -0.32]].map(([x, y]) => stud(0.05).rotateX(Math.PI / 2).translate(x, y, 0.085));
  const seat = new THREE.Group();
  seat.add(mesh(supple(boxUV(merge([lock, ...pins]), 0.8)), m.brass, 'lock'), mesh(hole.translate(0, 0, 0.092), m.slot, 'keyhole'));
  seat.position.set((KEYS.right + HALF_WIDTH) / 2 + 0.04, 1.965, 1.6);
  seat.rotation.x = -Math.PI / 2 + 0.062;
  group.add(seat);
  return group;
};

export const createChassis = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'chassis';
  const width = HALF_WIDTH * 2;

  group.add(side(-1, m), side(1, m), handle(1, m), handle(-1, m), cheeks(m));

  const edges = [-HALF_WIDTH - 0.02, ...STRAPS, HALF_WIDTH + 0.02];
  for (let i = 0; i < edges.length - 1; i++) group.add(mesh(cushion(edges[i], edges[i + 1]), m.leather, 'lid'));
  for (const x of STRAPS) group.add(strap(x, m));

  // Trasera y fondo. Las tablas delanteras son los labios: viven en mouth.ts.
  const planks = [0, 1, 2, 3, 4].map((i) =>
    boxUV(block(width, 1.06, 0.2, 0.05).translate(0, 0.58 + i * 1.14, -3.05), 0.12, 0.5 + i * 0.3, i * 0.21));
  planks.push(boxUV(block(width, 0.12, 6.2, 0.03).translate(0, 0.1, 0), 0.12));
  group.add(mesh(supple(merge(planks), 0.8), m.plank, 'planks'));

  // Interior negro de la boca: nada de luz colándose entre las teclas.
  const throat = [new THREE.BoxGeometry(width, 1.02, 2.2).translate(0, 0.62, 1.35), new THREE.BoxGeometry(width, 0.42, 0.8, 40).translate(0, 0.26, 2.7)];
  group.add(mesh(merge(throat), m.pit, 'throat'));
  return group;
};
