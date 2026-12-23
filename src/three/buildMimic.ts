import * as THREE from 'three';
import { createMaterials } from './materials';
import { createChassis } from './parts/chassis';
import { createCheeks } from './parts/cheeks';
import { createClutter } from './parts/clutter';
import { createEyes } from './parts/eye';
import { createKeyboard } from './parts/keyboard';
import { createMouth } from './parts/mouth';
import { createPanel } from './parts/panel';
import { createPaws } from './parts/paws';
import { createProps } from './parts/props';
import { createRoom } from './parts/room';
import { EYES, createSkin } from './parts/skin';
import { createTongue } from './parts/tongue';
import { bendAll, createWarp } from './warp';

/** Cede el hilo entre piezas para que la página siga respondiendo mientras se construye. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export const buildMimic = async (onProgress: (done: number) => void) => {
  const total = 11;
  let done = 0;
  const step = async <T,>(make: () => T | Promise<T>) => {
    const part = await make();
    onProgress(++done / total);
    await breathe();
    return part;
  };

  // Los rótulos se pintan en canvas: las fuentes tienen que estar listas antes.
  await step(() => Promise.all([document.fonts.load('700 40px Grenze'), document.fonts.load("600 40px 'Grenze Gotisch Variable'")]));
  const m = await step(() => createMaterials(breathe));
  const body = await step(() => createChassis(m));
  const panel = await step(() => createPanel(m));
  const skin = await step(() => createSkin(m));
  const upper = await step(() => createMouth(m, true));
  const lower = await step(() => createMouth(m, false));
  const cheeks = createCheeks(m), paws = createPaws(m);
  const keyboard = await step(() => createKeyboard(m));
  const tongue = createTongue(m), eyes = createEyes(EYES, m);
  const room = await step(() => createRoom(m));
  const props = await step(() => createProps(m));
  const clutter = await step(() => createClutter(m));
  room.add(clutter.group);

  panel.group.add(skin, ...eyes.map((e) => e.group));
  const synth = new THREE.Group();
  synth.name = 'synthmic';
  synth.add(body, panel.group, cheeks.group, keyboard.group, upper, lower, paws.group, tongue.object);

  const warp = createWarp();
  bendAll(synth, warp, (mesh) => mesh.userData.key !== undefined);

  return {
    synth, warp, room, props: props.group,
    controls: [...panel.controls, ...cheeks.controls], presets: panel.presets,
    keys: keyboard.keys, keyboard: keyboard.group,
    eyes, tongue, toes: paws.toes, d20: props.d20, halo: props.halo, flames: clutter.flames,
  };
};

export type MimicModel = Awaited<ReturnType<typeof buildMimic>>;
