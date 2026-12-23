import * as THREE from 'three';
import { CHEEK_WHEELS } from '@/synth/panelLayout';
import { HALF_WIDTH, KEYS } from '../layout';
import { mesh, supple } from '../geometry';
import { slot, createWheel, type Control } from './controls';
import type { Materials } from '../materials';

// La mejilla izquierda: las dos ruedas de expresión, grandes y a mano.

const SLOPE = 0.16 / 2.58;
const cheekTop = (z: number) => 2.032 - (z - 0.4) * SLOPE;
const CENTER = (-HALF_WIDTH + KEYS.left) / 2 - 0.02, SPREAD = 0.34, Z = 1.72;

/** Rótulos estampados en dorado sobre el cuero. */
const stamp = () => {
  const width = 1.4, depth = 0.3, scale = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale; canvas.height = depth * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${0.17 * scale}px Grenze, serif`;
  CHEEK_WHEELS.forEach(({ label }, i) => {
    const x = (width / 2 + (i ? SPREAD : -SPREAD)) * scale, y = (depth / 2) * scale;
    ctx.fillStyle = 'rgba(40,16,7,.8)'; ctx.fillText(label, x, y - 3);
    ctx.fillStyle = '#eec684'; ctx.fillText(label, x, y);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth, 10, 2).rotateX(-Math.PI / 2 + Math.atan(SLOPE)),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
  );
  plane.position.set(CENTER, cheekTop(2.62) + 0.008, 2.62);
  plane.receiveShadow = true;
  return plane;
};

export const createCheeks = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'cheek-controls';
  const controls: Control[] = [];
  CHEEK_WHEELS.forEach(({ id }, i) => {
    const x = CENTER + (i ? SPREAD : -SPREAD);
    const hole = slot(0.42, 1.3, m);
    hole.rotation.x = -Math.PI / 2 + Math.atan(SLOPE);
    hole.position.set(x, cheekTop(Z) + 0.012, Z);
    const wheel = createWheel(id, m, 0.78, 0.27, 1.3 + i * 1.7);
    wheel.object.position.set(x, cheekTop(Z) - 0.42, Z);
    // Aro de cuero cosido alrededor de la ranura.
    const rim = new THREE.CatmullRomCurve3([[-0.24, -0.66], [0.24, -0.66], [0.25, 0], [0.24, 0.66], [-0.24, 0.66], [-0.25, 0]].map(
      ([dx, dz]) => new THREE.Vector3(x + dx, cheekTop(Z + dz) + 0.01, Z + dz)), true, 'catmullrom', 0.25);
    group.add(hole, wheel.object, mesh(supple(new THREE.TubeGeometry(rim, 80, 0.042, 8, true)), m.piping, 'rim'));
    controls.push(wheel);
  });
  group.add(stamp());
  return { group, controls };
};
