import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Melt } from './materials';

// Traduce una pieza a lo que cualquier programa 3D entiende: sin shaders propios ni
// atributos inventados. La carne injertada se parte en dos mallas, carne y madera.

const EDGE = 0.07; // distancia a la carne donde la veta ya manda
const TRIM = 0.15; // y donde el parche del panel se recorta

const pick = (geometry: THREE.BufferGeometry, index: number[] | null, uv: string, color: boolean) => {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', geometry.getAttribute('position'));
  out.setAttribute('normal', geometry.getAttribute('normal'));
  if (geometry.hasAttribute(uv)) out.setAttribute('uv', geometry.getAttribute(uv));
  if (color && geometry.hasAttribute('color')) out.setAttribute('color', geometry.getAttribute('color'));
  if (index) return compact(out.setIndex(index));
  // Las piezas flexibles guardan cada triángulo suelto: compartir vértices las deja en una fracción.
  return geometry.getIndex() ? out.setIndex(geometry.getIndex()) : mergeVertices(out);
};

/** Tira los vértices que ningún triángulo usa. */
const compact = (geometry: THREE.BufferGeometry) => {
  const index = geometry.getIndex()!;
  const place = new Map<number, number>();
  const next = Array.from(index.array, (v) => {
    if (!place.has(v)) place.set(v, place.size);
    return place.get(v)!;
  });
  const out = new THREE.BufferGeometry().setIndex(next);
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const { itemSize } = attribute;
    const data = new Float32Array(place.size * itemSize);
    for (const [from, to] of place) for (let k = 0; k < itemSize; k++) data[to * itemSize + k] = attribute.getComponent(from, k);
    out.setAttribute(name, new THREE.BufferAttribute(data, itemSize));
  }
  return out;
};

export const plainMeshes = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh[] => {
  const melt = material.userData.melt as Melt | undefined;
  const wood = geometry.getAttribute('aWood');
  const index = geometry.getIndex();
  if (!melt || !wood || !index) return [new THREE.Mesh(pick(geometry, null, 'uv', material.vertexColors), material)];

  const flesh: number[] = [], plank: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const far = (wood.getX(face[0]) + wood.getX(face[1]) + wood.getX(face[2])) / 3;
    if (melt.trim && far > TRIM) continue;
    (far < EDGE ? flesh : plank).push(...face);
  }
  const pieces: THREE.Mesh[] = [];
  if (flesh.length) pieces.push(new THREE.Mesh(pick(geometry, flesh, 'uv', true), material));
  if (plank.length) pieces.push(new THREE.Mesh(pick(geometry, plank, 'aWoodUv', false), melt.wood));
  return pieces;
};
