import * as THREE from 'three';
import { boneSurface, fleshSurface, leatherSurface, paperSurface, stoneSurface, tongueSurface, woodSurface, wornSurface, type Surface } from './textures';

export interface Melt { wood: THREE.Material; trim: boolean }

/**
 * Carne que se vuelve madera. `aWood` dice a qué distancia de la carne está cada vértice:
 * 0 es encía y, al alejarse, la veta va asomando hasta que ya es la tabla del chasis.
 */
const meltInto = (flesh: THREE.MeshPhysicalMaterial, plain: THREE.MeshStandardMaterial, wood: Surface, trim = false) => {
  // Un .glb no lleva shaders: al exportar, la parte de madera usa este otro material.
  flesh.userData = { melt: { wood: plain, trim } satisfies Melt };
  flesh.onBeforeCompile = (shader) => {
    shader.uniforms.uWood = { value: wood.map };
    shader.uniforms.uWoodNormal = { value: wood.normalMap };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float aWood;\nattribute vec2 aWoodUv;\nvarying float vWood;\nvarying vec2 vWoodUv;\nvoid main() {\nvWood = aWood;\nvWoodUv = aWoodUv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D uWood, uWoodNormal;\nvarying float vWood, vWake;\nvarying vec2 vWoodUv;\nvoid main() {')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec3 plank = texture2D(uWood, vWoodUv).rgb;
        ${trim ? 'if (vWood > 0.15 || vWake < 0.03) discard;' : ''}
        // La carne trepa por los surcos antes que por las crestas.
        float wood = smoothstep(0.02, 0.1, vWood + (plank.g - 0.16) * 0.16);
        wood = max(wood, 1.0 - smoothstep(0.1, 0.75, vWake));
        vec3 bruise = mix(vec3(0.62, 0.3, 0.26), ${trim ? 'vec3(0.92, 0.79, 0.74)' : 'vec3(1.0)'}, smoothstep(0.03, ${trim ? '0.14' : '0.3'}, vWood));
        plank *= mix(vec3(1.0), bruise, 0.12 + 0.88 * vWake);

        diffuseColor.rgb = mix(diffuseColor.rgb, plank, wood);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.82, wood);')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(
        'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = mix(texture2D( normalMap, vNormalMapUv ).xyz, texture2D(uWoodNormal, vWoodUv).xyz, wood) * 2.0 - 1.0;',
      ))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - wood;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - wood;');
  };
  flesh.customProgramCacheKey = () => `melt${trim}`;
  return flesh;
};

export const createMaterials = async (breathe: () => Promise<void>) => {
  const plank = woodSurface(7, [160, 142, 116], [126, 107, 83], [60, 44, 32]);
  await breathe();
  // El panel lleva rótulos: surcos más finos y suaves para que se lean.
  const board = woodSurface(12, [166, 148, 121], [136, 117, 91], [82, 62, 45], { grooves: 17, carve: 0.5 });
  await breathe();
  const oak = woodSurface(23, [98, 69, 52], [73, 50, 38], [36, 24, 19], { grooves: 9, wet: 0.7, carve: 0.75 });
  await breathe();
  const leather = leatherSurface(5);
  const bone = boneSurface(3, 0.3);
  await breathe();
  const fang = boneSurface(19, 0.65);
  const flesh = fleshSurface(11);
  await breathe();
  const tongue = tongueSurface(31);
  await breathe();
  const worn = wornSurface(41);
  const paper = paperSurface(51);
  await breathe();
  const stone = stoneSurface(61);
  await breathe();

  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  // La cera deja pasar algo de luz: un resplandor cálido muy leve evita sombras muertas.
  const wax = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ clearcoat: 0.4, clearcoatRoughness: 0.38, ...p });

  const waxSkin = () => wax({
    ...flesh, vertexColors: true, normalScale: new THREE.Vector2(0.45, 0.45), clearcoat: 0.55, clearcoatRoughness: 0.32,
    emissive: '#5c1d18', emissiveIntensity: 0.18,
  });

  const boardMat = std({ ...board, normalScale: new THREE.Vector2(0.8, 0.8) });
  const plankMat = std({ ...plank, normalScale: new THREE.Vector2(1, 1) });

  return {
    board: boardMat,
    plank: plankMat,
    oak: std({ ...oak, normalScale: new THREE.Vector2(0.7, 0.7) }),
    leather: wax({ ...leather, clearcoat: 0.28, clearcoatRoughness: 0.45, normalScale: new THREE.Vector2(0.7, 0.7) }),
    piping: wax({ ...leather, color: '#8d7d74', clearcoat: 0.28 }),
    thread: std({ color: '#3b1a0e', roughness: 0.9 }),
    ivory: wax({ ...bone, clearcoat: 0.3, vertexColors: true }),
    fang: wax({ ...fang, clearcoat: 0.45, vertexColors: true, emissive: '#3a2410', emissiveIntensity: 0.25 }),
    ebony: wax({ ...worn, color: '#2c2420', clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    knob: std({ ...worn, color: '#34302d' }),
    iron: std({ ...worn, color: '#7b746c', metalness: 0.75 }),
    brass: std({ ...worn, color: '#e3b56a', metalness: 0.7 }),
    gold: std({ ...worn, color: '#ffca62', metalness: 0.62 }),
    mark: std({ color: '#f1e7d0', roughness: 0.6 }),
    pit: std({ color: '#0d0705', roughness: 1 }),
    slot: std({ color: '#0d0705', roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    flesh: meltInto(waxSkin(), plankMat, plank),
    /** La del panel: se recorta al llegar a la madera para no tapar los rótulos. */
    patch: meltInto(waxSkin(), boardMat, board, true),
    tongue: wax({
      ...tongue, clearcoat: 0.35, clearcoatRoughness: 0.42, normalScale: new THREE.Vector2(0.3, 0.3), emissive: '#3a1440', emissiveIntensity: 0.22,
    }),
    paper: std({ ...paper, side: THREE.DoubleSide }),
    stone: std({ ...stone, vertexColors: true }),
    /** Arcilla pintada: el color va en los vértices. */
    clay: wax({ vertexColors: true, roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.45 }),
  };
};

export type Materials = Awaited<ReturnType<typeof createMaterials>>;
