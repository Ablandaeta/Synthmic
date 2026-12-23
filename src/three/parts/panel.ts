import * as THREE from 'three';
import { LOGO_HEIGHT, LOGO_PATH, LOGO_WIDTH } from '@/data/logo';
import { BOARDS, EAT_BUTTON, EYE_SPOTS, LOGO, PLACEMENTS, PRESET_BUTTONS, SCREWS, SECTIONS, type Placement } from '@/synth/panelLayout';
import { HALF_WIDTH, PANEL } from '../layout';
import { block, boxUV, merge, mesh, supple } from '../geometry';
import type { Materials } from '../materials';
import { createFader, createKnob, createLever, createMaw, createPresetButton, createToggle, createWheel, slot, type Control } from './controls';
import { BOARD_GRAIN } from '../fields';

const W = 4096;
const SCALE = W / (HALF_WIDTH * 2);
const H = Math.round(PANEL.length * SCALE);

/** Todo lo quemado y manchado sobre la madera: logo, rótulos, marcas y sombras de contacto. */
const paintDecal = () => {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const X = (x: number) => (x + HALF_WIDTH) * SCALE;
  const Y = (v: number) => H - v * SCALE;
  const blob = (x: number, v: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(X(x), Y(v), 0, X(x), Y(v), r * SCALE);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(0.55, `rgba(${color},${alpha * 0.6})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(X(x - r), Y(v + r), r * 2 * SCALE, r * 2 * SCALE);
  };

  // Rubor de la piel que se extiende por la madera, y sombra bajo cada pieza.
  blob(EYE_SPOTS.big.x, EYE_SPOTS.big.v, 1.0, '132,62,54', 0.4);
  blob(EYE_SPOTS.small.x - 0.1, EYE_SPOTS.small.v, 0.75, '132,62,54', 0.4);
  for (const p of PLACEMENTS) {
    if (p.fleshy) blob(p.x, p.v, 0.72, '132,62,54', 0.42);
    const k = p.scale ?? 1;
    if (p.kind === 'knob') blob(p.x + 0.03, p.v - 0.05, 0.4 * k, '20,11,7', 0.62);
    if (p.kind === 'toggle' || p.kind === 'lever') blob(p.x, p.v - 0.03, 0.3 * k, '20,11,7', 0.6);
  }
  blob(EAT_BUTTON.x, EAT_BUTTON.v, 0.6, '132,62,54', 0.42);
  for (const s of SCREWS) blob(...s, 0.15, '20,12,8', 0.55);
  for (const b of PRESET_BUTTONS) blob(b.x, b.v - 0.02, 0.26, '20,11,7', 0.55);

  // Suciedad en los bordes de cada tabla.
  for (const b of BOARDS) {
    const edge = 0.22 * SCALE;
    const rims: [number, number, number, number][] = [
      [X(b.x0), 0, X(b.x0) + edge, 0], [X(b.x1), 0, X(b.x1) - edge, 0], [0, Y(b.v1), 0, Y(b.v1) + edge], [0, Y(b.v0), 0, Y(b.v0) - edge],
    ];
    for (const rim of rims) {
      const g = ctx.createLinearGradient(...rim);
      g.addColorStop(0, 'rgba(24,14,9,.5)'); g.addColorStop(1, 'rgba(24,14,9,0)');
      ctx.fillStyle = g;
      ctx.fillRect(X(b.x0), Y(b.v1), (b.x1 - b.x0) * SCALE, (b.v1 - b.v0) * SCALE);
    }
  }

  const ink = 'rgba(30,15,8,.92)';
  const word = (text: string, x: number, v: number, size: number, { family = 'Grenze', weight = 700, align = 'center' as CanvasTextAlign } = {}) => {
    ctx.font = `${weight} ${size * SCALE}px '${family}', serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(240,222,184,.3)';
    ctx.fillText(text, X(x) + 1.5, Y(v) + 3);
    ctx.fillStyle = ink;
    ctx.fillText(text, X(x), Y(v));
  };

  // Secciones: título y corchete tallado.
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const s of SECTIONS) {
    word(s.title, (s.x0 + s.x1) / 2, s.v + 0.06, 0.29, { family: 'Grenze Gotisch Variable', weight: 600 });
    const y = Y(s.v - 0.1), drop = 0.07 * SCALE;
    for (const [dy, color] of [[3, 'rgba(240,222,184,.3)'], [0, ink]] as const) {
      ctx.strokeStyle = color; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(X(s.x0), y + drop + dy); ctx.lineTo(X(s.x0), y + dy); ctx.lineTo(X(s.x1), y + dy); ctx.lineTo(X(s.x1), y + drop + dy);
      ctx.stroke();
    }
  }

  // Marcas de cada control.
  for (const p of PLACEMENTS) {
    const k = p.scale ?? 1;
    word(p.label, p.x, p.labelV, (p.kind === 'fader' && p.label.length > 4) || k < 1 ? 0.133 : 0.16);
    ctx.strokeStyle = 'rgba(30,16,9,.75)';
    ctx.fillStyle = 'rgba(26,14,8,.88)';
    if (p.kind === 'fader') {
      ctx.lineWidth = 4;
      for (let i = 0; i <= 8; i++) {
        const y = Y(p.v + (p.travel! * i) / 8), reach = i % 4 === 0 ? 0.2 : 0.14;
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(p.x + s * 0.07), y); ctx.lineTo(X(p.x + s * reach), y); ctx.stroke(); }
      }
    } else if (p.kind === 'knob' && !p.fleshy) {
      const n = p.id === 'wave' ? 3 : 10;
      for (let i = 0; i <= n; i++) {
        const a = THREE.MathUtils.degToRad(225 - (270 * i) / n);
        ctx.beginPath(); ctx.arc(X(p.x + Math.cos(a) * 0.31 * k), Y(p.v + Math.sin(a) * 0.31 * k), 6 * k, 0, 7); ctx.fill();
      }
    } else if (p.kind === 'lever') {
      for (const n of [-2, -1, 0, 1, 2]) word(n > 0 ? `+${n}` : String(n), p.x + 0.3, p.v + n * 0.17, 0.14, { align: 'center' });
    } else if (p.kind === 'toggle') {
      // En la tabla de dos pisos no cabe encima: va al lado.
      if (k < 1) word('on', p.x + 0.17, p.v + 0.13, 0.12); else word('on', p.x, p.v + 0.42, 0.14);
    }
  }
  word(EAT_BUTTON.label, EAT_BUTTON.x, EAT_BUTTON.labelV, 0.17);
  for (const b of PRESET_BUTTONS) word(b.label, b.x + 0.23, b.v, 0.133, { align: 'left' });

  // El logo, marcado a fuego.
  const width = LOGO.width * SCALE, k = width / LOGO_WIDTH;
  const logo = new Path2D(LOGO_PATH);
  ctx.save();
  ctx.translate(X(LOGO.x) - width / 2, Y(LOGO.v) - (LOGO_HEIGHT * k) / 2);
  ctx.scale(k, k);
  ctx.shadowColor = 'rgba(78,36,14,.8)'; ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(48,23,12,.97)';
  ctx.fill(logo, 'evenodd');
  ctx.shadowBlur = 0;
  ctx.clip(logo, 'evenodd');
  // Borde superior en sombra e inferior iluminado: así se lee hundido.
  ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(14,6,2,.75)';
  ctx.translate(0, 9); ctx.stroke(logo);
  ctx.translate(0, -22); ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(214,160,106,.5)'; ctx.stroke(logo);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const screw = () => {
  const head = new THREE.LatheGeometry(
    [[0.086, 0], [0.082, 0.03], [0.062, 0.058], [0.038, 0.055], [0.034, 0.03], [0, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 20,
  );
  return head.rotateX(Math.PI / 2);
};

/** Las caras de las tablas que miran al frente, con UV de calcomanía: misma malla, misma deformación. */
const faceOf = (boards: THREE.BufferGeometry) => {
  const p = boards.getAttribute('position'), n = boards.getAttribute('normal');
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    if (p.getZ(i) < -0.02 || p.getZ(i + 1) < -0.02 || p.getZ(i + 2) < -0.02) continue;
    for (let k = i; k < i + 3; k++) {
      pos.push(p.getX(k), p.getY(k), p.getZ(k));
      nor.push(n.getX(k), n.getY(k), n.getZ(k));
      uv.push((p.getX(k) + HALF_WIDTH) / (HALF_WIDTH * 2), p.getY(k) / PANEL.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
};

export const createPanel = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'panel';
  group.position.set(0, PANEL.y, PANEL.z);
  group.rotation.x = -PANEL.tilt;

  const gap = 0.03;
  const boards = supple(merge(BOARDS.map(({ x0, x1, v0, v1, grain }) =>
    boxUV(block(x1 - x0 - gap, v1 - v0 - gap, 0.24, 0.055, 4).translate((x0 + x1) / 2, (v0 + v1) / 2, -0.12), BOARD_GRAIN, ...grain))), 0.13);
  group.add(mesh(boards, m.board, 'boards'));
  group.add(mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, PANEL.length, 0.1).translate(0, PANEL.length / 2, -0.32), m.pit));

  const decal = new THREE.Mesh(
    faceOf(boards),
    new THREE.MeshStandardMaterial({ map: paintDecal(), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  decal.receiveShadow = true;
  decal.name = 'decal';
  group.add(decal);
  group.add(mesh(boxUV(merge(SCREWS.map(([x, v]) => screw().translate(x, v, 0))), 1), m.iron, 'screws'));

  const controls: Control[] = [];
  const pit = (p: Placement, w: number, h: number, dv = 0) => {
    const hole = slot(w, h, m);
    hole.position.set(p.x, p.v + dv, 0.008);
    group.add(hole);
  };
  const make = (p: Placement): Control => {
    switch (p.kind) {
      case 'knob': return createKnob(p.id, m, p.scale);
      case 'fader': pit(p, 0.075, p.travel! + 0.16, p.travel! / 2); return createFader(p.id, m, p.travel!);
      case 'wheel': pit(p, 0.38, 1.04); return createWheel(p.id, m, 0.62, 0.26, p.x);
      case 'lever': pit(p, 0.16, 0.86); return createLever(p.id, m);
      case 'toggle': return createToggle(p.id, m, p.scale);
    }
  };
  for (const p of PLACEMENTS) {
    const c = make(p);
    c.object.position.set(p.x, p.v, p.fleshy ? 0.1 : p.kind === 'wheel' ? -0.34 : 0);
    // Palancas e interruptores nacen de pie: aquí salen perpendiculares al panel.
    if (p.kind === 'lever' || p.kind === 'toggle') c.object.rotation.x = Math.PI / 2;
    group.add(c.object);
    controls.push(c);
  }
  const presets = PRESET_BUTTONS.map((b, i) => {
    const button = createPresetButton(i, m);
    button.object.position.set(b.x, b.v, 0);
    group.add(button.object);
    return button;
  });
  const maw = createMaw(m);
  maw.object.position.set(EAT_BUTTON.x, EAT_BUTTON.v, 0.02);
  group.add(maw.object);
  return { group, controls, presets, maw };
};
