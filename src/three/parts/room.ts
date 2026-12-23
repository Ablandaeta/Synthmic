import * as THREE from 'three';
import { boxUV, block, merge, mesh } from '../geometry';
import { makeRng } from '../noise';
import type { Materials } from '../materials';

/** Pared de yeso con el charco de luz de la foto. */
const paintWall = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2f2820';
  ctx.fillRect(0, 0, 1024, 512);
  const g = ctx.createRadialGradient(590, 300, 20, 590, 300, 470);
  g.addColorStop(0, '#a3927a'); g.addColorStop(0.3, '#8b7b65'); g.addColorStop(0.62, '#594d3f'); g.addColorStop(1, 'rgba(47,40,32,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // Grano muy leve: evita las bandas del degradado.
  const rng = makeRng(3);
  const img = ctx.getImageData(0, 0, 1024, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() - 0.5) * 5;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};

export const createRoom = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'room';

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(84, 42), new THREE.MeshBasicMaterial({ map: paintWall() }));
  wall.position.set(-2, 6, -16);
  wall.name = 'wall';
  group.add(wall);

  const planks: THREE.BufferGeometry[] = [];
  // Sigue hacia la cámara: en un móvil vertical se ve mucha mesa.
  for (let i = -14; i < 7; i++) {
    const depth = 2.95;
    planks.push(boxUV(block(90, 0.5, depth - 0.03, 0.035, 2).translate(0, -0.25, 9.6 - i * depth), 0.075, i * 0.37, i * 0.43));
  }
  const table = mesh(merge(planks), m.oak, 'table');
  table.castShadow = false;
  group.add(table);
  return group;
};
