import * as THREE from 'three';
import { merge, mesh } from '../geometry';
import { resinColor } from '../textures';
import type { Materials } from '../materials';

// Dados de rol y pergaminos. El d20 además se puede lanzar.

export interface Die {
  object: THREE.Mesh;
  /** Normal local de cada cara, hacia dónde está derecho su número, y el número. */
  faces: { normal: THREE.Vector3; up: THREE.Vector3; value: number }[];
  /** Altura del centro cuando descansa sobre una cara. */
  rest: number;
}

const createDie = (source: THREE.BufferGeometry, seed: number, text: number, material: (map: THREE.Texture) => THREE.Material): Die => {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  const p = geo.getAttribute('position');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const faces: { normal: THREE.Vector3; up: THREE.Vector3; value: number; tris: number[]; center: THREE.Vector3 }[] = [];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    let face = faces.find((f) => f.normal.dot(normal) > 0.999);
    if (!face) { face = { normal, up: new THREE.Vector3(), value: 0, tris: [], center: new THREE.Vector3() }; faces.push(face); }
    face.tris.push(i);
  }
  // Caras opuestas suman n + 1, como en un dado de verdad.
  let low = 1;
  for (const f of faces) {
    if (f.value) continue;
    f.value = low;
    const back = faces.find((o) => o.normal.dot(f.normal) < -0.999);
    if (back) back.value = faces.length + 1 - low;
    low++;
  }

  const cols = 5, rows = Math.ceil(faces.length / cols), cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell; canvas.height = rows * cell;
  const ctx = canvas.getContext('2d')!;
  resinColor(ctx, canvas.width, canvas.height, seed);
  ctx.fillStyle = '#e8c987';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${text}px Grenze, serif`;

  const uv = new Float32Array(p.count * 2);
  const x = new THREE.Vector3(), y = new THREE.Vector3(), v = new THREE.Vector3();
  let rest = 0;
  faces.forEach((f, i) => {
    const cx = (i % cols + 0.5) * cell, cy = (Math.floor(i / cols) + 0.5) * cell;
    const seen: THREE.Vector3[] = [];
    for (const t of f.tris) for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(p, t + k);
      if (!seen.some((s) => s.distanceToSquared(v) < 1e-6)) seen.push(v.clone());
    }
    f.center.copy(seen.reduce((s, q) => s.add(q), new THREE.Vector3())).divideScalar(seen.length);
    rest = f.center.dot(f.normal);
    y.copy(seen[0]).sub(f.center);
    const radius = y.length();
    y.normalize();
    f.up.copy(y);
    x.crossVectors(y, f.normal);
    for (const t of f.tris) for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(p, t + k).sub(f.center);
      const px = cx + (v.dot(x) / radius) * cell * 0.49, py = cy - (v.dot(y) / radius) * cell * 0.49;
      uv.set([px / canvas.width, 1 - py / canvas.height], (t + k) * 2);
    }
    const label = f.value === 6 || f.value === 9 ? `${f.value}.` : String(f.value);
    ctx.fillText(label, cx, cy + 5);
  });
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { object: mesh(geo, material(map), 'die'), faces, rest };
};

/** Orientación que deja `value` mirando hacia arriba. Con `yaw` 0 el número se lee derecho de frente. */
export const faceUp = (die: Die, value: number, yaw: number) => {
  const face = die.faces.find((f) => f.value === value) ?? die.faces[0];
  const up = new THREE.Vector3(0, 1, 0);
  const lay = new THREE.Quaternion().setFromUnitVectors(face.normal, up);
  const heading = face.up.clone().applyQuaternion(lay);
  return new THREE.Quaternion().setFromAxisAngle(up, Math.PI - Math.atan2(heading.x, heading.z) + yaw).multiply(lay);
};

/** Aro que marca la cara de arriba del d20. Cuelga de la escena, no del dado: siempre va en plano. */
const createHalo = (radius: number) => {
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.84, radius, 3, 1, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#c6d540', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  halo.name = 'halo';
  halo.visible = false;
  halo.rotation.order = 'YXZ';
  halo.rotation.x = -Math.PI / 2;
  return halo;
};

const scroll = (radius: number, length: number, m: Materials) => {
  const turns = 3.2, around = 150, along = 24;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= around; i++) for (let j = 0; j <= along; j++) {
    const t = i / around, s = j / along;
    const a = t * turns * Math.PI * 2;
    const flare = 1 + 0.07 * Math.pow(Math.abs(s * 2 - 1), 6);
    const r = radius * (1 - 0.42 * (1 - t)) * flare;
    const ragged = j === 0 || j === along ? 0.05 * Math.sin(a * 5) + 0.03 * Math.sin(a * 13) : 0;
    pos.push((s - 0.5) * length + ragged, Math.sin(a) * r, Math.cos(a) * r);
    uv.push(s * 2, t * 3);
  }
  const row = along + 1;
  for (let i = 0; i < around; i++) for (let j = 0; j < along; j++) {
    const a = i * row + j, b = a + row;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const group = new THREE.Group();
  const cord = merge([-0.06, 0, 0.055].map((x, i) => new THREE.TorusGeometry(radius * 1.035, 0.022, 8, 48).rotateY(Math.PI / 2 + (i - 1) * 0.05).translate(x, 0, 0)));
  group.add(mesh(geo, m.paper, 'scroll'), mesh(cord, m.thread, 'cord'));
  return group;
};

export const createProps = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'props';
  const resin = (map: THREE.Texture) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true });

  const d20 = createDie(new THREE.IcosahedronGeometry(0.42), 3, 52, resin);
  const others: [Die, number, number, number, number][] = [
    [createDie(new THREE.BoxGeometry(0.5, 0.5, 0.5), 8, 74, resin), -8.05, 4.55, 5, 0.5],
    [createDie(new THREE.DodecahedronGeometry(0.36), 14, 62, resin), -7.35, 5.55, 9, 1.3],
    [createDie(new THREE.OctahedronGeometry(0.4), 21, 54, resin), -6.75, 4.55, 7, 2.2],
  ];
  d20.object.position.set(-5.95, d20.rest, 5.35);
  d20.object.quaternion.copy(faceUp(d20, 20, 0.5));
  d20.object.userData.die = d20;
  // Radio de una cara de icosaedro: arista / √3, con arista = 1.0515 · radio.
  const halo = createHalo(0.42 * 1.0515 / Math.sqrt(3));
  halo.position.copy(d20.object.position).setY(d20.rest * 2 + 0.004);
  group.add(d20.object, halo);
  for (const [die, x, z, value, yaw] of others) {
    die.object.position.set(x, die.rest, z);
    die.object.quaternion.copy(faceUp(die, value, yaw));
    group.add(die.object);
  }

  const long = scroll(0.5, 5.4, m), short = scroll(0.42, 4.6, m);
  long.position.set(9.1, 0.52, 4.3);
  long.rotation.y = 0.82;
  short.position.set(9.75, 1.16, 2.5);
  short.rotation.set(0, 1.95, -0.16, 'YXZ');
  group.add(long, short);
  return { group, d20, halo };
};
