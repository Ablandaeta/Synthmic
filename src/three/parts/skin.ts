import * as THREE from 'three';
import { grainAt, panelLumps, rooted } from '../fields';
import { mesh } from '../geometry';
import { PANEL } from '../layout';
import type { Materials } from '../materials';
import { meshSDF } from '../sdf';
import { graft, skin } from './flesh';

/** La carne del panel, hecha malla. */
export const createSkin = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'panel-flesh';
  for (const { flesh, min, max, top } of panelLumps()) {
    const geo = meshSDF(rooted(flesh), {
      min: [min[0], Math.max(0.02, min[1]), -0.08], max: [max[0], Math.min(PANEL.length - 0.02, max[1]), top],
      cell: 0.026, uvScale: 0.8, color: skin,
    });
    group.add(mesh(graft(geo, { flesh, grain: grainAt, flat: (x, y) => [x, y, 0.006] }), m.patch, 'skin'));
  }
  return group;
};
