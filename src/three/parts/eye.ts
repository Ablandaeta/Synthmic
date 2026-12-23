import * as THREE from 'three';
import { mesh } from '../geometry';
import { clamp, fbm2, lerp, noise2, smoothstep } from '../noise';
import type { Materials } from '../materials';
import type { EyeSpec } from './skin';

const IRIS = 0.7; // radio del iris respecto al de la bola
/** La córnea sobresale un poco: es lo que hace que la mirada tenga volumen. */
const cornea = (d: number) => 1 + 0.045 * Math.max(0, 1 - (d / IRIS) ** 2);

/** Iris de reptil proyectado de frente: el centro de la textura mira al jugador. */
const paintIris = () => {
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x / size - 0.5) * 2, dy = (y / size - 0.5) * 2;
    const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const t = d / IRIS;
    const turn = (a / Math.PI + 1) / 2;
    // Fibras finas que nacen en la pupila y se abren, con grietas oscuras entre ellas.
    const fiber = fbm2(turn * 72, d * 3.4, 3, 9, 72, 0), strand = fbm2(turn * 26, d * 7, 3, 21, 26, 0);
    const crypt = smoothstep(0.56, 0.72, strand) * smoothstep(0.3, 0.55, t) * (1 - smoothstep(0.82, 0.95, t));
    let r = lerp(226, 104, clamp(t * 1.02)), g = lerp(214, 146, clamp(t * 1.02)), b = lerp(56, 26, clamp(t));
    const k = 0.5 + fiber * 0.95 - crypt * 0.42;
    r *= k; g *= k; b *= k;
    // Corona dorada y dentada alrededor de la pupila.
    const ragged = 0.42 + (noise2(turn * 34, 3, 5, 34) - 0.5) * 0.16;
    const gold = (1 - smoothstep(ragged - 0.05, ragged + 0.07, t)) * 0.75;
    r = lerp(r, 246 * (0.62 + fiber * 0.6), gold); g = lerp(g, 178 * (0.55 + fiber * 0.7), gold); b = lerp(b, 38, gold);
    // Anillo oscuro donde el iris se hunde en el blanco.
    const limbal = smoothstep(0.74, 0.98, t);
    r = lerp(r, 20, limbal); g = lerp(g, 27, limbal); b = lerp(b, 10, limbal);
    const white = smoothstep(0.985, 1.05, t);
    if (white > 0) {
      const vein = smoothstep(0.88, 1, 1 - Math.abs(noise2(a * 7 + fbm2(dx * 6, dy * 6, 3, 3) * 3, d * 5, 6) * 2 - 1));
      const far = smoothstep(1.0, 1.42, t);
      r = lerp(r, lerp(lerp(226, 188, far), 168, vein * 0.8), white);
      g = lerp(g, lerp(lerp(206, 122, far), 52, vein * 0.8), white);
      b = lerp(b, lerp(lerp(158, 92, far), 40, vein * 0.8), white);
    }
    const p = (y * size + x) * 4;
    img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

/** Pupila vertical: un parche sobre la córnea cuyo ancho cambia con la luz y con el humor. */
const slitGeometry = (radius: number) => {
  const pos: number[] = [0, 0, radius * cornea(0)], index: number[] = [];
  const rings = 8, sides = 40, h = 0.6;
  for (let i = 1; i <= rings; i++) for (let j = 0; j < sides; j++) {
    const a = (j / sides) * Math.PI * 2, k = i / rings;
    const y = Math.sin(a) * h * k, x = Math.cos(a) * Math.pow(Math.abs(Math.cos(a)), 0.35) * 0.3 * k;
    const s = cornea(Math.hypot(x, y)) * radius;
    pos.push(x * s, y * s, Math.sqrt(Math.max(0, 1 - x * x - y * y)) * s);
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

const ACROSS = 34, DOWN = 15, ROLL = 5; // las últimas filas envuelven el borde
/** Donde se juntan los dos párpados, bajo el centro del ojo: el de arriba hace casi todo el camino. */
const SEAM = -0.34;

/**
 * Un párpado de cera: una lámina sobre la bola que va del pliegue al borde. El borde
 * es grueso y húmedo, y al recogerse la piel sobrante se amontona en arrugas.
 */
const createLid = (e: EyeSpec, material: THREE.Material, upper: boolean) => {
  const way = upper ? 1 : -1, row = ACROSS + 1;
  const position = new Float32Array((DOWN + 1) * row * 3), color = new Float32Array(position.length);
  const uv = new Float32Array((DOWN + 1) * row * 2);
  const index: number[] = [];
  const tint = new THREE.Color(), dark = new THREE.Color('#8d463f'), skin = new THREE.Color('#d2938a'), wet = new THREE.Color('#e88f8a');
  for (let i = 0; i <= DOWN; i++) for (let j = 0; j <= ACROSS; j++) {
    const k = i * row + j, t = clamp(i / (DOWN - ROLL)), edge = clamp((i - (DOWN - ROLL)) / ROLL);
    tint.copy(dark).lerp(skin, smoothstep(0, 0.45, t)).lerp(wet, smoothstep(0.1, 0.5, edge)).lerp(dark, smoothstep(0.6, 1, edge));
    // Manchas, como el resto de la carne.
    tint.multiplyScalar(0.86 + 0.24 * noise2(j * 0.5, i * 0.7, upper ? 3 : 8));
    color.set([tint.r, tint.g, tint.b], k * 3);
    uv.set([(j / ACROSS) * 0.6, (i / DOWN) * 0.35 + (upper ? 0 : 0.5)], k * 2);
    if (i < DOWN && j < ACROSS) {
      const b = k + row;
      if (upper) index.push(k, b, k + 1, b, b + 1, k + 1); else index.push(k, k + 1, b, b, k + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);

  const a = e.width * 1.1, h = e.height * 1.12;
  const circle = (a * a + h * h) / (2 * h), shift = circle - h;
  const arc = (x: number) => (Math.sqrt(circle * circle - x * x) - shift) / h; // 1 en el centro, 0 en las comisuras
  // El de arriba monta sobre el de abajo.
  const shell = e.radius * (upper ? 1.085 : 1.07), rim = e.radius * 0.062;

  /** `open` 0 cerrado, 1 abierto. `slant`: el borde cae hacia el lado de adentro, como un ceño. */
  const shape = (open: number, slant: number) => {
    const at = lerp(SEAM, upper ? 1 : -1, open) * h;
    const spare = clamp(open);
    for (let j = 0; j <= ACROSS; j++) {
      const u = (j / ACROSS) * 2 - 1, x = u * a, k = arc(x);
      const fold = 1 - Math.abs(u) ** 3;
      // A medio cerrar el borde queda casi recto: la mirada de quien no se cree nada.
      const flat = Math.pow(Math.max(0, k), lerp(1, 0.55, 4 * clamp(open) * (1 - clamp(open))));
      const margin = at * flat + slant * u * h * fold * (upper ? 1 : 0.3);
      const crease = way * h * 1.42 * Math.pow(Math.max(0, k), 0.8) + way * 0.012;
      for (let i = 0; i <= DOWN; i++) {
        const t = Math.min(1, i / (DOWN - ROLL)), turn = (Math.max(0, i - (DOWN - ROLL)) / ROLL) * Math.PI * 0.62;
        let y = lerp(crease, margin, t), r = shell;
        // Bulto que sigue a la bola, y arrugas que solo salen cuando sobra piel.
        r += e.radius * fold * (0.03 * smoothstep(0.4, 1, t) + spare * 0.05 * (1 - t) * (0.5 + 0.5 * Math.sin(t * 15 + u * 1.3)));
        if (i > DOWN - ROLL) {
          y -= way * rim * 0.75 * Math.sin(turn);
          r -= rim * (1 - Math.cos(turn)) * 1.2;
        }
        position.set([x, y, Math.sqrt(Math.max(1e-4, r * r - x * x - y * y))], (i * row + j) * 3);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  const object = mesh(geo, material, 'lid');
  object.frustumCulled = false;
  return { object, shape };
};

export interface EyeRig {
  x: number;
  group: THREE.Group;
  ball: THREE.Group;
  /** Párpado de arriba y de abajo (0 cerrado, 1 abierto) y ceño (-1..1). */
  lids: (upper: number, lower: number, slant: number) => void;
  /** 0 rendija, 1 redonda. */
  dilate: (t: number) => void;
  /** 1: fuera. 0: hundido detrás de la madera. */
  emerge: (t: number) => void;
  /** Gira la bola; el brillo casi no se mueve, porque la vela no se mueve. */
  aim: (yaw: number, pitch: number) => void;
  tint: (color: THREE.Color) => void;
}

/** El reflejo de la vela: dos toques de blanco, como los daría un pincel. */
const glint = (radius: number, size: number, yaw: number, pitch: number, stretch: number) => {
  const geo = new THREE.CircleGeometry(size * radius, 24).scale(1, stretch, 1);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(radius * radius - p.getX(i) ** 2 - p.getY(i) ** 2));
  return geo.rotateZ(0.35).rotateX(-pitch).rotateY(yaw);
};

export const createEyes = (specs: EyeSpec[], m: Materials): EyeRig[] => {
  const iris = paintIris();
  const ballMat = new THREE.MeshPhysicalMaterial({
    map: iris, emissiveMap: iris, emissive: '#ffffff', emissiveIntensity: 0.26, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: '#020201', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const shine = new THREE.MeshBasicMaterial({ color: '#fff6e2' });
  const lidMat = new THREE.MeshPhysicalMaterial({
    normalMap: m.flesh.normalMap, roughnessMap: m.flesh.roughnessMap, normalScale: new THREE.Vector2(0.35, 0.35), vertexColors: true,
    roughness: 0.62, clearcoat: 0.75, clearcoatRoughness: 0.24, emissive: '#5c1d18', emissiveIntensity: 0.16, side: THREE.DoubleSide,
  });

  return specs.map((e) => {
    const group = new THREE.Group();
    group.position.set(e.x, e.y, e.z);
    const geo = new THREE.SphereGeometry(e.radius, 56, 40);
    const p = geo.getAttribute('position'), uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / e.radius, y = p.getY(i) / e.radius;
      uv.setXY(i, 0.5 + x / 2, 0.5 + y / 2);
      if (p.getZ(i) > 0) { const s = cornea(Math.hypot(x, y)); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
    }
    geo.computeVertexNormals();
    const ball = new THREE.Group();
    const pupil = new THREE.Mesh(slitGeometry(e.radius * 1.003), pupilMat);
    ball.add(mesh(geo, ballMat, 'eyeball'), pupil);

    const sparks = new THREE.Group();
    for (const g of [glint(e.radius * 1.05, 0.13, -0.3, 0.26, 1.25), glint(e.radius * 1.045, 0.055, 0.27, -0.2, 1)]) {
      const spark = new THREE.Mesh(g, shine);
      spark.name = 'glint';
      sparks.add(spark);
    }

    const top = createLid(e, lidMat, true), bottom = createLid(e, lidMat, false);
    group.add(ball, sparks, top.object, bottom.object);
    const rig: EyeRig = {
      x: e.x, group, ball,
      lids: (upper, lower, slant) => { top.shape(clamp(upper, 0, 1.25), slant); bottom.shape(clamp(lower, 0, 1.2), slant); },
      dilate: (t) => { pupil.scale.x = lerp(0.34, 1.7, clamp(t)); },
      emerge: (t) => { group.position.z = e.z - (1 - t) * (e.radius * 1.1 + e.z); group.visible = t > 0.02; },
      aim: (yaw, pitch) => {
        ball.rotation.set(-pitch, yaw, 0, 'YXZ');
        sparks.rotation.set(-pitch * 0.25, yaw * 0.25, 0, 'YXZ');
      },
      tint: (color) => { ballMat.color.copy(color); ballMat.emissive.copy(color); },
    };
    rig.lids(1, 1, 0);
    rig.dilate(0.25);
    return rig;
  });
};
