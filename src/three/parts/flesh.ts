import * as THREE from 'three';
import { clamp, lerp, noise3, smoothstep } from '../noise';
import type { SDF } from '../sdf';

// Lo que comparten encías, párpados y patas: el color de la cera y la forma de un diente.

/** Cera rosada: clara en los bultos, granate en los pliegues, como pintada con aguada. */
export const skin = (out: THREE.Color, x: number, y: number, z: number, ao: number) => {
  const mottle = noise3(x * 2.3 + 9, y * 2.3, z * 2.3, 4) * 0.7 + noise3(x * 6, y * 6, z * 6, 8) * 0.3;
  const k = smoothstep(0.22, 0.95, ao);
  out.setRGB(
    lerp(0.36, lerp(0.64, 0.78, mottle), k),
    lerp(0.13, lerp(0.38, 0.52, mottle), k),
    lerp(0.14, lerp(0.38, 0.5, mottle), k),
    THREE.SRGBColorSpace,
  );
};

/** Diente de hoja: se ensancha al salir de la encía y luego se afila. `hook` curva la punta. */
export const fang = (length: number, width: number, lean: number, hook: number, seed: number) => {
  const rings = 20, sides = 18;
  const pos: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const belly = lerp(0.8, 1, smoothstep(0, 0.32, t));
    const r = belly * Math.pow(1 - Math.pow(t, 2.1), 0.8) + 0.02 * (1 - t);
    const root = smoothstep(0.02, 0.4, t);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const facet = 1 + 0.05 * Math.sin(a * 4 + seed * 1.7) * (1 - t);
      pos.push(Math.cos(a) * width * 0.5 * r * facet + lean * t * t * length, t * length, Math.sin(a) * width * 0.36 * r * facet + hook * t * t * length);
      uv.push(j / sides / 2 + seed * 0.31, t * length * 0.6 + seed * 0.17);
      const dirt = 0.9 + 0.1 * Math.sin(a * 3 + seed * 4);
      color.push(lerp(0.52, 1, root) * dirt, lerp(0.36, 0.99, root) * dirt, lerp(0.22, 0.95, root) * dirt);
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

/** Mete el diente en su raíz: es a donde va cada vértice cuando el mimic se disfraza de mueble. */
export const rooted = (geo: THREE.BufferGeometry, root: THREE.Vector3) => {
  const p = geo.getAttribute('position');
  const sink = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) sink.set([root.x - p.getX(i), root.y - p.getY(i), root.z - p.getZ(i)], i * 3);
  geo.setAttribute('aSink', new THREE.BufferAttribute(sink, 3));
  return geo;
};

interface Graft {
  /** Distancia a la carne sola, sin la tabla: decide dónde empieza la madera. */
  flesh: SDF;
  /** Coordenadas de la veta, para que siga la de la tabla vecina. */
  grain: (x: number, y: number, z: number) => [number, number];
  /** Punto de la tabla donde se aplana cada vértice al disfrazarse. */
  flat: (x: number, y: number, z: number) => [number, number, number];
}

/** Injerta la carne en la madera: añade lo que el material y la deformación necesitan saber. */
export const graft = (geo: THREE.BufferGeometry, { flesh, grain, flat }: Graft) => {
  const p = geo.getAttribute('position');
  const wood = new Float32Array(p.count), uv = new Float32Array(p.count * 2), sink = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    wood[i] = clamp(flesh(x, y, z), 0, 1);
    uv.set(grain(x, y, z), i * 2);
    const [fx, fy, fz] = flat(x, y, z);
    sink.set([fx - x, fy - y, fz - z], i * 3);
  }
  geo.setAttribute('aWood', new THREE.BufferAttribute(wood, 1));
  geo.setAttribute('aWoodUv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aSink', new THREE.BufferAttribute(sink, 3));
  return geo;
};
