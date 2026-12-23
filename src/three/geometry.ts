import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type P2 = [number, number];

/** UV por proyección de caja: la textura mantiene su escala en cualquier pieza. */
export const boxUV = (source: THREE.BufferGeometry, scale: number, du = 0, dv = 0) => {
  const geo = source.index ? source.toNonIndexed() : source;
  const p = geo.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((q, k) => {
      const [u, v] = ax > ay && ax > az ? [q.z, q.y] : ay > az ? [q.x, q.z] : [q.x, q.y];
      uv.set([u * scale + du, v * scale * 2 + dv], (i + k) * 2);
    });
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
};

export const block = (w: number, h: number, d: number, r = 0.04, segments = 2) =>
  new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

export const merge = (parts: THREE.BufferGeometry[]) => {
  const plain = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(out.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) out.deleteAttribute(name);
    }
    return out;
  });
  return mergeGeometries(plain, false)!;
};

/** Parte los triángulos largos: sin vértices en medio, una tabla no se puede doblar. */
export const supple = (geo: THREE.BufferGeometry, edge = 0.42) => new TessellateModifier(edge, 24).modify(geo);

/** Se queda con la franja de un contorno convexo entre dos alturas. */
export const band = (pts: P2[], lo: number, hi: number): P2[] => {
  const cut = (list: P2[], at: number, keep: (y: number) => boolean) => list.flatMap((p, i): P2[] => {
    const q = list[(i + 1) % list.length];
    const cross: P2 = [p[0] + ((q[0] - p[0]) * (at - p[1])) / (q[1] - p[1] || 1), at];
    if (keep(p[1])) return keep(q[1]) ? [p] : [p, cross];
    return keep(q[1]) ? [cross] : [];
  });
  return cut(cut(pts, lo, (y) => y >= lo), hi, (y) => y <= hi);
};

/** Desplaza un contorno cerrado (antihorario) hacia afuera (d > 0) o adentro (d < 0). */
export const offset = (pts: P2[], d: number): P2[] =>
  pts.map((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length], next = pts[(i + 1) % pts.length];
    const e1 = norm(p[0] - prev[0], p[1] - prev[1]), e2 = norm(next[0] - p[0], next[1] - p[1]);
    const n1: P2 = [e1[1], -e1[0]], n2: P2 = [e2[1], -e2[0]];
    const k = d / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
  });
const norm = (x: number, y: number): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** Contorno con las esquinas redondeadas. */
export const roundedPath = <T extends THREE.Path>(path: T, pts: P2[], radius: number): T => {
  pts.forEach((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length], next = pts[(i + 1) % pts.length];
    const l1 = Math.hypot(prev[0] - p[0], prev[1] - p[1]), l2 = Math.hypot(next[0] - p[0], next[1] - p[1]);
    const r1 = Math.min(radius, l1 * 0.45) / l1, r2 = Math.min(radius, l2 * 0.45) / l2;
    const a: P2 = [p[0] + (prev[0] - p[0]) * r1, p[1] + (prev[1] - p[1]) * r1];
    const b: P2 = [p[0] + (next[0] - p[0]) * r2, p[1] + (next[1] - p[1]) * r2];
    if (i === 0) path.moveTo(...a); else path.lineTo(...a);
    path.quadraticCurveTo(...p, ...b);
  });
  path.closePath();
  return path;
};

/** Extruye un perfil (z, y) a lo ancho del sinte, centrado en x. */
export const extrudeAcross = (shape: THREE.Shape, width: number, x: number, bevel = 0.04) => {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8,
  });
  geo.translate(0, 0, -(width / 2 - bevel));
  geo.rotateY(-Math.PI / 2);
  geo.translate(x, 0, 0);
  return geo;
};

/** Puntadas a lo largo de una línea 3D. */
export const stitches = (line: THREE.Vector3[], spacing = 0.15, radius = 0.013) => {
  const curve = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < line.length; i++) curve.add(new THREE.LineCurve3(line[i - 1], line[i]));
  const count = Math.floor(curve.getLength() / spacing);
  const up = new THREE.Vector3(0, 1, 0);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const g = new THREE.CapsuleGeometry(radius, spacing * 0.5, 2, 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, curve.getTangentAt(t)));
    g.translate(...curve.getPointAt(t).toArray());
    parts.push(g);
  }
  return parts;
};

/** Colorea una geometría entera; sirve para materiales con vertexColors. */
export const tint = (geo: THREE.BufferGeometry, fn: (p: THREE.Vector3, out: THREE.Color) => void) => {
  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.setRGB(1, 1, 1);
    fn(v.fromBufferAttribute(p, i), c);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
};

export const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, name = '') => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  m.name = name;
  return m;
};
