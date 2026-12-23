import * as THREE from 'three';
import { createMaterials } from './materials';
import { createChassis } from './parts/chassis';
import { createCheeks, cheekTop } from './parts/cheeks';
import { createEyes } from './parts/eye';
import { EYES, createMouth, createPanelFlesh, createPustules } from './parts/flesh';
import { createKeyboard } from './parts/keyboard';
import { createPanel } from './parts/panel';
import { createProps } from './parts/props';
import { createRoom } from './parts/room';
import { createTongue } from './parts/tongue';

/** Cede el hilo entre piezas para que la página siga respondiendo mientras se construye. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export const buildMimic = async (onProgress: (done: number) => void) => {
  const total = 9;
  let done = 0;
  const step = async <T,>(make: () => T | Promise<T>) => {
    const part = await make();
    onProgress(++done / total);
    await breathe();
    return part;
  };

  // Los rótulos se pintan en canvas: la fuente tiene que estar lista antes.
  await step(() => document.fonts.load('700 40px Grenze'));
  const m = await step(() => createMaterials(breathe));
  const body = await step(() => createChassis(m));
  const panel = await step(() => createPanel(m));
  const skin = await step(() => createPanelFlesh(m));
  const upper = await step(() => createMouth(m, true));
  const lower = await step(() => createMouth(m, false));
  const cheeks = createCheeks(m), pustules = createPustules(m, cheekTop);
  const keyboard = await step(() => createKeyboard(m));
  const tongue = createTongue(m), eyes = createEyes(EYES, m);
  const room = createRoom(m), props = await step(() => createProps(m));

  panel.group.add(skin, ...eyes.map((e) => e.group));
  const synth = new THREE.Group();
  synth.name = 'synthmic';
  synth.add(body, panel.group, cheeks.group, keyboard.group, upper, lower, pustules.group, tongue.object);

  return {
    synth, room, props: props.group, panel: panel.group,
    controls: [...panel.controls, ...cheeks.controls],
    keys: keyboard.keys, keyboard: keyboard.group,
    upper, lower, eyes, tongue, pustules: pustules.list, d20: props.d20, halo: props.halo,
  };
};

export type MimicModel = Awaited<ReturnType<typeof buildMimic>>;
