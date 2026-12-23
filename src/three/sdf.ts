import * as THREE from 'three';
import { clamp } from './noise';

// La carne del mimic se define como un campo de distancia (SDF) y se convierte
// en malla con "surface nets". Así las encías se funden alrededor de cada diente.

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

export interface MeshOptions {
  min: [number, number, number];
  max: [number, number, number];
  cell: number;
  /** Escribe el color del vértice. `ao` va de 0 (hendidura) a 1 (expuesto). */
  color?: (out: THREE.Color, x: number, y: number, z: number, ao: number, ny: number) => void;
  uvScale?: number;
}

const BLOCK = 4;

export const meshSDF = (f: SDF, { min, max, cell, color, uvScale = 1 }: MeshOptions) => {
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const grid = new Float32Array(nx * ny * nz);

  // Se salta los bloques lejanos a la superficie: ahí basta una sola muestra.
  const reach = cell * BLOCK * Math.sqrt(3) * 0.5 * 1.6;
  for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
    const half = ((BLOCK - 1) / 2) * cell;
    const mid = f(min[0] + i * cell + half, min[1] + j * cell + half, min[2] + k * cell + half);
    const far = Math.abs(mid) > reach;
    for (let c = k; c < Math.min(k + BLOCK, nz); c++) for (let b = j; b < Math.min(j + BLOCK, ny); b++) for (let a = i; a < Math.min(i + BLOCK, nx); a++) {
      grid[at(a, b, c)] = far ? mid : f(min[0] + a * cell, min[1] + b * cell, min[2] + c * cell);
    }
  }

  const index = new Int32Array(nx * ny * nz).fill(-1);
  const pos: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      const va = grid[at(i + ax, j + ay, k + az)], vb = grid[at(i + bx, j + by, k + bz)];
      if (va < 0 === vb < 0) return;
      const t = va / (va - vb);
      sx += ax + (bx - ax) * t; sy += ay + (by - ay) * t; sz += az + (bz - az) * t; n++;
    };
    edge(0,0,0,1,0,0); edge(0,1,0,1,1,0); edge(0,0,1,1,0,1); edge(0,1,1,1,1,1);
    edge(0,0,0,0,1,0); edge(1,0,0,1,1,0); edge(0,0,1,0,1,1); edge(1,0,1,1,1,1);
    edge(0,0,0,0,0,1); edge(1,0,0,1,0,1); edge(0,1,0,0,1,1); edge(1,1,0,1,1,1);
    if (!n) continue;
    index[at(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
  }

  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = grid[at(i, j, k)] < 0;
    if (v !== grid[at(i + 1, j, k)] < 0) quad(index[at(i,j-1,k-1)], index[at(i,j,k-1)], index[at(i,j,k)], index[at(i,j-1,k)], !v);
    if (v !== grid[at(i, j + 1, k)] < 0) quad(index[at(i-1,j,k-1)], index[at(i-1,j,k)], index[at(i,j,k)], index[at(i,j,k-1)], !v);
    if (v !== grid[at(i, j, k + 1)] < 0) quad(index[at(i-1,j-1,k)], index[at(i,j-1,k)], index[at(i,j,k)], index[at(i-1,j,k)], !v);
  }

  const count = pos.length / 3;
  const normal = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const tint = new THREE.Color();
  const e = cell * 0.6;
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let gx = f(x + e, y, z) - f(x - e, y, z);
    let gy = f(x, y + e, z) - f(x, y - e, z);
    let gz = f(x, y, z + e) - f(x, y, z - e);
    const len = Math.hypot(gx, gy, gz) || 1;
    gx /= len; gy /= len; gz /= len;
    normal.set([gx, gy, gz], i * 3);
    // Oclusión: si al alejarnos de la piel la distancia crece poco, estamos en un pliegue.
    let ao = 0;
    for (const h of [0.05, 0.13, 0.28]) ao += clamp(f(x + gx * h, y + gy * h, z + gz * h) / h);
    ao /= 3;
    tint.setRGB(ao, ao, ao);
    color?.(tint, x, y, z, ao, gy);
    colors.set([tint.r, tint.g, tint.b], i * 3);
    uv.set([x * uvScale, (y - z) * uvScale], i * 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(tris);
  return geo;
};
