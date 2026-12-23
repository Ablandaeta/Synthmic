import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { plainMeshes } from './plainMeshes';

/** Tres triángulos sueltos: carne, borde de madera y madera lejana. */
const grafted = () => {
  const geometry = new THREE.BufferGeometry();
  const far = [0, 0, 0, 0.1, 0.1, 0.1, 0.5, 0.5, 0.5];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 27 }, (_, i) => i), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(27).fill(0), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(18).fill(0), 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(27).fill(1), 3));
  geometry.setAttribute('aWood', new THREE.Float32BufferAttribute(far, 1));
  geometry.setAttribute('aWoodUv', new THREE.Float32BufferAttribute(new Array(18).fill(0.5), 2));
  geometry.setAttribute('aSink', new THREE.Float32BufferAttribute(new Array(27).fill(0), 3));
  return geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
};
const flesh = (trim: boolean) => {
  const wood = new THREE.MeshStandardMaterial();
  const material = new THREE.MeshPhysicalMaterial({ vertexColors: true });
  material.userData = { melt: { wood, trim } };
  return { wood, material };
};
const own = ['aWood', 'aWoodUv', 'aSink'];

describe('plainMeshes', () => {
  it('debería partir la carne injertada en carne y madera, sin atributos propios', () => {
    const { wood, material } = flesh(false);
    const [skin, plank] = plainMeshes(grafted(), material);
    expect(skin.material).toBe(material);
    expect(skin.geometry.getIndex()!.count).toBe(3);
    expect(plank.material).toBe(wood);
    expect(plank.geometry.getIndex()!.count).toBe(6);
    expect(plank.geometry.getAttribute('position').count).toBe(6);
    expect(plank.geometry.getAttribute('uv').getX(0)).toBe(0.5);
    for (const name of own) for (const m of [skin, plank]) expect(m.geometry.hasAttribute(name)).toBe(false);
  });

  it('el parche del panel debería perder la madera lejana, como en pantalla', () => {
    const [, plank] = plainMeshes(grafted(), flesh(true).material);
    expect(plank.geometry.getIndex()!.count).toBe(3);
  });

  it('los triángulos sueltos deberían compartir vértices, sin perder ninguno', () => {
    const [mesh] = plainMeshes(new THREE.BoxGeometry().toNonIndexed(), new THREE.MeshStandardMaterial());
    expect(mesh.geometry.getIndex()!.count).toBe(36);
    expect(mesh.geometry.getAttribute('position').count).toBe(24);
  });

  it('una pieza normal debería pasar entera', () => {
    const material = new THREE.MeshStandardMaterial();
    const meshes = plainMeshes(new THREE.BoxGeometry(), material);
    expect(meshes).toHaveLength(1);
    expect(meshes[0].material).toBe(material);
    expect(meshes[0].geometry.getIndex()!.count).toBe(36);
  });
});
