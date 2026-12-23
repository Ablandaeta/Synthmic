import * as THREE from 'three';
import { smoothstep } from './noise';

// El cuerpo del mimic no es rígido: madera, cuero, hierro y carne son una sola masa.
// En vez de animar pieza por pieza, un único campo de deformación mueve TODOS los
// vértices según su posición. Como es continuo, nada se separa: si el labio sube,
// la tabla que lo sostiene se dobla con él.

const RIPPLES = 5;

export const createWarp = () => {
  const uniforms = {
    uTime: { value: 0 },
    /** Respiración, -1..1. */
    uBreath: { value: 0 },
    /** Cuánto abre la boca, 0..1. */
    uGape: { value: 0 },
    /** Músculos que se mueven bajo la madera, 0..1. */
    uMuscle: { value: 0 },
    /** Temblor de rabia, 0..1. */
    uShake: { value: 0 },
    /** 0: un mueble cualquiera. 1: el monstruo entero. */
    uWake: { value: 1 },
    /** Olas que nacen en cada tecla: x, edad (s), fuerza. */
    uRipple: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 9, 0)) },
  };

  let slot = 0;
  const ripple = (x: number, strength: number) => {
    uniforms.uRipple.value[slot].set(x, 0, strength);
    slot = (slot + 1) % RIPPLES;
  };
  const advance = (dt: number) => { for (const r of uniforms.uRipple.value) r.y = Math.min(9, r.y + dt); };
  return { uniforms, ripple, advance };
};

/** Lo mismo que `awake` en el shader, para las piezas que se mueven desde JavaScript. */
export const awakeAt = (wake: number, x: number) => smoothstep(0, 1, wake * 1.7 - (0.7 * Math.abs(x)) / 6.4);

export type Warp = ReturnType<typeof createWarp>;

const FIELD = /* glsl */ `
uniform float uTime, uBreath, uGape, uMuscle, uShake, uWake;
uniform vec3 uRipple[${RIPPLES}];
attribute vec3 aSink;
varying float vWake;

float bump(float v) { return exp(-v * v); }

// Despierta desde el centro de la boca hacia los costados.
float awake(float x) {
  float g = clamp(uWake * 1.7 - 0.7 * abs(x) / 6.4, 0.0, 1.0);
  return g * g * (3.0 - 2.0 * g);
}

vec3 mimicWarp(vec3 p) {
  float free = smoothstep(0.0, 1.3, p.y);   // la base no se despega de la mesa
  vec3 o = (p - vec3(0.0, 2.3, -1.3)) * vec3(0.15, 0.3, 0.3);
  o /= max(0.55, length(o));                // hacia afuera del cuerpo

  // Modelado a mano: ninguna línea es del todo recta.
  vec3 d = 0.03 * vec3(
    sin(p.y * 1.9 + 0.6) + 0.6 * sin(p.z * 1.7),
    sin(p.x * 0.95 + 1.1) + 0.7 * sin(p.x * 2.3 + p.z),
    sin(p.x * 1.25 + 2.0) * 0.8 + 0.5 * sin(p.y * 2.1)
  ) * free;

  float swell = uBreath * 0.05 * (0.4 + 0.6 * bump(p.x / 5.0));
  swell += uMuscle * 0.085 * sin(p.x * 1.15 + uTime * 1.3) * sin(p.y * 1.4 - uTime * 0.9 + p.x * 0.35) * sin(p.z * 1.2 + uTime * 0.7);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec3 r = uRipple[i];
    float dist = length((p - vec3(r.x, 1.9, 1.2)) * vec3(0.8, 1.0, 0.8));
    swell += r.z * 0.12 * exp(-r.y * 2.4) * bump((dist - r.y * 8.0) / 0.95) * smoothstep(0.0, 0.05, r.y);
  }
  d += o * swell * free;

  // Labios: la tabla de arriba se comba hacia arriba y la de abajo cede hacia afuera.
  float upper = bump((p.x - 0.2) / 4.3) * bump((p.y - 2.3) / 0.62) * smoothstep(-0.3, 0.5, p.z) * step(1.9, p.y + 0.6);
  float lower = bump(p.x / 3.4) * bump((p.y - 0.8) / 0.55) * smoothstep(2.5, 3.15, p.z);
  d += uGape * (upper * vec3(0.0, 0.3, 0.02) + lower * vec3(0.0, -0.17, 0.17));

  d.x += uShake * 0.014 * sin(uTime * 41.0 + p.y * 2.2) * free;
  d.y += uShake * 0.009 * sin(uTime * 53.0 + p.x * 1.4) * free;
  return p + d;
}
`;

/** Las teclas siguen al cuerpo, pero no se abren con los labios ni ondulan. */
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

// La normal gira con la deformación: se mide cuánto se estira el espacio en cada eje.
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
  vec3 w = mimicWarp(at);
  vec3 a = mimicWarp(at + vec3(0.03, 0.0, 0.0)) - w;
  vec3 b = mimicWarp(at + vec3(0.0, 0.03, 0.0)) - w;
  vec3 c = mimicWarp(at + vec3(0.0, 0.0, 0.03)) - w;
  n = mat3(cross(b, c), cross(c, a), cross(a, b)) * n;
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
    Object.assign(shader.uniforms, warp.uniforms);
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
