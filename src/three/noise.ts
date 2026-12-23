// Ruido procedural determinista: con la misma semilla, el mismo monstruo.

export const makeRng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const hash = (x: number, y: number, z: number, seed: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

const wrap = (n: number, period: number) => (period > 0 ? ((n % period) + period) % period : n);
const fade = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (a: number, b: number, x: number) => fade(clamp((x - a) / (b - a)));

/** Ruido de valor 2D en [0,1]. Con `px`/`py` > 0 la textura repite sin costura. */
export const noise2 = (x: number, y: number, seed = 0, px = 0, py = 0) => {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = fade(x - x0), fy = fade(y - y0);
  const xa = wrap(x0, px), xb = wrap(x0 + 1, px), ya = wrap(y0, py), yb = wrap(y0 + 1, py);
  return lerp(
    lerp(hash(xa, ya, 0, seed), hash(xb, ya, 0, seed), fx),
    lerp(hash(xa, yb, 0, seed), hash(xb, yb, 0, seed), fx),
    fy,
  );
};

export const fbm2 = (x: number, y: number, octaves: number, seed = 0, px = 0, py = 0) => {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, seed + i * 17, px, py);
    norm += amp;
    amp *= 0.5;
    x *= 2; y *= 2; px *= 2; py *= 2;
  }
  return sum / norm;
};

export const noise3 = (x: number, y: number, z: number, seed = 0) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = fade(x - x0), fy = fade(y - y0), fz = fade(z - z0);
  const plane = (zz: number) =>
    lerp(
      lerp(hash(x0, y0, zz, seed), hash(x0 + 1, y0, zz, seed), fx),
      lerp(hash(x0, y0 + 1, zz, seed), hash(x0 + 1, y0 + 1, zz, seed), fx),
      fy,
    );
  return lerp(plane(z0), plane(z0 + 1), fz);
};

/** Distancias a los dos puntos de celda más cercanos (Worley): poros y grano de cuero. */
export const worley2 = (x: number, y: number, seed = 0, px = 0, py = 0): [number, number] => {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(x0 + i, px), cy = wrap(y0 + j, py);
      const dx = x0 + i + hash(cx, cy, 1, seed) - x;
      const dy = y0 + j + hash(cx, cy, 2, seed) - y;
      const d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  }
  return [Math.sqrt(f1), Math.sqrt(f2)];
};
