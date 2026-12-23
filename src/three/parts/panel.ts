import * as THREE from 'three';
import type { ParamId } from '@/synth/params';
import { LOGO_HEIGHT, LOGO_PATH, LOGO_WIDTH } from '@/data/logo';
import { HALF_WIDTH, PANEL, onPanel } from '../layout';
import { block, boxUV, merge, mesh } from '../geometry';
import type { Materials } from '../materials';
import { FADER, createFader, createKnob, createWheel, slot, type Control } from './controls';

const SCREWS: [number, number][] = [
  [413, 300], [396, 590], [1060, 292], [725, 612], [1495, 296], [1492, 604], [1557, 300], [1557, 430], [2235, 300],
  [2252, 428], [1557, 492], [1557, 600], [2048, 486], [2055, 606], [2255, 490], [2258, 598],
];

const KNOBS: { id: ParamId; at: [number, number]; label: string; scale?: number; above?: boolean }[] = [
  { id: 'lowCut', at: [843, 352], label: 'LOW CUT' },
  { id: 'highCut', at: [970, 352], label: 'HIGH CUT' },
  { id: 'bite', at: [1110, 352], label: 'BITE' },
  { id: 'glide', at: [1238, 352], label: 'GLIDE' },
  { id: 'voices', at: [1393, 524], label: 'VOICES' },
  { id: 'wave', at: [1625, 528], label: 'WAVE', above: true },
  { id: 'wobble', at: [1790, 528], label: 'WOBBLE', above: true },
  { id: 'volume', at: [2150, 536], label: 'VOLUME', scale: 1.12 },
];

const FADERS: { id: ParamId; px: number; label: string }[] = [
  { id: 'attack', px: 777, label: 'ATTACK' }, { id: 'decay', px: 844, label: 'DECAY' },
  { id: 'sustain', px: 912, label: 'SUSTAIN' }, { id: 'release', px: 980, label: 'RELEASE' },
  { id: 'eq1', px: 1048, label: '100' }, { id: 'eq2', px: 1117, label: '500' },
  { id: 'eq3', px: 1187, label: '2K' }, { id: 'eq4', px: 1256, label: '5K' },
];

const WHEELS: { id: ParamId; at: [number, number]; label: string }[] = [
  { id: 'echo', at: [523, 435], label: 'ECHO' },
  { id: 'cave', at: [635, 435], label: 'CAVE' },
];

/** Manchas de piel en la madera alrededor de cada bulto: [px, py, radio]. */
const STAINS: [number, number, number][] = [
  [1402, 366, 1.0], [1470, 478, 0.42], [970, 362, 0.5], [2152, 536, 0.6], [1945, 532, 0.85], [1850, 590, 0.5], [1722, 502, 0.3], [1725, 580, 0.36],
];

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

  for (const [px, py, r] of STAINS) { const [x, v] = onPanel(px, py); blob(x, v, r * 1.25, '116,52,48', 0.42); }
  for (const k of KNOBS) { const [x, v] = onPanel(...k.at); blob(x + 0.03, v - 0.05, 0.42, '12,7,4', 0.75); }
  for (const s of SCREWS) { const [x, v] = onPanel(...s); blob(x, v - 0.01, 0.16, '14,9,6', 0.7); }
  // Suciedad acumulada en los bordes del panel.
  const grime = ctx.createLinearGradient(0, 0, 0, H);
  grime.addColorStop(0, 'rgba(14,9,6,.72)'); grime.addColorStop(0.16, 'rgba(14,9,6,0)');
  grime.addColorStop(0.9, 'rgba(14,9,6,0)'); grime.addColorStop(1, 'rgba(14,9,6,.55)');
  ctx.fillStyle = grime; ctx.fillRect(0, 0, W, H);
  for (const [a, b] of [[0, 0.5], [W, W - 0.5 * SCALE]] as const) {
    const g = ctx.createLinearGradient(a, 0, a === 0 ? 0.5 * SCALE : b, 0);
    g.addColorStop(0, 'rgba(14,9,6,.6)'); g.addColorStop(1, 'rgba(14,9,6,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // Marcas de los deslizadores.
  ctx.strokeStyle = 'rgba(24,14,8,.72)';
  ctx.lineWidth = 3.4;
  for (const f of FADERS) {
    const [x] = onPanel(f.px, 0);
    for (let i = 0; i <= 8; i++) {
      const y = Y(FADER.bottom + ((FADER.top - FADER.bottom) * i) / 8);
      const reach = i % 4 === 0 ? 0.19 : 0.135;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(x + s * 0.06), y); ctx.lineTo(X(x + s * reach), y + s); ctx.stroke(); }
    }
  }
  // Puntos alrededor de las perillas.
  ctx.fillStyle = 'rgba(20,12,7,.85)';
  for (const k of KNOBS) {
    const [x, v] = onPanel(...k.at);
    if (k.id === 'highCut' || k.id === 'volume') continue;
    const n = k.id === 'wave' ? 3 : 10;
    for (let i = 0; i <= n; i++) {
      const a = THREE.MathUtils.degToRad(225 - (270 * i) / n);
      ctx.beginPath(); ctx.arc(X(x + Math.cos(a) * 0.3), Y(v + Math.sin(a) * 0.3), 4.6, 0, 7); ctx.fill();
    }
  }

  const word = (text: string, x: number, v: number, size = 0.125) => {
    ctx.font = `700 ${size * SCALE}px Grenze, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${size * SCALE * 0.035}px`;
    ctx.fillStyle = 'rgba(232,214,176,.16)';
    ctx.fillText(text, X(x) + 1.5, Y(v) + 2.5);
    ctx.fillStyle = 'rgba(22,11,6,.94)';
    ctx.fillText(text, X(x), Y(v));
  };
  for (const k of KNOBS) { const [x, v] = onPanel(...k.at); word(k.label, x, v + (k.above ? 0.37 : k.id === 'highCut' ? -0.46 : k.id === 'volume' ? -0.5 : -0.41), 0.155); }
  for (const f of FADERS) word(f.label, onPanel(f.px, 0)[0], 0.2, f.px > 1000 ? 0.15 : 0.1);
  for (const w of WHEELS) { const [x, v] = onPanel(...w.at); word(w.label, x, v - 0.9, 0.155); }

  // El logo, marcado a fuego.
  const [lx, lv] = onPanel(1905, 366);
  const width = 3.2 * SCALE, k = width / LOGO_WIDTH;
  const logo = new Path2D(LOGO_PATH);
  ctx.save();
  ctx.translate(X(lx) - width / 2, Y(lv) - (LOGO_HEIGHT * k) / 2);
  ctx.scale(k, k);
  ctx.shadowColor = 'rgba(58,26,10,.9)'; ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(33,15,8,.97)';
  ctx.fill(logo, 'evenodd');
  ctx.shadowBlur = 0;
  ctx.clip(logo, 'evenodd');
  // Borde superior en sombra e inferior iluminado: así se lee hundido.
  ctx.lineWidth = 26; ctx.strokeStyle = 'rgba(8,3,1,.75)';
  ctx.translate(0, 9); ctx.stroke(logo);
  ctx.translate(0, -22); ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(176,122,74,.42)'; ctx.stroke(logo);
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const screw = () => {
  const head = new THREE.LatheGeometry(
    [[0, 0.028], [0.034, 0.028], [0.036, 0.05], [0.058, 0.052], [0.074, 0.03], [0.078, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 20,
  );
  return head.rotateX(Math.PI / 2);
};

export const createPanel = (m: Materials) => {
  const group = new THREE.Group();
  group.name = 'panel';
  group.position.set(0, PANEL.y, PANEL.z);
  group.rotation.x = -PANEL.tilt;

  // Tres tablas: la grande a la izquierda y dos a la derecha, como en el dibujo.
  const split = onPanel(1526, 0)[0], shelf = onPanel(0, 462)[1], gap = 0.028;
  const board = (x0: number, x1: number, v0: number, v1: number, du: number, dv: number) =>
    boxUV(block(x1 - x0 - gap, v1 - v0 - gap, 0.2, 0.03, 3).translate((x0 + x1) / 2, (v0 + v1) / 2, -0.1), 0.115, du, dv);
  const boards = merge([
    board(-HALF_WIDTH, split, 0, PANEL.length, 0.1, 0.05),
    board(split, HALF_WIDTH, shelf, PANEL.length, 0.55, 0.4),
    board(split, HALF_WIDTH, 0, shelf, 0.3, 0.72),
  ]);
  group.add(mesh(boards, m.plank, 'boards'));
  group.add(mesh(new THREE.BoxGeometry(HALF_WIDTH * 2, PANEL.length, 0.1).translate(0, PANEL.length / 2, -0.24), m.pit));

  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_WIDTH * 2, PANEL.length).translate(0, PANEL.length / 2, 0.003),
    new THREE.MeshStandardMaterial({ map: paintDecal(), transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  decal.receiveShadow = true;
  decal.name = 'decal';
  group.add(decal);

  const screws = SCREWS.map(([px, py]) => { const [x, v] = onPanel(px, py); return screw().translate(x, v, 0); });
  group.add(mesh(boxUV(merge(screws), 1), m.iron, 'screws'));

  const controls: Control[] = [];
  const place = (c: Control, x: number, v: number, z = 0) => { c.object.position.set(x, v, z); group.add(c.object); controls.push(c); };

  for (const k of KNOBS) { const [x, v] = onPanel(...k.at); place(createKnob(k.id, m, k.scale), x, v, k.id === 'highCut' || k.id === 'volume' ? 0.1 : 0); }
  for (const f of FADERS) {
    const [x] = onPanel(f.px, 0);
    const track = slot(0.062, FADER.top - FADER.bottom + 0.16, m);
    track.position.set(x, (FADER.top + FADER.bottom) / 2, 0.006);
    group.add(track);
    place(createFader(f.id, m), x, 0);
  }
  WHEELS.forEach((w, i) => {
    const [x, v] = onPanel(...w.at);
    const hole = slot(0.42, 1.44, m);
    hole.position.set(x, v, 0.006);
    group.add(hole);
    place(createWheel(w.id, m, 0.8, 0.25, i * 2.1 + 0.6), x, v, -0.42);
  });

  return { group, controls };
};
