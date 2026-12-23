import * as THREE from 'three';
import { boxUV, block, merge, mesh, tint } from '../geometry';
import { smoothstep } from '../noise';
import type { Materials } from '../materials';

// La habitación: una mesa pesada contra un muro de piedra, en el rincón de una taberna.

const WALL_Z = -8.6;

/** La luz de las velas no llega a las esquinas: el muro se apaga lejos del mimic. */
const pool = (x: number, y: number, reach: number) => 0.16 + 0.62 * smoothstep(1, 0.12, Math.hypot((x - 0.5) / (reach * 1.35), (y - 3.6) / reach));

export const createRoom = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'room';

  const wallGeo = tint(new THREE.PlaneGeometry(96, 44, 96, 44).translate(0, 12, 0), (p, c) => c.setScalar(pool(p.x, p.y, 17)));
  const uv = wallGeo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 4.125);
  const wall = mesh(wallGeo, m.stone, 'wall');
  wall.position.z = WALL_Z;
  wall.castShadow = false;
  group.add(wall);

  const planks: THREE.BufferGeometry[] = [];
  // Sigue hacia la cámara: en un móvil vertical se ve mucha mesa.
  for (let i = -14; i < 6; i++) {
    const depth = 2.95;
    planks.push(boxUV(block(96, 0.6, depth - 0.05, 0.09, 4).translate(0, -0.3, 8.8 - i * depth), 0.075, i * 0.37, i * 0.43));
  }
  const table = mesh(merge(planks), m.oak, 'table');
  table.castShadow = false;
  group.add(table);

  // Vigas que enmarcan el rincón y una moldura donde la mesa toca la pared.
  // Se modelan tumbadas para que la veta corra a lo largo, y luego se ponen de pie.
  const beams = [-15.5, 15.5].map((x, i) => boxUV(block(30, 1.7, 1.2, 0.2, 4), 0.1, i * 0.4).rotateZ(Math.PI / 2 + (i ? 0.012 : -0.015)).translate(x, 12, WALL_Z + 0.5));
  beams.push(boxUV(block(96, 0.7, 0.7, 0.14, 4).translate(0, 0.3, WALL_Z + 0.4), 0.09, 0.2, 0.7));
  group.add(mesh(merge(beams), m.oak, 'beams'));
  return group;
};
