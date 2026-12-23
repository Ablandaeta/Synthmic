import * as THREE from 'three';
import { boneSurface, fleshSurface, leatherSurface, paperSurface, tongueSurface, woodSurface, wornSurface } from './textures';

export const createMaterials = async (breathe: () => Promise<void>) => {
  const plank = woodSurface(7, [148, 134, 114], [108, 94, 77], [56, 46, 37]);
  await breathe();
  const oak = woodSurface(23, [84, 58, 42], [54, 36, 27], [25, 16, 12], 0.9);
  await breathe();
  const leather = leatherSurface(5);
  const bone = boneSurface(3, 0.34);
  await breathe();
  const fang = boneSurface(19, 0.8);
  const flesh = fleshSurface(11);
  await breathe();
  const tongue = tongueSurface(31);
  await breathe();
  const worn = wornSurface(41);
  const paper = paperSurface(51);
  await breathe();

  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);

  return {
    plank: std({ ...plank, normalScale: new THREE.Vector2(1.1, 1.1) }),
    oak: std({ ...oak, normalScale: new THREE.Vector2(0.5, 0.5) }),
    leather: new THREE.MeshPhysicalMaterial({ ...leather, clearcoat: 0.18, clearcoatRoughness: 0.5 }),
    thread: std({ color: '#2a120a', roughness: 0.9 }),
    ivory: new THREE.MeshPhysicalMaterial({ ...bone, clearcoat: 0.25, clearcoatRoughness: 0.45, vertexColors: true }),
    fang: new THREE.MeshPhysicalMaterial({ ...fang, clearcoat: 0.45, clearcoatRoughness: 0.35, vertexColors: true }),
    ebony: new THREE.MeshPhysicalMaterial({ ...worn, color: '#1b1613', clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    knob: std({ ...worn, color: '#24211f' }),
    iron: std({ ...worn, color: '#5a5148', metalness: 0.85 }),
    brass: std({ ...worn, color: '#8d6b3a', metalness: 0.9 }),
    mark: std({ color: '#e9dfc8', roughness: 0.6 }),
    pit: std({ color: '#070504', roughness: 1 }),
    flesh: new THREE.MeshPhysicalMaterial({
      ...flesh, vertexColors: true, normalScale: new THREE.Vector2(0.55, 0.55),
      clearcoat: 0.85, clearcoatRoughness: 0.24, sheen: 0.35, sheenColor: new THREE.Color('#f0a8a0'), sheenRoughness: 0.5,
    }),
    tongue: new THREE.MeshPhysicalMaterial({
      ...tongue, clearcoat: 0.9, clearcoatRoughness: 0.22, normalScale: new THREE.Vector2(0.6, 0.6),
      sheen: 0.4, sheenColor: new THREE.Color('#d79be0'), sheenRoughness: 0.5,
    }),
    paper: std({ ...paper, side: THREE.DoubleSide }),
  };
};

export type Materials = Awaited<ReturnType<typeof createMaterials>>;
