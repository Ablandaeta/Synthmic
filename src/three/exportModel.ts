import type { MimicScene } from './MimicScene';

/** Genera el .glb en el navegador: el modelo nunca viaja por la red hasta que alguien lo pide. */
export const exportModel = async (scene: MimicScene) => {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const data = await new GLTFExporter().parseAsync(scene.snapshot(), { binary: true, maxTextureSize: 2048 });
  return new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' });
};

export const downloadModel = async (scene: MimicScene) => {
  const url = URL.createObjectURL(await exportModel(scene));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'synthmic.glb';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
