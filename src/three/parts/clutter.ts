import * as THREE from 'three';
import { block, boxUV, merge, mesh, tint } from '../geometry';
import { clamp, lerp, makeRng, noise3, smoothstep } from '../noise';
import { capsule, ellipsoid, meshSDF, smax, smin, type SDF } from '../sdf';
import type { Materials } from '../materials';

// Lo que dejaron los aventureros anteriores. Todo en arcilla, como el mimic.

type RGB = [number, number, number];

/** Pinta con aguada: color base en lo expuesto y oscuro en los huecos. */
const wash = (light: RGB, dark: RGB, seed = 0) => (out: THREE.Color, x: number, y: number, z: number, ao: number) => {
  const k = smoothstep(0.2, 0.95, ao) * (0.82 + 0.18 * noise3(x * 4, y * 4, z * 4, seed));
  out.setRGB(...([0, 1, 2].map((i) => lerp(dark[i], light[i], k) / 255) as RGB), THREE.SRGBColorSpace);
};
const flat = (geo: THREE.BufferGeometry, [r, g, b]: RGB) => tint(geo, (_, c) => c.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace));

export interface Flame { object: THREE.Group; seed: number }

const glowTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,196,110,.75)'); g.addColorStop(0.25, 'rgba(255,160,70,.28)'); g.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
};

/** Vela con chorretones de cera. El pabilo queda en y = alto. */
const candleWax = (height: number, radius: number, seed: number) => {
  const rng = makeRng(seed);
  const drips = Array.from({ length: 7 }, () => ({ a: rng() * 6.283, l: height * (0.25 + rng() * 0.6), r: 0.045 + rng() * 0.05 }));
  const body: SDF = (x, y, z) => {
    const ring = Math.hypot(x, z);
    let d = smax(ring - radius * (1 + 0.05 * Math.sin(y * 5 + seed)), Math.abs(y - height / 2) - height / 2, 0.07);
    d = smax(d, -(Math.hypot(x, y - height - radius * 0.5, z) - radius * 0.92), 0.05);
    for (const q of drips) {
      const cx = Math.cos(q.a) * radius, cz = Math.sin(q.a) * radius;
      d = smin(d, capsule(x, y, z, cx, height - 0.05, cz, cx * 1.06, height - q.l, cz * 1.06, q.r * 0.7, q.r), 0.05);
    }
    return smin(d, ellipsoid(x, y, z, 0, 0, 0, radius * 1.55, 0.09, radius * 1.5), 0.12);
  };
  const s = radius * 1.8;
  return meshSDF(body, { min: [-s, 0, -s], max: [s, height + 0.12, s], cell: 0.05, color: wash([244, 226, 184], [150, 104, 62], seed) });
};

/** Calavera de cera, con las cuencas pintadas de oscuro. */
const skull = () => {
  const f: SDF = (x, y, z) => {
    const ax = Math.abs(x);
    let d = ellipsoid(x, y, z, 0, 0.95, -0.12, 0.62, 0.6, 0.74);
    d = smin(d, ellipsoid(x, y, z, 0, 0.5, 0.34, 0.4, 0.34, 0.34), 0.22);
    d = smin(d, ellipsoid(ax, y, z, 0.42, 0.62, 0.28, 0.17, 0.12, 0.26), 0.14); // pómulos
    d = smin(d, capsule(ax, y, z, 0.36, 0.42, 0.02, 0.17, 0.12, 0.42, 0.11, 0.14), 0.1); // mandíbula
    d = smax(d, -ellipsoid(ax, y, z, 0.24, 0.78, 0.6, 0.18, 0.17, 0.24), 0.07);
    d = smax(d, -capsule(x, y, z, 0, 0.6, 0.66, 0, 0.5, 0.7, 0.045, 0.085), 0.05);
    // Dientes: surcos verticales sobre una franja.
    const row = smoothstep(0.13, 0.05, Math.abs(y - 0.3)) * smoothstep(0.3, 0.22, ax) * smoothstep(0.3, 0.5, z);
    d += row * (0.035 * Math.pow(Math.abs(Math.sin(x * 26)), 6) + 0.05 * smoothstep(0.03, 0.0, Math.abs(y - 0.28)));
    return d + (noise3(x * 5, y * 5, z * 5, 3) - 0.5) * 0.03;
  };
  return meshSDF(f, { min: [-0.8, 0, -1], max: [0.8, 1.65, 0.85], cell: 0.045, color: wash([232, 214, 172], [66, 42, 27], 5) });
};

const lathe = (points: [number, number][], segments = 40) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);

const book = (w: number, h: number, d: number, color: RGB) => {
  const cover: THREE.BufferGeometry[] = [
    block(w, 0.09, d, 0.035, 3).translate(0, 0.045, 0), block(w, 0.09, d, 0.035, 3).translate(0, h - 0.045, 0),
    new THREE.CylinderGeometry(h / 2, h / 2, d, 20, 1, false, Math.PI, Math.PI).rotateX(Math.PI / 2).scale(0.45, 1, 1).translate(-w / 2, h / 2, 0),
  ];
  for (const z of [-0.32, 0, 0.32]) cover.push(new THREE.TorusGeometry(h / 2, 0.035, 8, 20, Math.PI).rotateZ(Math.PI / 2).scale(0.5, 1, 1).translate(-w / 2, h / 2, z * d));
  const pages = block(w - 0.12, h - 0.14, d - 0.16, 0.02).translate(0.01, h / 2, 0);
  const lines = tint(pages, (p, c) => c.setRGB(0.84, 0.75, 0.56, THREE.SRGBColorSpace).multiplyScalar(0.82 + 0.18 * Math.abs(Math.sin(p.y * 40))));
  return merge([flat(merge(cover), color), lines]);
};

const paintMap = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(512, 360, 120, 512, 360, 640);
  g.addColorStop(0, '#e9d3a2'); g.addColorStop(0.75, '#cfae74'); g.addColorStop(1, '#8a6437');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 720);
  ctx.strokeStyle = '#4a2a17'; ctx.fillStyle = '#4a2a17';
  ctx.lineWidth = 9; ctx.lineJoin = ctx.lineCap = 'round';
  const rooms = [[90, 90, 190, 150], [400, 70, 250, 130], [760, 110, 170, 200], [130, 400, 230, 210], [500, 330, 200, 160], [760, 450, 190, 180]];
  for (const [x, y, w, h] of rooms) {
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = 0.12; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  }
  ctx.lineWidth = 6;
  for (const [a, b, c, d] of [[280, 160, 400, 140], [650, 130, 760, 170], [230, 240, 240, 400], [360, 500, 500, 420], [600, 200, 600, 330], [700, 420, 780, 460]]) {
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke();
  }
  // El camino hasta el cofre. El cofre es el mimic.
  ctx.setLineDash([16, 18]); ctx.strokeStyle = '#9c2f22'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(180, 170); ctx.bezierCurveTo(320, 60, 520, 150, 590, 250); ctx.bezierCurveTo(640, 420, 760, 480, 850, 540); ctx.stroke();
  ctx.setLineDash([]); ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(822, 512); ctx.lineTo(880, 572); ctx.moveTo(880, 512); ctx.lineTo(822, 572); ctx.stroke();
  ctx.fillStyle = '#4a2a17'; ctx.font = "600 64px 'Grenze Gotisch Variable', serif";
  ctx.fillText('Treasure, surely', 130, 680);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

/** Mapa extendido con las esquinas que se levantan. */
const parchment = () => {
  const geo = new THREE.PlaneGeometry(5.0, 3.5, 40, 28).rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 2.5, z = p.getZ(i) / 1.75;
    const corner = Math.pow(Math.abs(x * z), 3);
    p.setY(i, 0.03 + corner * 0.55 + 0.025 * Math.sin(x * 5 + z * 3));
    p.setX(i, p.getX(i) * (1 - corner * 0.07) + 0.03 * Math.sin(z * 9));
    p.setZ(i, p.getZ(i) * (1 - corner * 0.08) + 0.03 * Math.sin(x * 11));
  }
  geo.computeVertexNormals();
  return geo;
};

const coins = (m: Materials) => {
  const face = lathe([[0, 0.052], [0.13, 0.052], [0.16, 0.045], [0.185, 0.062], [0.215, 0.055], [0.225, 0.03], [0.215, 0.005], [0, 0]].reverse() as [number, number][], 28);
  const rng = makeRng(12);
  const spots: THREE.Matrix4[] = [];
  const put = (x: number, y: number, z: number, tiltX = 0, tiltZ = 0) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, rng() * 6, tiltZ));
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
  };
  for (const [cx, cz, n] of [[8.35, 6.35, 9], [8.95, 5.75, 5]]) for (let i = 0; i < n; i++) put(cx + (rng() - 0.5) * 0.07, 0.055 * i + 0.01, cz + (rng() - 0.5) * 0.07);
  for (let i = 0; i < 26; i++) {
    const a = rng() * 6.283, r = Math.sqrt(rng()) * 1.35;
    put(8.0 + Math.cos(a) * r * 1.25, 0.012 + (r < 0.8 ? rng() * 0.09 : 0), 6.9 + Math.sin(a) * r * 0.7, (rng() - 0.5) * 0.16, (rng() - 0.5) * 0.16);
  }
  const field = new THREE.InstancedMesh(face, m.gold, spots.length);
  spots.forEach((s, i) => field.setMatrixAt(i, s));
  field.castShadow = field.receiveShadow = true;
  field.name = 'coins';
  return field;
};

export const createClutter = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'clutter';
  const flames: Flame[] = [];
  const glow = glowTexture();
  const place = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0) => { o.position.set(x, y, z); o.rotation.y = turn; group.add(o); return o; };

  const candle = (height: number, radius: number, x: number, y: number, z: number, seed: number) => {
    const object = new THREE.Group();
    object.add(mesh(candleWax(height, radius, seed), m.clay, 'candle'));
    const wick = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.2, 8).translate(0, height - 0.02, 0), m.thread, 'wick');
    const flame = new THREE.Group();
    flame.position.y = height + 0.05;
    const drop = lathe([[0, 0], [0.06, 0.05], [0.085, 0.14], [0.065, 0.27], [0.025, 0.4], [0, 0.48]], 16);
    flame.add(new THREE.Mesh(drop, new THREE.MeshBasicMaterial({ color: '#ffd98c', toneMapped: false })));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.setScalar(2.6);
    halo.position.y = 0.2;
    flame.add(halo);
    object.add(wick, flame);
    flames.push({ object: flame, seed });
    place(object, x, y, z);
  };

  // Izquierda: libros, calavera y velas.
  place(mesh(book(3.0, 0.62, 2.2, [104, 38, 32]), m.clay, 'book'), -10.6, 0, -2.4, 0.22);
  place(mesh(book(2.7, 0.5, 2.0, [54, 74, 58]), m.clay, 'book'), -10.5, 0.62, -2.35, -0.12);
  place(mesh(book(2.4, 0.42, 1.8, [62, 58, 88]), m.clay, 'book'), -10.65, 1.12, -2.4, 0.38);
  place(mesh(skull(), m.clay, 'skull'), -10.55, 1.54, -2.2, 0.75);
  candle(2.5, 0.36, -8.75, 0, -3.6, 4);
  candle(1.35, 0.42, -12.9, 0, -1.6, 9);

  // Derecha: pociones, copa y otra vela.
  const glass = (color: string) => new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.62, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, emissive: color, emissiveIntensity: 0.16 });
  const flask = lathe([[0, 0], [0.55, 0.02], [0.78, 0.22], [0.82, 0.55], [0.62, 0.95], [0.27, 1.22], [0.23, 1.7], [0.32, 1.76], [0.3, 1.86], [0.2, 1.86]]);
  const vial = lathe([[0, 0], [0.4, 0.02], [0.46, 0.12], [0.46, 1.15], [0.36, 1.35], [0.2, 1.45], [0.19, 1.8], [0.27, 1.85], [0.25, 1.94], [0.16, 1.94]]);
  const cork = (y: number) => mesh(boxUV(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 14).translate(0, y, 0), 0.6), m.oak, 'cork');
  for (const [geo, color, x, z, top] of [[flask, '#4f8f3a', 10.4, -2.9, 1.95], [vial, '#a8562a', 11.9, -2.2, 2.02]] as const) {
    const bottle = new THREE.Group();
    bottle.add(mesh(geo, glass(color), 'bottle'), cork(top));
    place(bottle, x, 0, z);
  }
  candle(1.9, 0.38, 9.0, 0, -4.0, 15);
  const cup = lathe([[0, 0], [0.5, 0], [0.52, 0.07], [0.2, 0.17], [0.11, 0.35], [0.16, 0.52], [0.11, 0.66], [0.3, 0.82], [0.52, 1.1], [0.56, 1.5], [0.5, 1.5], [0.44, 1.12], [0, 0.9]], 48);
  place(mesh(boxUV(cup, 0.8), m.gold, 'goblet'), 9.6, 0, 7.1);

  const map = new THREE.MeshStandardMaterial({ map: paintMap(), roughness: 0.85, side: THREE.DoubleSide });
  place(mesh(parchment(), map, 'map'), 5.2, 0, 6.35, -0.2);
  group.add(coins(m));
  return { group, flames };
};

/** Llama viva: se estira, se encoge y se inclina sin repetirse. Devuelve su brillo. */
export const flicker = ({ object, seed }: Flame, time: number) => {
  const a = Math.sin(time * 9.1 + seed) * 0.5 + Math.sin(time * 23.7 + seed * 3) * 0.3 + Math.sin(time * 3.3 + seed * 2) * 0.4;
  object.scale.set(1 - a * 0.05, 1 + a * 0.13, 1 - a * 0.05);
  object.rotation.z = Math.sin(time * 2.7 + seed * 5) * 0.09;
  return clamp(1 + a * 0.09, 0.7, 1.3);
};
