import * as THREE from 'three';
import { HALF_WIDTH, KEYS, SIDE } from '../layout';
import { block, boxUV, extrudeAcross, merge, mesh, offset, roundedPath, stitches, type P2 } from '../geometry';
import type { Materials } from '../materials';

// Perfil lateral (z, y), en sentido antihorario: atril, pendiente del teclado y panel.
const PROFILE: P2[] = [
  [-3.2, 0], [3.5, 0], [3.5, 1.3], [3.18, 1.92], [0.86, 3.02], [-0.5, 5.52], [-0.92, 5.86], [-3.2, 5.86],
];
// La tapa de cuero que corona el panel.
const LID: P2[] = [[-3.12, 4.9], [-0.7, 4.98], [-0.62, 5.28], [-0.98, 5.7], [-3.12, 5.7]];

const side = (sign: 1 | -1, m: Materials) => {
  const x = sign * (HALF_WIDTH + SIDE / 2);
  const group = new THREE.Group();

  const core = extrudeAcross(roundedPath(new THREE.Shape(), offset(PROFILE, -0.08), 0.12), SIDE - 0.2, x, 0);
  group.add(mesh(boxUV(core, 0.16, sign * 0.3, 0.1), m.plank));

  const band = roundedPath(new THREE.Shape(), PROFILE, 0.2);
  band.holes.push(roundedPath(new THREE.Path(), offset(PROFILE, -0.52).reverse(), 0.12));
  group.add(mesh(boxUV(extrudeAcross(band, SIDE, x, 0.055), 0.55), m.leather));

  const parts: THREE.BufferGeometry[] = [];
  const face = x + sign * (SIDE / 2 + 0.004);
  const inner = x - sign * (SIDE / 2 + 0.004);
  const loop = (pts: P2[], at: number) => [...pts, pts[0]].map(([z, y]) => new THREE.Vector3(at, y, z));
  parts.push(...stitches(loop(offset(PROFILE, -0.13), face)), ...stitches(loop(offset(PROFILE, -0.42), face)));
  parts.push(...stitches(loop(offset(PROFILE, -0.13), inner).slice(2, 7)));
  const edge = offset(PROFILE, 0.004).slice(1);
  for (const dx of [-1, 1]) parts.push(...stitches(edge.map(([z, y]) => new THREE.Vector3(x + dx * (SIDE / 2 - 0.11), y, z))));
  group.add(mesh(merge(parts), m.thread));
  return group;
};

const strap = (x: number, m: Materials) => {
  const group = new THREE.Group();
  const shape = roundedPath(new THREE.Shape(), offset(LID, 0.075), 0.1);
  group.add(mesh(boxUV(extrudeAcross(shape, 0.62, x, 0.03), 0.55, x), m.leather));
  const top = offset(LID, 0.082).slice(1);
  const parts = [-0.24, 0.24].flatMap((dx) => stitches(top.map(([z, y]) => new THREE.Vector3(x + dx, y, z)), 0.13));
  group.add(mesh(merge(parts), m.thread));
  const rivet = new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  rivet.scale(1, 0.55, 1).translate(x, 5.78, -1.35);
  group.add(mesh(rivet, m.brass));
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
  const parts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(curve, 48, 0.085, 12)];
  for (const z of [-0.1, -2.0]) {
    const plate = new THREE.CylinderGeometry(0.24, 0.27, 0.07, 20).rotateZ(Math.PI / 2);
    const ring = new THREE.TorusGeometry(0.13, 0.05, 10, 20);
    parts.push(plate.translate(out(-0.06), 2.66, z), ring.translate(out(0.08), 2.66, z));
  }
  return mesh(merge(parts), m.iron, 'handle');
};

export const createChassis = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'chassis';
  const width = HALF_WIDTH * 2;

  group.add(side(-1, m), side(1, m), handle(1, m), handle(-1, m));

  const lid = extrudeAcross(roundedPath(new THREE.Shape(), LID, 0.1), width + 0.04, 0, 0.02);
  group.add(mesh(boxUV(lid, 0.5, 0.4), m.leather, 'lid'));
  group.add(strap(-1.95, m), strap(2.08, m));

  // Cuerpo: tablas delanteras, trasera y fondo.
  const planks = [
    boxUV(block(width, 0.72, 0.3, 0.05).translate(0, 0.38, 3.2), 0.12, 0.1, 0.2),
    boxUV(block(width, 5.0, 0.2, 0.03).translate(0, 2.5, -3.05), 0.12, 0.5),
    boxUV(block(width, 0.12, 6.2, 0.03).translate(0, 0.1, 0), 0.12),
  ];
  const strip = block(width, 0.86, 0.16, 0.04).rotateX(-0.2).translate(0, 2.55, 0.5);
  planks.push(boxUV(strip, 0.13, 0.33, 0.61));
  group.add(mesh(merge(planks), m.plank, 'planks'));

  // Interior negro de la boca: nada de luz colándose entre las teclas.
  group.add(mesh(new THREE.BoxGeometry(width, 1.02, 2.95).translate(0, 0.62, 1.62), m.pit, 'throat'));

  // Mejillas de cuero a los lados del teclado.
  const cheek = (x0: number, x1: number) => {
    const shape = roundedPath(new THREE.Shape(), [[0.4, 0.5], [3.22, 0.5], [3.22, 1.52], [2.98, 1.76], [0.4, 1.94]], 0.22);
    return boxUV(extrudeAcross(shape, x1 - x0 - 0.02, (x0 + x1) / 2, 0.05), 0.5, x0);
  };
  group.add(mesh(merge([cheek(-HALF_WIDTH, KEYS.left), cheek(KEYS.right, HALF_WIDTH)]), m.leather, 'cheeks'));
  return group;
};
