import { clamp } from './noise';

// Formas como campos de distancia: negativo dentro, positivo fuera.

export type SDF = (x: number, y: number, z: number) => number;

/** Unión suave: dos bultos cercanos se fusionan en vez de cruzarse. */
export const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Resta suave: abre un hueco con el borde redondeado. */
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

export const ellipsoid = (
  x: number, y: number, z: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = Math.sqrt(px * px + py * py + pz * pz);
  const qx = px / rx, qy = py / ry, qz = pz / rz;
  const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

export const capsule = (
  x: number, y: number, z: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  ra: number, rb: number,
) => {
  const vx = bx - ax, vy = by - ay, vz = bz - az;
  const t = clamp(((x - ax) * vx + (y - ay) * vy + (z - az) * vz) / (vx * vx + vy * vy + vz * vz));
  return Math.hypot(x - ax - vx * t, y - ay - vy * t, z - az - vz * t) - (ra + (rb - ra) * t);
};
