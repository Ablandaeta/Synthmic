import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bake, createWarp, warpPoint } from './warp';

const moved = (warp: ReturnType<typeof createWarp>, x: number, y: number, z: number) => {
  const p = new THREE.Vector3(x, y, z);
  return warpPoint(warp, p, new THREE.Vector3()).sub(p);
};

describe('deformación del cuerpo', () => {
  it('dormido debería quedar casi recto', () => {
    const warp = createWarp();
    warp.uPose.value = 0;
    for (const x of [-7, -3, 0, 3, 7]) for (const y of [0, 2, 4, 6.5]) expect(moved(warp, x, y, 0).length()).toBeLessThan(0.03);
  });

  it('despierto debería arquear el lomo y la base, con las esquinas plantadas', () => {
    const warp = createWarp();
    expect(moved(warp, 0, 6.5, -2).y).toBeGreaterThan(0.25);
    expect(moved(warp, 7, 6.5, -2).y).toBeLessThan(0);
    expect(moved(warp, 0, 0, 3.4).y).toBeGreaterThan(0.12);
    for (const x of [-7, 7]) for (const z of [-3.2, 3.5]) expect(Math.abs(moved(warp, x, 0, z).y)).toBeLessThan(0.03);
  });

  it('moverse como una cabeza no debería tocar lo que hay a la altura de las teclas', () => {
    const still = createWarp(), warp = createWarp();
    warp.uHead.value.set(0.08, 0.06, 0.1, 0.5);
    for (const x of [-5, 0, 5]) for (const z of [0.7, 1.8, 2.9]) {
      expect(moved(warp, x, 1.65, z).distanceTo(moved(still, x, 1.65, z))).toBeLessThan(1e-6);
    }
    expect(moved(warp, 6, 6, -1).y - moved(still, 6, 6, -1).y).toBeGreaterThan(0);
  });

  it('bake() debería mover los vértices y dejar normales unitarias', () => {
    const geo = new THREE.SphereGeometry(0.5, 8, 6).translate(0, 5, 0);
    const before = geo.getAttribute('position').getY(0);
    bake(geo, createWarp());
    expect(geo.getAttribute('position').getY(0)).not.toBeCloseTo(before, 2);
    const n = new THREE.Vector3();
    for (let i = 0; i < geo.getAttribute('normal').count; i++) expect(n.fromBufferAttribute(geo.getAttribute('normal'), i).length()).toBeCloseTo(1, 4);
  });
});
