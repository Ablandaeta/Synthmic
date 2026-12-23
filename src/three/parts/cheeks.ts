import * as THREE from 'three';
import { slot, createLever, createToggle, createWheel, type Control } from './controls';
import type { Materials } from '../materials';

// La mejilla izquierda: octava, hold, lengua y las dos ruedas de expresión.

const SLOPE = 0.18 / 2.58;
export const cheekTop = (z: number) => 1.99 - (z - 0.4) * SLOPE;

const LABELS: [string, number, number][] = [
  ['OCTAVE', -6.07, 1.34], ['HOLD', -5.63, 1.34], ['TONGUE', -5.22, 1.34], ['PITCH', -5.98, 2.74], ['MOD', -5.32, 2.74],
];

/** Rótulos estampados en dorado sobre el cuero. */
const stamp = () => {
  const width = 1.45, depth = 2.3, scale = 420;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale; canvas.height = depth * scale;
  const ctx = canvas.getContext('2d')!;
  const X = (x: number) => (x + 6.4) * scale, Y = (z: number) => (z - 0.75) * scale;
  const shadow = (x: number, z: number, r: number, squash = 1) => {
    ctx.save();
    ctx.translate(X(x), Y(z)); ctx.scale(1, squash);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * scale);
    g.addColorStop(0, 'rgba(10,5,3,.85)'); g.addColorStop(0.6, 'rgba(10,5,3,.45)'); g.addColorStop(1, 'rgba(10,5,3,0)');
    ctx.fillStyle = g; ctx.fillRect(-r * scale, -r * scale, r * 2 * scale, r * 2 * scale);
    ctx.restore();
  };
  shadow(-6.1, 1.02, 0.34); shadow(-5.62, 1.06, 0.2); shadow(-5.18, 1.06, 0.2);
  shadow(-5.98, 2.02, 0.36, 1.7); shadow(-5.32, 2.02, 0.36, 1.7);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  (ctx as unknown as { letterSpacing: string }).letterSpacing = '1px';
  ctx.font = `700 ${0.095 * scale}px Grenze, serif`;
  for (const [text, x, z] of LABELS) {
    ctx.fillStyle = 'rgba(20,8,3,.8)'; ctx.fillText(text, X(x), Y(z) - 2);
    ctx.fillStyle = '#d8b06a'; ctx.fillText(text, X(x), Y(z));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2 + Math.atan(SLOPE)),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  plane.position.set(-6.4 + width / 2, cheekTop(0.75 + depth / 2) + 0.006, 0.75 + depth / 2);
  plane.receiveShadow = true;
  return plane;
};

export const createCheeks = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'cheek-controls';
  const controls: Control[] = [];
  const place = (c: Control, x: number, y: number, z: number) => { c.object.position.set(x, y, z); group.add(c.object); controls.push(c); };

  place(createLever('octave', m), -6.1, cheekTop(1.0), 1.0);
  place(createToggle('hold', m), -5.62, cheekTop(1.04), 1.04);
  place(createToggle('tongue', m), -5.18, cheekTop(1.04), 1.04);
  (['pitch', 'mod'] as const).forEach((id, i) => {
    const x = i ? -5.32 : -5.98;
    const hole = slot(0.34, 0.98, m);
    hole.rotation.x = -Math.PI / 2 + Math.atan(SLOPE);
    hole.position.set(x, cheekTop(2.02) + 0.009, 2.02);
    group.add(hole);
    place(createWheel(id, m, 0.58, 0.21, 1.3 + i * 1.7), x, cheekTop(2.02) - 0.3, 2.02);
  });
  group.add(stamp());
  return { group, controls };
};
