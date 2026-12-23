import * as THREE from 'three';
import { mesh } from '../geometry';
import { clamp, fbm2, lerp, noise2, smoothstep } from '../noise';
import type { Materials } from '../materials';
import type { EyeSpec } from './skin';

/** Iris de reptil proyectado de frente: el centro de la textura mira al jugador. */
const paintIris = () => {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2;
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const iris = 0.7;
    const fiber = fbm2((a / Math.PI + 1) * 34, d * 5, 4, 9, 68, 0);
    const t = d / iris;
    let r = lerp(214, 96, clamp(t * 1.05)), g = lerp(222, 134, clamp(t * 1.05)), b = lerp(58, 24, clamp(t));
    const k = 0.62 + fiber * 0.72;
    r *= k; g *= k; b *= k;
    const gold = Math.exp(-(((t - 0.36) / 0.16) ** 2)) * 0.4;
    r = lerp(r, 238, gold); g = lerp(g, 206, gold); b = lerp(b, 64, gold);
    const limbal = smoothstep(0.78, 1.0, t);
    r = lerp(r, 22, limbal); g = lerp(g, 28, limbal); b = lerp(b, 8, limbal);
    const white = smoothstep(1.0, 1.07, t);
    if (white > 0) {
      const vein = smoothstep(0.9, 1, 1 - Math.abs(noise2(a * 7 + fbm2(dx * 6, dy * 6, 3, 3) * 3, d * 5, 6) * 2 - 1));
      r = lerp(r, lerp(206, 160, vein), white); g = lerp(g, lerp(186, 48, vein), white); b = lerp(b, lerp(140, 36, vein), white);
    }
    const p = (y * size + x) * 4;
    img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

/** Pupila vertical: un parche de esfera cuyo ancho cambia con el volumen. */
const slitGeometry = (radius: number) => {
  const pos: number[] = [0, 0, radius], index: number[] = [];
  const rings = 8, sides = 40, h = 0.62;
  for (let i = 1; i <= rings; i++) for (let j = 0; j < sides; j++) {
    const a = (j / sides) * Math.PI * 2, k = i / rings;
    const y = Math.sin(a) * h * k * radius;
    const x = Math.cos(a) * Math.pow(Math.abs(Math.cos(a)), 0.35) * 0.3 * k * radius;
    pos.push(x, y, Math.sqrt(Math.max(0, radius * radius - x * x - y * y)));
  }
  const v = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * sides + (j % sides));
  for (let j = 0; j < sides; j++) index.push(0, v(1, j), v(1, j + 1));
  for (let i = 1; i < rings; i++) for (let j = 0; j < sides; j++) index.push(v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i, j + 1));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

export interface EyeRig {
  x: number;
  group: THREE.Group;
  ball: THREE.Group;
  /** 0 cerrado, 1 abierto, >1 sorprendido. */
  open: (t: number) => void;
  /** 0 rendija, 1 redonda. */
  dilate: (t: number) => void;
  /** 1: fuera. 0: hundido detrás de la madera. */
  emerge: (t: number) => void;
  tint: (color: THREE.Color) => void;
}

export const createEyes = (specs: EyeSpec[], m: Materials): EyeRig[] => {
  const iris = paintIris();
  const ballMat = new THREE.MeshPhysicalMaterial({
    map: iris, emissiveMap: iris, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: '#020201', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lidMat = m.flesh.clone();
  lidMat.vertexColors = false;
  lidMat.color.set('#c07a70');
  lidMat.side = THREE.DoubleSide;

  return specs.map((e) => {
    const group = new THREE.Group();
    group.position.set(e.x, e.y, e.z);
    const geo = new THREE.SphereGeometry(e.radius, 48, 32);
    const p = geo.getAttribute('position'), uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / e.radius / 2, 0.5 + p.getY(i) / e.radius / 2);
    const ball = new THREE.Group();
    const pupil = new THREE.Mesh(slitGeometry(e.radius * 1.002), pupilMat);
    ball.add(mesh(geo, ballMat, 'eyeball'), pupil);

    // Dos medias esferas que giran sobre las comisuras, como un párpado animatrónico.
    const shell = new THREE.SphereGeometry(e.radius * 1.035, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    const top = mesh(shell, lidMat, 'lid'), bottom = mesh(shell, lidMat, 'lid');
    group.add(ball, top, bottom);
    const rig: EyeRig = {
      x: e.x, group, ball,
      open: (t) => {
        // Ángulo del borde de cada párpado sobre el horizonte del ojo.
        top.rotation.x = -lerp(-0.22, 0.82, clamp(t, 0, 1.25));
        bottom.rotation.x = Math.PI + lerp(0.22, 0.82, clamp(t, 0, 1.25));
      },
      dilate: (t) => { pupil.scale.x = lerp(0.42, 1.75, clamp(t)); },
      emerge: (t) => { group.position.z = e.z - (1 - t) * (e.radius * 1.1 + e.z); group.visible = t > 0.02; },
      tint: (color) => { ballMat.color.copy(color); ballMat.emissive.copy(color); },
    };
    rig.open(1);
    rig.dilate(0.25);
    return rig;
  });
};
