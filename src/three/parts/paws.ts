import * as THREE from 'three';
import { HALF_WIDTH, SIDE } from '../layout';
import { mesh } from '../geometry';
import { noise3 } from '../noise';
import { capsule, ellipsoid, meshSDF, smin, type SDF } from '../sdf';
import type { Materials } from '../materials';
import { fang, graft, rooted, skin } from './flesh';

// Patas de garra talladas en la madera, como las de un mueble antiguo… salvo que mueve los dedos.

export interface Toe { object: THREE.Group; index: number }

const grain = (x: number, y: number, z: number): [number, number] => [z * 0.3 + 0.2, x * 0.5 + y * 0.3];

export const createPaws = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'paws';
  const toes: Toe[] = [];

  for (const sign of [-1, 1]) {
    const paw = new THREE.Group();
    paw.position.set(sign * (HALF_WIDTH + SIDE / 2), 0, 3.42);
    const pad: SDF = (x, y, z) => smin(
      ellipsoid(x, y, z, 0, 0.2, -0.02, 0.44, 0.27, 0.42),
      capsule(x, y, z, 0, 0.3, -0.1, 0, 0.62, -0.2, 0.34, 0.24), 0.16,
    ) + (noise3(x * 3 + sign, y * 3, z * 3, 9) - 0.5) * 0.04;
    const root = meshSDF(pad, { min: [-0.55, 0.0, -0.4], max: [0.55, 0.95, 0.5], cell: 0.045, uvScale: 0.6, color: skin });
    paw.add(mesh(graft(root, { flesh: () => 1, grain, flat: (x, y, z) => [x, y, z] }), m.flesh, 'paw'));

    [-1, 0, 1].forEach((side, i) => {
      const object = new THREE.Group();
      object.position.set(side * 0.25, 0.17, 0.14);
      object.rotation.set(0, side * 0.36, 0, 'YXZ');
      const long = side ? 1 : 1.14;
      // Falange, nudillo y yema: solo la cutícula es carne; el resto sigue siendo madera.
      const toe: SDF = (x, y, z) => smin(
        capsule(x, y, z, 0, 0.0, 0, 0, 0.1, 0.3 * long, 0.16, 0.165),
        capsule(x, y, z, 0, 0.1, 0.3 * long, 0, -0.03, 0.56 * long, 0.15, 0.125), 0.08,
      ) + (noise3(x * 4 + i * 3, y * 4, z * 4, 7) - 0.5) * 0.03;
      const cuticle: SDF = (x, y, z) => Math.hypot(x, y, z - 0.66 * long) - 0.16;
      const geo = meshSDF(toe, { min: [-0.24, -0.2, -0.2], max: [0.24, 0.32, 0.78 * long], cell: 0.034, uvScale: 0.8, color: skin });
      const claw = fang(0.44 * long, 0.19, 0, 0.42, i + 70);
      claw.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.12, 1).normalize())).translate(0, -0.03, 0.55 * long);
      object.add(
        mesh(graft(geo, { flesh: cuticle, grain, flat: (x, y, z) => [x, y, z] }), m.flesh, 'toe'),
        mesh(rooted(claw, new THREE.Vector3(0, -0.02, 0.4)), m.fang, 'claw'),
      );
      paw.add(object);
      toes.push({ object, index: sign < 0 ? i : 5 - i });
    });
    group.add(paw);
  }
  return { group, toes };
};
