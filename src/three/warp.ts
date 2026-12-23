import * as THREE from 'three';
import { smoothstep } from './noise';

// El cuerpo del mimic no es rígido: madera, cuero, hierro y carne son una sola masa.
// En vez de animar pieza por pieza, un único campo de deformación mueve TODOS los
// vértices según su posición. Como es continuo, nada se separa: si el labio sube,
// la tabla que lo sostiene se dobla con él.
//
// Aquí no hay olas. Lo que cambia es la silueta: dormido es un mueble de líneas rectas;
// despierto, esas mismas rectas se curvan (`uPose`) y la mitad de arriba se mueve como
// una cabeza (`uHead`). Las esquinas de abajo no se levantan nunca: son sus pies.

export const createWarp = () => ({
  uTime: { value: 0 },
  /** 0: carne escondida. 1: dientes, encías y ojos fuera. */
  uWake: { value: 1 },
  /** Cuánto se curva el mueble. Pasa de 1 al despertar de golpe y luego se asienta. */
  uPose: { value: 1 },
  /** Se estira (+) o se aplasta (−) sin cambiar de volumen. */
  uStretch: { value: 0 },
  /** Respiración, -1..1. */
  uBreath: { value: 0 },
  /** Lo que lleva en la tripa, 0..1. */
  uBelly: { value: 0 },
  /** Temblor de rabia, 0..1. */
  uShake: { value: 0 },
  /** La tapa como cabeza: inclinar, girar, cabecear (rad) y hundirse. */
  uHead: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Los labios: abrir (aah), fruncir (ooh) y estirar las comisuras (eeh). */
  uMouth: { value: new THREE.Vector3() },
  /** Dónde está cada ojo y cuánto lo aprieta: la carne de alrededor se cierra con él. */
  uEyes: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
});

export type Warp = ReturnType<typeof createWarp>;

/** Lo mismo que `awake` en el shader, para las piezas que se mueven desde JavaScript. */
export const awakeAt = (wake: number, x: number) => smoothstep(0, 1, wake * 1.7 - (0.7 * Math.abs(x)) / 6.4);

const FIELD = /* glsl */ `
uniform float uTime, uWake, uPose, uStretch, uBreath, uBelly, uShake;
uniform vec4 uHead, uEyes[2];
uniform vec3 uMouth;
attribute vec3 aSink;
varying float vWake;

float bump(float v) { return exp(-v * v); }

// Despierta desde el centro de la boca hacia los costados.
float awake(float x) {
  float g = clamp(uWake * 1.7 - 0.7 * abs(x) / 6.4, 0.0, 1.0);
  return g * g * (3.0 - 2.0 * g);
}

// OJO: warpPoint(), más abajo, es esta misma función en JavaScript. Van siempre a la par.
vec3 mimicWarp(vec3 p) {
  float free = smoothstep(0.0, 1.3, p.y);
  float base = 1.0 - smoothstep(0.0, 1.7, p.y);
  float high = smoothstep(2.0, 6.3, p.y);
  float head = smoothstep(1.9, 5.2, p.y);
  float front = smoothstep(-0.4, 0.6, p.z);
  float side = p.x / 7.0, deep = (p.z - 0.15) / 3.4;
  float arch = 1.0 - side * side;           // 1 en el centro, 0 en los costados
  float flank = sign(p.x) * smoothstep(4.6, 7.0, abs(p.x));
  float own = 1.0 - smoothstep(3.7, 4.4, p.z); // la lengua sale de aquí y descansa en la mesa

  // Modelado a mano: ninguna línea es del todo recta.
  vec3 d = 0.024 * (0.35 + 0.65 * uPose) * free * vec3(
    sin(p.y * 1.9 + 0.6) + 0.6 * sin(p.z * 1.7),
    sin(p.x * 0.95 + 1.1) + 0.7 * sin(p.x * 2.3 + p.z),
    sin(p.x * 1.25 + 2.0) * 0.8 + 0.5 * sin(p.y * 2.1)
  );

  // La pose: lomo arqueado, cintura metida y base en arco sobre cuatro esquinas plantadas.
  d.y += uPose * (0.46 * arch - 0.14) * high;
  d.y += uPose * 0.15 * arch * bump((p.y - 2.5) / 0.8) * front;
  d.y += uPose * 0.2 * base * own * (1.0 - side * side * deep * deep) * (1.0 - bump(arch * 3.0) * bump((1.0 - deep * deep) * 3.0));
  d.y -= uPose * 0.1 * arch * bump((p.y - 1.0) / 0.45) * smoothstep(2.4, 3.1, p.z);
  d.x += uPose * flank * (0.2 * high + 0.2 * base - 0.3 * bump((p.y - 3.1) / 1.35));
  d.z += uPose * (0.12 * base * own * deep * abs(deep) * side * side - 0.16 * arch * bump((p.y - 4.2) / 1.6));

  // Aplastarse y estirarse: lo que gana de alto lo pierde de ancho.
  float upper = smoothstep(1.7, 4.0, p.y);
  d.y += uStretch * p.y * (0.2 + 0.8 * upper);
  d.xz -= uStretch * 0.5 * vec2(p.x, p.z + 1.3) * upper;

  // Hacia afuera del cuerpo: respirar y llevar algo dentro.
  vec3 o = (p - vec3(0.0, 2.3, -1.3)) * vec3(0.15, 0.3, 0.3);
  o /= max(0.55, length(o));
  d += o * free * (uBreath * 0.055 * (0.4 + 0.6 * bump(p.x / 5.0)) + uBelly * 0.3 * bump((p.y - 1.6) / 1.5) * smoothstep(4.6, 6.6, abs(p.x)));

  // La cabeza: se inclina, gira, cabecea y se hunde. Las teclas quedan por debajo.
  float neck = p.y - 2.2;
  d.x += head * (uHead.y * (p.z + 1.4) - uHead.x * neck);
  d.y += head * (uHead.x * p.x - uHead.z * (p.z + 2.2));
  d.z += head * (uHead.z * neck - uHead.y * p.x);
  d.y -= uHead.w * high * (0.3 + arch);

  // Los labios: la tabla de arriba se comba y la de abajo cede hacia afuera.
  if (dot(uMouth, uMouth) > 1e-6 && p.y < 4.0) {
  float lipUp = bump((p.y - 2.35) / 0.66) * smoothstep(-0.3, 0.5, p.z) * step(1.3, p.y);
  float lipDown = bump((p.y - 0.8) / 0.55) * smoothstep(2.5, 3.15, p.z) * own;
  float wide = bump((p.x - 0.2) / 4.6), narrow = bump((p.x - 0.2) / 2.3), corner = smoothstep(1.6, 4.6, abs(p.x)) * (1.0 - smoothstep(5.0, 6.0, abs(p.x)));
  d += lipUp * vec3(0.0, uMouth.x * 0.36 * wide + uMouth.y * (0.5 * narrow - 0.1 * corner) + uMouth.z * 0.26 * corner, uMouth.y * 0.5 * narrow);
  d += lipDown * vec3(0.0, uMouth.z * 0.16 * corner - uMouth.x * 0.19 * wide + uMouth.y * (0.16 * corner - 0.24 * narrow), uMouth.x * 0.17 * wide + uMouth.y * 0.36 * narrow);
  }

  // Al cerrar un ojo, los pliegues de alrededor se cierran con él.
  for (int i = 0; i < 2; i++) if (uEyes[i].w > 0.001) {
    vec3 q = p - uEyes[i].xyz;
    d -= vec3(0.0, 0.883, -0.471) * dot(q, vec3(0.0, 0.883, -0.471)) * 0.3 * uEyes[i].w * exp(-4.5 * dot(q, q));
  }

  d.x += uShake * 0.014 * sin(uTime * 41.0 + p.y * 2.2) * free;
  d.y += uShake * 0.009 * sin(uTime * 53.0 + p.x * 1.4) * free;
  return p + d;
}
`;

const bump = (v: number) => Math.exp(-v * v);

/**
 * El campo de deformación en JavaScript, sin el temblor. Hace falta fuera del shader:
 * para saber qué perilla hay bajo el cursor y para exportar el modelo con su pose.
 */
export const warpPoint = (warp: Warp, p: THREE.Vector3, out: THREE.Vector3) => {
  const { x, y, z } = p;
  const pose = warp.uPose.value, stretch = warp.uStretch.value;
  const { x: lean, y: twist, z: nod, w: sag } = warp.uHead.value;
  const { x: gape, y: pucker, z: grin } = warp.uMouth.value;
  const free = smoothstep(0, 1.3, y), base = 1 - smoothstep(0, 1.7, y);
  const high = smoothstep(2, 6.3, y), head = smoothstep(1.9, 5.2, y), front = smoothstep(-0.4, 0.6, z);
  const side = x / 7, deep = (z - 0.15) / 3.4, arch = 1 - side * side;
  const flank = Math.sign(x) * smoothstep(4.6, 7, Math.abs(x)), own = 1 - smoothstep(3.7, 4.4, z);

  const hand = 0.024 * (0.35 + 0.65 * pose) * free;
  let dx = hand * (Math.sin(y * 1.9 + 0.6) + 0.6 * Math.sin(z * 1.7));
  let dy = hand * (Math.sin(x * 0.95 + 1.1) + 0.7 * Math.sin(x * 2.3 + z));
  let dz = hand * (Math.sin(x * 1.25 + 2) * 0.8 + 0.5 * Math.sin(y * 2.1));

  dy += pose * (0.46 * arch - 0.14) * high;
  dy += pose * 0.15 * arch * bump((y - 2.5) / 0.8) * front;
  dy += pose * 0.2 * base * own * (1 - side * side * deep * deep) * (1 - bump(arch * 3) * bump((1 - deep * deep) * 3));
  dy -= pose * 0.1 * arch * bump((y - 1) / 0.45) * smoothstep(2.4, 3.1, z);
  dx += pose * flank * (0.2 * high + 0.2 * base - 0.3 * bump((y - 3.1) / 1.35));
  dz += pose * (0.12 * base * own * deep * Math.abs(deep) * side * side - 0.16 * arch * bump((y - 4.2) / 1.6));

  const upper = smoothstep(1.7, 4, y);
  dy += stretch * y * (0.2 + 0.8 * upper);
  dx -= stretch * 0.5 * x * upper;
  dz -= stretch * 0.5 * (z + 1.3) * upper;

  const ox = x * 0.15, oy = (y - 2.3) * 0.3, oz = (z + 1.3) * 0.3;
  const swell = (free / Math.max(0.55, Math.hypot(ox, oy, oz)))
    * (warp.uBreath.value * 0.055 * (0.4 + 0.6 * bump(x / 5)) + warp.uBelly.value * 0.3 * bump((y - 1.6) / 1.5) * smoothstep(4.6, 6.6, Math.abs(x)));
  dx += ox * swell; dy += oy * swell; dz += oz * swell;

  const neck = y - 2.2;
  dx += head * (twist * (z + 1.4) - lean * neck);
  dy += head * (lean * x - nod * (z + 2.2));
  dz += head * (nod * neck - twist * x);
  dy -= sag * high * (0.3 + arch);

  const lipUp = y < 1.3 ? 0 : bump((y - 2.35) / 0.66) * smoothstep(-0.3, 0.5, z);
  const lipDown = bump((y - 0.8) / 0.55) * smoothstep(2.5, 3.15, z) * own;
  const wide = bump((x - 0.2) / 4.6), narrow = bump((x - 0.2) / 2.3), corner = smoothstep(1.6, 4.6, Math.abs(x)) * (1 - smoothstep(5, 6, Math.abs(x)));
  dy += lipUp * (gape * 0.36 * wide + pucker * (0.5 * narrow - 0.1 * corner) + grin * 0.26 * corner) + lipDown * (grin * 0.16 * corner - gape * 0.19 * wide + pucker * (0.16 * corner - 0.24 * narrow));
  dz += lipUp * pucker * 0.5 * narrow + lipDown * (gape * 0.17 * wide + pucker * 0.36 * narrow);

  for (const e of warp.uEyes.value) {
    const qx = x - e.x, qy = y - e.y, qz = z - e.z;
    const pull = (qy * 0.883 - qz * 0.471) * 0.3 * e.w * Math.exp(-4.5 * (qx * qx + qy * qy + qz * qz));
    dy -= 0.883 * pull; dz += 0.471 * pull;
  }
  return out.set(x + dx, y + dy, z + dz);
};

/** Dobla una malla ya en coordenadas del mundo: posiciones y normales. Para exportar. */
export const bake = (geometry: THREE.BufferGeometry, warp: Warp) => {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const at = new THREE.Vector3(), w = new THREE.Vector3(), normal = new THREE.Vector3(), step = new THREE.Vector3();
  const axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const cross = new THREE.Vector3(), bent = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    warpPoint(warp, at, w);
    if (n) {
      normal.fromBufferAttribute(n, i);
      axes.forEach((axis, k) => { step.copy(at).setComponent(k, at.getComponent(k) + 0.03); warpPoint(warp, step, axis).sub(w); });
      const [a, b, c] = axes;
      bent.copy(cross.crossVectors(b, c)).multiplyScalar(normal.x);
      bent.addScaledVector(cross.crossVectors(c, a), normal.y).addScaledVector(cross.crossVectors(a, b), normal.z).normalize();
      n.setXYZ(i, bent.x, bent.y, bent.z);
    }
    p.setXYZ(i, w.x, w.y, w.z);
  }
  return geometry;
};

/** Las teclas tiemblan con el cuerpo, pero no se doblan: hay que poder tocarlas. */
const STILL = /* glsl */ `
uniform float uShake, uTime;
varying float vWake;
vec3 mimicWarp(vec3 p) { return p + vec3(uShake * 0.014 * sin(uTime * 41.0 + p.y * 2.2), 0.0, 0.0); }
`;

const POSITION = /* glsl */ `
vec4 mimicAt = modelMatrix * vec4(transformed, 1.0);
mimicAt.xyz = mimicWarp(mimicAt.xyz);
vec4 mvPosition = viewMatrix * mimicAt;
gl_Position = projectionMatrix * mvPosition;
`;

// La normal gira con la deformación: se mide hacia dónde se dobla la superficie.
const NORMAL = /* glsl */ `
#include <defaultnormal_vertex>
{
  vec3 at = (modelMatrix * vec4(position, 1.0)).xyz;
  vec3 n = inverseTransformDirection(transformedNormal, viewMatrix);
#ifdef MIMIC_SINKS
  // Al aplanarse contra la tabla, la carne también pierde sus bultos.
  float hidden = 1.0 - awake(at.x);
  float reach = length(aSink);
  if (reach > 0.004) n = normalize(mix(n, normalize(mat3(modelMatrix) * -aSink), hidden));
  at += mat3(modelMatrix) * aSink * hidden;
#endif
  // Dos pasos sobre la superficie bastan: la normal nueva es perpendicular a ambos.
  vec3 u = normalize(abs(n.y) < 0.9 ? vec3(n.z, 0.0, -n.x) : vec3(0.0, -n.z, n.y));
  vec3 v = cross(n, u);
  vec3 w = mimicWarp(at);
  n = cross(mimicWarp(at + u * 0.03) - w, mimicWarp(at + v * 0.03) - w);
  transformedNormal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
}
`;

type Hook = THREE.Material['onBeforeCompile'];

/** Conecta un material al campo de deformación. Respeta lo que otro parche ya le hiciera. */
export const bend = (material: THREE.Material, warp: Warp, still = false) => {
  const before: Hook = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, warp);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${still ? '' : '#define MIMIC_SINKS\n'}${still ? STILL : FIELD}\nvoid main() {`)
      .replace('#include <begin_vertex>', still
        ? '#include <begin_vertex>\nvWake = 1.0;'
        : '#include <begin_vertex>\nvWake = awake((modelMatrix * vec4(position, 1.0)).x);\ntransformed += aSink * (1.0 - vWake);')
      .replace('#include <defaultnormal_vertex>', NORMAL)
      .replace('#include <project_vertex>', POSITION)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n#if defined( USE_ENVMAP ) || defined ( USE_SHADOWMAP )\nworldPosition = mimicAt;\n#endif');
  };
  material.customProgramCacheKey = () => `${key}|bend${still ? '-still' : ''}`;
  return material;
};

/** Conecta el mimic entero, sombras incluidas. `still` separa las teclas del resto. */
export const bendAll = (root: THREE.Object3D, warp: Warp, isStill: (mesh: THREE.Mesh) => boolean) => {
  const depth = bend(new THREE.MeshDepthMaterial(), warp);
  const depthStill = bend(new THREE.MeshDepthMaterial(), warp, true);
  const done = new Map<THREE.Material, THREE.Material>();
  const doneStill = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const material = o.material as THREE.Material;
    if (!material.colorWrite) return;
    const still = isStill(o);
    const cache = still ? doneStill : done;
    let bent = cache.get(material);
    if (!bent) {
      // Las teclas comparten hueso y ébano con otras piezas: se quedan con su propia copia.
      bent = still ? bend(material.clone(), warp, true) : bend(material, warp);
      cache.set(material, bent);
    }
    o.material = bent;
    o.customDepthMaterial = still ? depthStill : depth;
  });
};
