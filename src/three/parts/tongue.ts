import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../noise';
import type { Materials } from '../materials';

// La lengua se recalcula en cada cuadro: una línea central viva con una sección
// ovalada y un surco. Recogerla es recorrer la misma línea más corta.

const PATH: [number, number, number][] = [
  // Nace en la garganta, bajo las teclas, y sale por el hueco de la encía inferior.
  [0.0, 0.96, 1.0], [0.0, 0.97, 1.9], [-0.01, 0.99, 2.75], [-0.03, 1.0, 3.42], [-0.04, 0.84, 4.0],
  [-0.05, 0.44, 4.42], [-0.12, 0.22, 5.02], [-0.55, 0.2, 5.66], [-1.3, 0.19, 5.9], [-2.1, 0.18, 5.58], [-2.8, 0.16, 5.06], [-3.5, 0.14, 4.86], [-4.25, 0.16, 5.16],
];
const RINGS = 120, SIDES = 28;

export interface TongueRig {
  object: THREE.Mesh;
  /** `tap`: tamborilea en la mesa con la punta, 0..1. */
  update: (time: number, extension: number, energy: number, tap?: number) => void;
}

export const createTongue = (m: Materials): TongueRig => {
  const row = SIDES + 1;
  const position = new Float32Array((RINGS + 1) * row * 3);
  const normal = new Float32Array(position.length);
  const uv = new Float32Array((RINGS + 1) * row * 2);
  const index: number[] = [];
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
    uv.set([j / SIDES, i / RINGS], (i * row + j) * 2);
    if (i < RINGS && j < SIDES) {
      const a = i * row + j, b = a + row;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);

  const object = new THREE.Mesh(geo, m.tongue);
  object.name = 'tongue';
  object.castShadow = object.receiveShadow = true;
  object.frustumCulled = false;
  object.userData.tongue = true;

  const points = PATH.map((p) => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const c = new THREE.Vector3(), next = new THREE.Vector3(), tangent = new THREE.Vector3();
  const lift = new THREE.Vector3(), side = new THREE.Vector3();
  const du = new THREE.Vector3(), dv = new THREE.Vector3(), n = new THREE.Vector3();

  const update = (time: number, extension: number, energy: number, tap = 0) => {
    PATH.forEach(([x, y, z], i) => {
      const free = smoothstep(6.5, 12, i); // solo se mueve suelta la parte de la mesa
      const over = smoothstep(3, 6, i) * (1 - free);
      const wave = Math.sin(time * 1.1 - i * 0.75);
      const lash = Math.sin(time * 5.2 - i * 1.05) * energy;
      // Tres golpes y una pausa.
      const beat = time % 1.5;
      const knock = beat < 1.05 ? tap * Math.abs(Math.sin((beat / 0.35) * Math.PI)) * 0.62 * smoothstep(8.6, 12, i) : 0;
      points[i].set(
        x + over * (wave * 0.025 + lash * 0.05) + free * lash * 0.12,
        y + over * (0.012 * Math.sin(time * 1.6 - i) + energy * 0.05) + free * Math.max(0, Math.sin(time * 0.7) * 0.18 + energy * 0.4) * smoothstep(9, 12, i) + knock,
        z + free * (wave * 0.16 + lash * 0.42),
      );
    });

    // Con 0.14 la punta queda justo dentro de la garganta.
    const e = lerp(0.14, 1, extension);
    lift.set(0, 1, 0);
    for (let i = 0; i <= RINGS; i++) {
      const s = i / RINGS;
      curve.getPoint(Math.min(1, s * e), c);
      curve.getPoint(Math.min(1, s * e + 0.004), next);
      if (s * e + 0.004 <= 1) tangent.subVectors(next, c).normalize();
      lift.addScaledVector(tangent, -lift.dot(tangent)).normalize();
      side.crossVectors(tangent, lift);
      const body = lerp(0.43, 0.35, smoothstep(0.2, 0.62, s)) * lerp(1, 0.3, smoothstep(0.5, 0.97, s));
      const tip = Math.sqrt(clamp((1 - s) / 0.045));
      const w = body * Math.min(1, tip) + 0.002;
      const h = (body * 0.36 + 0.035) * Math.min(1, tip) + 0.002;
      const depth = 0.24 * smoothstep(0.98, 0.7, s);
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2;
        const cx = Math.cos(a), sy = Math.sin(a);
        const groove = sy > 0 ? Math.exp(-((cx / 0.2) ** 2)) * depth : 0;
        const px = cx * w, py = sy * (1 - groove) * h;
        const k = (i * row + j) * 3;
        position[k] = c.x + side.x * px + lift.x * py;
        position[k + 1] = c.y + side.y * px + lift.y * py;
        position[k + 2] = c.z + side.z * px + lift.z * py;
      }
    }
    const read = (out: THREE.Vector3, i: number, j: number) => out.fromArray(position, (i * row + ((j + SIDES) % SIDES)) * 3);
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SIDES; j++) {
      read(du, i, j + 1).sub(read(n, i, j - 1));
      read(dv, Math.min(RINGS, i + 1), j).sub(read(n, Math.max(0, i - 1), j));
      n.crossVectors(dv, du).normalize();
      normal.set([n.x, n.y, n.z], (i * row + j) * 3);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    object.visible = extension > 0.04;
  };
  update(0, 1, 0);
  return { object, update };
};
