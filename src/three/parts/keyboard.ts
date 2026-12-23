import * as THREE from 'three';
import { FIRST_MIDI, LAST_MIDI, isBlackKey } from '@/data/note';
import { KEYS } from '../layout';
import { block, boxUV, mesh, roundedPath, tint } from '../geometry';
import { clamp, makeRng, noise2, smoothstep } from '../noise';
import type { Materials } from '../materials';

export interface KeyRig {
  midi: number;
  object: THREE.Group;
  pressed: boolean;
}

/** Tecla blanca de hueso, con el canto delantero astillado. */
const whiteGeometry = (width: number, length: number, seed: number) => {
  const geo = block(width, 0.36, length, 0.035, 3).translate(0, -0.18, length / 2);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (z < length * 0.8) continue;
    const chip = noise2(x * 9 + seed * 5, y * 7, seed) ;
    p.setZ(i, z - chip * 0.05);
    if (y > -0.05) p.setY(i, y - smoothstep(0.62, 0.95, chip) * 0.045);
  }
  geo.computeVertexNormals();
  return tint(boxUV(geo, 0.5, seed * 0.37, seed * 0.21), (v, c) => {
    // Oclusión pintada: bajo las encías, entre teclas y en el canto inferior.
    const under = 0.42 + 0.58 * smoothstep(0.25, 1.0, v.z);
    const edge = 1 - 0.3 * smoothstep(width * 0.4, width * 0.5, Math.abs(v.x));
    const side = clamp(1 + v.y * 1.7, 0.35, 1);
    const k = under * edge * side;
    c.setRGB(k, k * 0.97, k * 0.9);
  });
};

const blackGeometry = (seed: number) => {
  const len = 1.5, w = 0.21;
  const shape = roundedPath(new THREE.Shape(), [[0, -0.05], [len, -0.05], [len - 0.13, 0.25], [0, 0.29]], 0.05);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
  geo.translate(0, 0, -(w - 0.06) / 2).rotateY(-Math.PI / 2);
  return boxUV(geo, 0.6, seed * 0.31, seed * 0.17);
};

export const createKeyboard = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'keyboard';
  const rng = makeRng(77);
  const keys = new Map<number, KeyRig>();
  const whites: number[] = [];
  for (let n = FIRST_MIDI; n <= LAST_MIDI; n++) if (!isBlackKey(n)) whites.push(n);
  const step = (KEYS.right - KEYS.left) / whites.length;
  const length = KEYS.front - KEYS.back;
  const whiteForms = [0, 1, 2, 3, 4, 5].map((s) => whiteGeometry(step - 0.022, length, s + 1));
  const blackForms = [0, 1, 2].map((s) => blackGeometry(s));

  const add = (midi: number, x: number, y: number, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const object = new THREE.Group();
    const body = mesh(geo, mat);
    object.add(body);
    object.position.set(x, y, KEYS.back);
    const rig: KeyRig = { midi, object, pressed: false };
    body.userData.key = rig;
    keys.set(midi, rig);
    group.add(object);
    return body;
  };

  whites.forEach((midi, i) => {
    const x = KEYS.left + step * (i + 0.5);
    const body = add(midi, x, KEYS.top + (rng() - 0.5) * 0.018, whiteForms[Math.floor(rng() * 6)], m.ivory);
    body.rotation.z = (rng() - 0.5) * 0.016;
    if (i < whites.length - 1 && isBlackKey(midi + 1)) {
      const pc = (midi + 1) % 12;
      const lean = pc === 1 || pc === 6 ? -0.035 : pc === 3 || pc === 10 ? 0.035 : 0;
      add(midi + 1, x + step / 2 + lean, KEYS.top, blackForms[Math.floor(rng() * 3)], m.ebony);
    }
  });

  return { group, keys };
};
