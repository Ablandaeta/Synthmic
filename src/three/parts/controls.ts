import * as THREE from 'three';
import type { ParamId } from '@/synth/params';
import { block, boxUV, merge, mesh, roundedPath, supple, tint } from '../geometry';
import { smoothstep } from '../noise';
import type { Materials } from '../materials';

/** Una pieza que se mueve con un parámetro. `set` recibe el recorrido 0..1. */
export interface Control {
  id: ParamId;
  object: THREE.Object3D;
  set: (t: number) => void;
  /** Cuántos píxeles de arrastre equivalen al recorrido completo. */
  travel: number;
}

const tag = (control: Control): Control => {
  control.object.traverse((o) => { o.userData.control = control; });
  return control;
};

let knobBody: THREE.BufferGeometry | null = null;
let knobMark: THREE.BufferGeometry | null = null;

const knobGeometry = () => {
  if (knobBody && knobMark) return { body: knobBody, mark: knobMark };
  const flutes = 22, r = 0.165, steps = flutes * 8;
  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 - 0.055 * Math.pow(0.5 + 0.5 * Math.cos(a * flutes), 2));
    if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const grip = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.02, bevelSegments: 3 });
  const p = grip.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 1 - Math.max(0, p.getZ(i)) * 0.42;
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  grip.translate(0, 0, 0.08);
  grip.computeVertexNormals();
  const skirt = new THREE.LatheGeometry(
    [[0, 0], [0.225, 0], [0.228, 0.035], [0.2, 0.075], [0.17, 0.09], [0, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 40,
  ).rotateX(Math.PI / 2);
  knobBody = boxUV(merge([grip, skirt]), 1.3);
  knobMark = merge([
    block(0.022, 0.125, 0.012, 0.004).translate(0, 0.075, 0.352),
    block(0.022, 0.02, 0.05, 0.004).translate(0, 0.148, 0.325),
  ]);
  return { body: knobBody, mark: knobMark };
};

export const createKnob = (id: ParamId, m: Materials, scale = 1): Control => {
  const { body, mark } = knobGeometry();
  const object = new THREE.Group();
  object.add(mesh(body, m.knob), mesh(mark, m.mark));
  object.scale.setScalar(scale);
  object.name = id;
  return tag({ id, object, travel: 190, set: (t) => { object.rotation.z = THREE.MathUtils.degToRad(135 - 270 * t); } });
};

export const createFader = (id: ParamId, m: Materials, length: number): Control => {
  const object = new THREE.Group();
  object.name = id;
  const cap = new THREE.Group();
  const body = boxUV(merge([
    block(0.29, 0.135, 0.1, 0.03, 3).translate(0, 0, 0.11),
    block(0.25, 0.05, 0.06, 0.02, 2).translate(0, 0, 0.165),
    block(0.05, 0.09, 0.1, 0.01).translate(0, 0, 0.04),
  ]), 1.6);
  cap.add(mesh(body, m.knob), mesh(block(0.255, 0.014, 0.012, 0.004).translate(0, 0, 0.193), m.mark));
  // Zona de agarre generosa: el dedo no es un píxel.
  const grab = new THREE.Mesh(new THREE.BoxGeometry(0.46, length + 0.3, 0.2), HIDDEN);
  grab.position.set(0, length / 2, 0.1);
  object.add(cap, grab);
  return tag({ id, object, travel: 90 + length * 60, set: (t) => { cap.position.y = length * t; } });
};

/** Invisible pero alcanzable por el raycaster. */
export const HIDDEN = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });

/** Rueda de hueso: una vértebra que asoma por la ranura. El eje va en x. */
export const createWheel = (id: ParamId, m: Materials, radius: number, width: number, seed: number): Control => {
  const object = new THREE.Group();
  object.name = id;
  const shape = new THREE.Shape();
  const steps = 180;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ledge = Math.pow(0.5 + 0.5 * Math.cos(a * 9 + seed), 6) * 0.075;
    const r = radius * (0.965 + ledge + 0.02 * Math.sin(a * 4 + seed * 2));
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const bevel = width * 0.22;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 5 });
  geo.translate(0, 0, -(width / 2 - bevel)).rotateY(Math.PI / 2);
  const bone = tint(boxUV(geo, 0.62, seed * 0.3), (p, c) => {
    const d = Math.hypot(p.y, p.z) / radius;
    const k = 0.35 + 0.65 * smoothstep(0.72, 0.98, d);
    const groove = 1 - 0.35 * Math.pow(0.5 - 0.5 * Math.cos(Math.atan2(p.z, p.y) * 9), 4);
    c.setRGB(k * groove, k * groove * 0.95, k * groove * 0.86);
  });
  const wheel = mesh(bone, m.ivory);
  object.add(wheel);
  return tag({ id, object, travel: 170, set: (t) => { wheel.rotation.x = (0.5 - t) * 1.5; } });
};

export const createToggle = (id: ParamId, m: Materials, scale = 1): Control => {
  const object = new THREE.Group();
  object.name = id;
  object.scale.setScalar(scale);
  const nut = new THREE.CylinderGeometry(0.1, 0.115, 0.05, 6).translate(0, 0.02, 0);
  const collar = new THREE.CylinderGeometry(0.06, 0.07, 0.1, 16).translate(0, 0.07, 0);
  object.add(mesh(boxUV(merge([nut, collar]), 1), m.iron));
  const lever = mesh(boxUV(new THREE.CapsuleGeometry(0.036, 0.2, 4, 12).translate(0, 0.17, 0), 1), m.iron);
  lever.position.y = 0.08;
  const grab = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4).translate(0, 0.2, 0), HIDDEN);
  object.add(lever, grab);
  return tag({ id, object, travel: 0, set: (t) => { lever.rotation.x = 0.5 - t; } });
};

/** Palanca de octava: mango de ébano que se inclina arriba y abajo. */
export const createLever = (id: ParamId, m: Materials): Control => {
  const object = new THREE.Group();
  object.name = id;
  const base = new THREE.CylinderGeometry(0.17, 0.2, 0.06, 28).translate(0, 0.02, 0);
  object.add(mesh(boxUV(base, 1), m.iron));
  const stick = new THREE.Group();
  const profile = [[0, 0], [0.05, 0], [0.05, 0.12], [0.095, 0.16], [0.115, 0.24], [0.12, 0.5], [0.1, 0.57], [0.05, 0.6], [0, 0.6]];
  const grip = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 28);
  stick.add(mesh(boxUV(grip, 1.2), m.ebony));
  const grab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.5).translate(0, 0.35, 0), HIDDEN);
  object.add(stick, grab);
  return tag({ id, object, travel: 160, set: (t) => { stick.rotation.x = (0.5 - t) * 0.9; } });
};

/** Ranura oscura con borde gastado para las ruedas. */
export const slot = (w: number, h: number, m: Materials) => {
  const shape = roundedPath(new THREE.Shape(), [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], 0.05);
  return mesh(supple(new THREE.ShapeGeometry(shape), 0.14), m.slot);
};

/** La boca del estómago: colmillos en corro que se abren como una flor. */
export interface Maw { object: THREE.Group; open: (t: number) => void }

export const createMaw = (m: Materials): Maw => {
  const object = new THREE.Group();
  object.name = 'maw';
  const throat = mesh(new THREE.CircleGeometry(0.2, 28), m.slot);
  throat.position.z = 0.012;
  object.add(throat);
  const profile = [[0.052, 0], [0.05, 0.05], [0.036, 0.12], [0.016, 0.185], [0, 0.205]];
  const fang = tint(boxUV(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 14), 1.4), (p, c) => {
    const k = 0.62 + 0.38 * smoothstep(0, 0.12, p.y);
    c.setRGB(k, k * 0.93, k * 0.82);
  });
  const count = 7;
  const hinges = Array.from({ length: count }, (_, i) => {
    const around = new THREE.Group(), hinge = new THREE.Group();
    around.rotation.z = (i / count) * Math.PI * 2;
    hinge.position.set(0, -0.2, 0.06);
    const tooth = mesh(fang, m.fang);
    tooth.scale.setScalar(i % 2 ? 0.88 : 1);
    hinge.add(tooth);
    around.add(hinge);
    object.add(around);
    return hinge;
  });
  const grab = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.24).translate(0, 0, 0.1), HIDDEN);
  object.add(grab);
  object.traverse((o) => { o.userData.maw = true; });
  // Cerrada, las puntas se juntan en el centro; abierta, miran al techo y un poco hacia fuera.
  return { object, open: (t) => { hinges.forEach((h, i) => { h.rotation.x = 0.3 + (1.25 + (i % 2) * 0.14) * t; }); } };
};

export interface PresetButton { index: number; object: THREE.Group; cap: THREE.Object3D; press: number }

/** Botón de hueso gastado dentro de un aro de hierro. */
export const createPresetButton = (index: number, m: Materials): PresetButton => {
  const object = new THREE.Group();
  object.name = `preset-${index}`;
  const r = 0.15;
  const collar = new THREE.TorusGeometry(r + 0.025, 0.035, 12, 32).translate(0, 0, 0.02);
  const profile = [[r, -0.1], [r, 0.06], [r * 0.95, 0.1], [r * 0.8, 0.128], [r * 0.45, 0.122], [0, 0.13]];
  const dome = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32).rotateX(Math.PI / 2);
  const cap = new THREE.Group();
  cap.add(mesh(tint(boxUV(dome, 1.4, index * 0.4), (p, c) => {
    const k = 1 - 0.45 * smoothstep(0.4, 0, Math.hypot(p.x, p.y) / r) * 0.6 - 0.35 * smoothstep(0.85, 1, Math.hypot(p.x, p.y) / r);
    c.setRGB(k, k * 0.95, k * 0.86);
  }), m.ivory));
  const grab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.38, 0.2).translate(0.32, 0, 0.08), HIDDEN);
  object.add(mesh(boxUV(collar, 1.4), m.iron), cap, grab);
  const rig: PresetButton = { index, object, cap, press: 0 };
  object.traverse((o) => { o.userData.preset = rig; });
  return rig;
};

