import { BOARDS, PANEL_SIZE, PLACEMENTS, PRESET_BUTTONS, SCREWS } from '@/synth/panelLayout';
import { grainAt, panelLumps, rooted } from '@/three/fields';
import { clamp, fbm2, lerp, noise2, noise3, smoothstep } from '@/three/noise';
import { boardPainter, bonePainter, leatherPainter, plankPainter, shade, stonePainter, toward, type Painter, type RGB } from '@/three/painters';
import { Clay, type Dab, type Slab } from './clay';
import {
  PARTS, KEY_STEP, BASE, CHEEK_WHEEL, FLOOR, KEYS_BOTTOM, KEYS_LEFT, KEYS_RIGHT, KEYS_TOP, KEYS_WIDTH, LID, LOCK, PANEL_BOTTOM, SIDE, STRAPS, STRIP,
  TEETH, U, W, X, Y, gumLine, type Box, type Part, type Tooth,
} from './plan';

// Lo que no se mueve, tallado con los mismos materiales que el modelo 3D: el cuerpo, las dos
// encías (aparte, porque la boca se abre) y dos azulejos que se repiten detrás, muro y mesa.

const PIT: RGB = [14, 8, 6], BLUSH: RGB = [128, 58, 50], SOOT: RGB = [24, 13, 8];
const wrap = (v: number) => v - Math.floor(v);
const bump = (v: number) => Math.exp(-v * v);

/** Perfil de canto redondeado: 0 en el borde, 1 a `r` píxeles hacia dentro. */
const round = (inside: number, r: number) => (inside <= 0 ? 0 : inside >= r ? 1 : Math.sqrt(1 - (1 - inside / r) ** 2));
/** Cuánto falta para salir de una caja de esquinas redondas. Negativo fuera. */
const within = (x: number, y: number, { x0, y0, x1, y1 }: Box, r: number) => {
  const qx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, qy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  return r - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
};
const around = (x: number, y: number, rx: number, ry = rx): Box => ({ x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry });

/** Cera rosada, clara en los bultos y granate en los pliegues. Es la de las encías del modelo. */
const wax = (x: number, y: number, z: number, fold: number, out: Dab) => {
  const mottle = noise3(x * 2.3 + 9, y * 2.3, z * 2.3, 4) * 0.7 + noise3(x * 6, y * 6, z * 6, 8) * 0.3;
  const k = 1 - fold;
  out.r = 255 * lerp(0.32, lerp(0.58, 0.71, mottle), k);
  out.g = 255 * lerp(0.1, lerp(0.29, 0.41, mottle), k);
  out.b = 255 * lerp(0.1, lerp(0.27, 0.38, mottle), k);
  // Poros sueltos.
  const pore = smoothstep(0.8, 0.9, noise2(x * 15, y * 15, 44));
  shade(out, 1 - pore * 0.22);
  out.gloss = 0.75; out.wax = 1;
};

const carveBody = (clay: Clay) => {
  const leather = leatherPainter(5), board = boardPainter(), plank = plankPainter();
  const hide = (x: number, y: number, out: Dab) => {
    leather(wrap(x / 300), wrap(y / 300), out);
    // El tinte del cuero en la escena es más encendido: las velas lo calientan.
    out.r *= 1.02; out.g *= 0.92; out.b *= 0.78;
    out.h *= 2.6; out.gloss = 0.4;
  };
  const timber = (painter: Painter, u: number, v: number, out: Dab, depth: number) => { painter(wrap(u), wrap(v), out); out.h *= depth; out.gloss = 0.05; };
  const metal = (x: number, y: number, tint: RGB, out: Dab) => {
    const pit = fbm2(x * 0.16, y * 0.16, 3, 41);
    const k = 0.62 + pit * 0.55;
    out.r = tint[0] * k; out.g = tint[1] * k; out.b = tint[2] * k;
    out.h = pit * 1.4; out.gloss = 0.7;
  };
  const IRON: RGB = [104, 97, 90], GOLD: RGB = [226, 166, 62];

  // Los costados: dos pilares de cuero, algo metidos en la cintura y con los pies abiertos.
  const waist = (y: number) => 9 + 9 * bump((y - 330) / 190) - 6 * smoothstep(FLOOR - 120, FLOOR, y);
  for (const side of [0, 1]) {
    const flip = (x: number) => (side ? W - x : x);
    clay.lay({ x0: side ? W - SIDE : 0, y0: 0, x1: side ? W : SIDE, y1: FLOOR + 3 }, (x, y, out) => {
      const fx = flip(x), outer = fx - waist(y), top = y - 5 - 10 * (1 - fx / SIDE) ** 2;
      const edge = Math.min(outer, SIDE + 1 - fx, top, FLOOR + 2 - y);
      hide(x, y, out);
      out.h += 25 * round(edge, 24);
      // Un cordón cosido a lo largo del canto de dentro.
      const cord = Math.abs(fx - (SIDE - 13));
      if (cord < 9 && y > 22) { out.h += cord < 4.5 ? 2.5 * Math.sqrt(1 - (cord / 4.5) ** 2) : -3 * bump((cord - 6) / 1.6); if (cord < 4.5) shade(out, 0.82 + 0.1 * Math.sin(y * 0.75 + fx * 0.5)); }
      out.cover = clamp(edge * clay.scale);
    });
  }

  // La tapa: un cilindro de cuero visto de frente.
  const crown = (x: number) => 7 + 9 * ((x - W / 2) / (W / 2)) ** 2;
  clay.lay({ x0: SIDE, y0: 0, x1: W - SIDE, y1: LID }, (x, y, out) => {
    const t = (y - crown(x)) / (LID - 2 - crown(x));
    hide(x, y, out);
    out.h += 6 + 34 * Math.pow(Math.max(0, Math.sin(Math.PI * clamp(t * 0.95 + 0.02))), 0.62);
    out.cover = clamp((y - crown(x)) * clay.scale) * clamp((LID - 1 - y) * clay.scale);
  });
  for (const cx of STRAPS) {
    clay.lay({ x0: cx - 32, y0: 0, x1: cx + 32, y1: LID }, (x, y, out, under) => {
      const edge = Math.min(29 - Math.abs(x - cx), LID - 1 - y);
      hide(x + 90, y * 0.8, out);
      shade(out, 1.08);
      const stitch = Math.abs(Math.abs(x - cx) - 22);
      if (stitch < 2.2 && wrap(y / 13) < 0.6) { toward(out, [236, 178, 104], 0.75); out.h += 1.6; }
      out.h += under + 6 * round(edge, 5) - 3;
      out.cover = clamp(edge * clay.scale) * clamp((y - crown(x) + 1) * clay.scale);
    });
  }

  // Las tablas del panel.
  const w2 = PANEL_SIZE.width / 2;
  clay.lay({ x0: SIDE, y0: LID, x1: W - SIDE, y1: PANEL_BOTTOM }, (_, __, out) => { [out.r, out.g, out.b] = PIT; out.h = -8; });
  for (const b of BOARDS) {
    const box = { x0: X(b.x0) + 1.5, y0: Y(b.v1) + 1.5, x1: X(b.x1) - 1.5, y1: Y(b.v0) - 1.5 };
    clay.lay(box, (x, y, out) => {
      const [u, v] = grainAt(clamp((x - SIDE) / U - w2, b.x0, b.x1), clamp((PANEL_BOTTOM - y) / U, b.v0, b.v1 - 1e-6));
      const edge = within(x, y, box, 5);
      timber(board, u, v, out, 4.2);
      out.r *= 1.06; out.b *= 0.9;
      toward(out, SOOT, 0.42 * (1 - smoothstep(0, 24, edge)));
      out.h += 6 * round(edge, 6);
      out.cover = clamp(edge * clay.scale);
    });
  }

  // La tabla de la que nace la encía de arriba, y la de abajo.
  const beam = (box: Box, u0: number, v0: number, lift: number) => clay.lay(box, (x, y, out) => {
    const edge = within(x, y, box, 8) + (noise2(x * 0.02, y * 0.3, 21) - 0.5) * 2;
    timber(plank, (x - SIDE) * 0.0013 + u0, (y - box.y0) * 0.0026 + v0, out, 6);
    out.r *= 1.05; out.b *= 0.9;
    out.h += lift * round(edge, 11);
    toward(out, SOOT, 0.4 * (1 - smoothstep(0, 13, edge)));
    out.cover = clamp(edge * clay.scale);
  });
  beam({ x0: SIDE, y0: PANEL_BOTTOM + 1, x1: W - SIDE, y1: PANEL_BOTTOM + STRIP + 8 }, 0.33, 0.61, 15);

  // El cuero junto a las teclas, el foso de las teclas y la tabla de abajo.
  clay.lay({ x0: SIDE, y0: KEYS_TOP + 8, x1: W - SIDE, y1: KEYS_BOTTOM + 40 }, (x, y, out) => { hide(x + 40, y + 70, out); shade(out, 0.94); out.h += 5; });
  clay.lay({ x0: KEYS_LEFT - 8, y0: KEYS_TOP - 24, x1: KEYS_RIGHT + 8, y1: KEYS_BOTTOM + 44 }, (x, y, out) => {
    [out.r, out.g, out.b] = PIT; out.h = -16;
    out.cover = clamp(within(x, y, { x0: KEYS_LEFT - 8, y0: KEYS_TOP - 24, x1: KEYS_RIGHT + 8, y1: KEYS_BOTTOM + 44 }, 10) * 0.4);
  });
  beam({ x0: SIDE, y0: FLOOR - BASE + 22, x1: W - SIDE, y1: FLOOR + 2 }, 0.1, 0.2, 13);

  // Tachuelas de latón, cantoneras de hierro y la cerradura.
  const dome = (cx: number, cy: number, r: number, tint: RGB, high: number) => clay.lay(around(cx, cy, r + 1), (x, y, out, under) => {
    const edge = r - Math.hypot(x - cx, y - cy);
    metal(x, y, tint, out);
    out.h += under + high * round(edge, r);
    out.cover = clamp(edge * clay.scale);
  });
  for (let i = 0; i < 5; i++) for (const x of [SIDE + 16 + i * 27, W - SIDE - 16 - i * 14]) if (x < KEYS_LEFT - 14 || x > KEYS_RIGHT + 14) dome(x, KEYS_BOTTOM + 6, 4.6, GOLD, 5);
  for (const side of [0, 1]) {
    const box = { x0: side ? W - SIDE + 2 : 0, y0: FLOOR - 54, x1: side ? W : SIDE - 2, y1: FLOOR + 3 };
    clay.lay(box, (x, y, out, under) => {
      const fx = side ? W - x : x, slant = y - (FLOOR - 48 + (fx - 8) * 0.34);
      const edge = Math.min(slant, fx - waist(y) + 1, SIDE - 2 - fx, FLOOR + 2 - y);
      metal(x, y, IRON, out);
      out.h += under * 0.9 + 5 * round(edge, 4);
      out.cover = clamp(edge * clay.scale);
    });
    for (const [dx, dy] of [[20, 30], [48, 18]]) dome(side ? W - dx : dx, FLOOR - dy, 4, IRON, 4);
  }
  for (const cx of STRAPS) {
    const outer = around(cx, LID - 7, 25, 14), inner = around(cx, LID - 9, 17, 6.5);
    clay.lay(outer, (x, y, out, under) => {
      const edge = Math.min(within(x, y, outer, 7), -within(x, y, inner, 3));
      metal(x, y, GOLD, out);
      out.h += Math.max(under, 10) + 8 * round(edge, 4);
      out.cover = clamp(edge * clay.scale);
    });
  }
  const plate = around(LOCK.x, LOCK.y, 27, 34);
  clay.lay(plate, (x, y, out, under) => {
    const hole = Math.min(Math.hypot(x - LOCK.x, y - LOCK.y + 5) - 6, Math.max(Math.abs(x - LOCK.x) - 2.4 - (y - LOCK.y) * 0.13, Math.abs(y - LOCK.y - 6) - 11));
    const notch = Math.hypot(Math.abs(x - LOCK.x) - 27, Math.abs(y - LOCK.y) - 34) - 10;
    const edge = Math.min(within(x, y, plate, 3), notch);
    metal(x, y, GOLD, out);
    toward(out, [92, 58, 22], 0.45 * (1 - smoothstep(0, 7, edge)));
    out.h += under + 7 * round(edge, 4);
    if (hole < 0) { [out.r, out.g, out.b] = PIT; out.h = under - 10; out.gloss = 0; }
    out.cover = clamp(edge * clay.scale);
  });
  for (const [dx, dy] of [[-15, -24], [15, -24], [-15, 24], [15, 24]]) dome(LOCK.x + dx, LOCK.y + dy, 2.6, GOLD, 3);

  // Ranuras: lo que hay debajo de cada mando que se desliza.
  const slot = (box: Box, r: number) => clay.lay({ x0: box.x0 - 4, y0: box.y0 - 4, x1: box.x1 + 4, y1: box.y1 + 4 }, (x, y, out, under) => {
    const edge = within(x, y, box, r);
    [out.r, out.g, out.b] = PIT;
    out.h = under - 9;
    out.cover = clamp(edge * clay.scale + 0.5);
  });
  for (const p of PLACEMENTS) {
    const x = X(p.x), y = Y(p.v), k = p.scale ?? 1;
    if (p.kind === 'fader') slot({ x0: x - 4, y0: y - p.travel! * U - 8, x1: x + 4, y1: y + 8 }, 3);
    if (p.kind === 'wheel') slot(around(x, y, 19, 52), 4);
    if (p.kind === 'lever') slot(around(x, y, 7, 42), 6);
    if (p.kind === 'knob') clay.stain(x + 7, y + 10, 40 * k, 40 * k, SOOT, 0.85);
    if (p.kind === 'toggle' || p.kind === 'lever') clay.stain(x + 5, y + 7, 28 * k, 28 * k, SOOT, 0.8);
  }
  for (const b of PRESET_BUTTONS) clay.stain(X(b.x) + 5, Y(b.v) + 7, 29, 29, SOOT, 0.8);
  for (const i of [0, 1]) slot(around(CHEEK_WHEEL.x(i), CHEEK_WHEEL.y, CHEEK_WHEEL.w / 2 + 5, CHEEK_WHEEL.h / 2 + 2), 6);

  for (const [sx, sv] of SCREWS) {
    const cx = X(sx), cy = Y(sv);
    clay.stain(cx + 2, cy + 3, 13, 13, SOOT, 0.7);
    clay.lay(around(cx, cy, 9), (x, y, out, under) => {
      const d = Math.hypot(x - cx, y - cy), a = Math.atan2(y - cy, x - cx) + sx * 7;
      const hex = d * Math.cos(((a % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3) - Math.PI / 6);
      metal(x, y, IRON, out);
      out.h += under + 5.5 * round(8 - d, 7);
      if (hex < 3) { shade(out, 0.35); out.h -= 4; }
      out.cover = clamp((8 - d) * clay.scale);
    });
  }

  // La carne del panel: las mismas formas que en 3D, vistas de frente.
  for (const { flesh, min, max, top } of panelLumps()) {
    const cx = (min[0] + max[0]) / 2, cy = (min[1] + max[1]) / 2;
    clay.stain(X(cx), Y(cy), (max[0] - min[0]) * U * 0.62, (max[1] - min[1]) * U * 0.62, BLUSH, 0.75);
    const skin = rooted(flesh);
    clay.lay({ x0: X(min[0]), y0: Y(max[1]), x1: X(max[0]), y1: Y(min[1]) }, (px, py, out, under) => {
      const x = (px - SIDE) / U - w2, y = (PANEL_BOTTOM - py) / U;
      // Baja en línea recta hasta tocar la piel.
      let z = top;
      for (let i = 0; i < 40 && z > 0.004; i++) { const d = skin(x, y, z); if (d < 0.003) break; z -= Math.max(0.004, d * 0.8); }
      const far = flesh(x, y, Math.max(z, 0.007));
      const meat = 1 - smoothstep(0.012, 0.07, far + (noise2(x * 11, y * 11, 6) - 0.5) * 0.04);
      if (meat <= 0) { out.cover = 0; return; }
      wax(x, y, z, clamp(0.35 - z * 1.6) * 0.8, out);
      out.h = under + Math.max(0, z) * 62;
      out.cover = meat;
    });
  }
  clay.wash({ x0: SIDE, y0: PANEL_BOTTOM, x1: W - SIDE, y1: KEYS_TOP + 20 }, (x, y) => 0.75 * bump((y - gumLine(true, x)) / 34) * smoothstep(KEYS_LEFT - 60, KEYS_LEFT + 20, x) * smoothstep(KEYS_RIGHT + 60, KEYS_RIGHT - 20, x), BLUSH);
  clay.wash({ x0: SIDE, y0: KEYS_BOTTOM, x1: W - SIDE, y1: FLOOR }, (x, y) => 0.7 * bump((y - gumLine(false, x)) / 32) * smoothstep(KEYS_LEFT - 60, KEYS_LEFT + 20, x) * smoothstep(KEYS_RIGHT + 60, KEYS_RIGHT - 20, x), BLUSH);
};

/** Un bulto redondo visto de frente: su altura, o 0 fuera. */
const mound = (x: number, y: number, rx: number, ry: number, rz: number) => {
  const d = (x / rx) ** 2 + (y / ry) ** 2;
  return d >= 1 ? 0 : rz * Math.pow(1 - d, 0.8);
};
/** Suma blanda de alturas: dos bultos que se tocan se funden. */
const melt = (a: number, b: number) => (a <= 0 ? b : b <= 0 ? a : Math.cbrt(a ** 3 + b ** 3));

const carveJaw = (clay: Clay, upper: boolean) => {
  const teeth = TEETH[upper ? 'upper' : 'lower'], way = upper ? 1 : -1;
  const bone = bonePainter(19, 0.65);
  const rootOf = (t: Tooth) => gumLine(upper, t.x) + way * 5;
  const close = (x: number) => teeth.filter((t) => Math.abs(t.x - x) < 62);
  const columns = new Map<number, Tooth[]>();
  const near = (x: number) => { const key = Math.round(x / 8); let list = columns.get(key); if (!list) { list = close(key * 8); columns.set(key, list); } return list; };

  const gum = (x: number, y: number) => {
    const line = gumLine(upper, x), big = bump((x - (KEYS_LEFT + KEYS_WIDTH * 0.5)) / 330);
    // En las comisuras se cierra en redondo.
    const past = Math.max(0, KEYS_LEFT + 4 - x, x - KEYS_RIGHT + 4);
    let h = mound(past, y - line, 24, 16 + 5 * big, 19 + 4 * big);
    for (const t of near(x)) {
      const dx = x - t.x, root = rootOf(t);
      // El lóbulo que empuja la raíz, el cuello que abraza el diente y el pico entre los dos.
      h = melt(h, mound(dx + t.lean * 30, y - line + way * (8 + t.length * 0.12), t.width * 0.4 + 12, 17 + t.length * 0.2, 13 + t.width * 0.1));
      h = melt(h, mound(dx, y - root - way * 2, t.width * 0.66 + 12, 15 + t.length * 0.08, 19 + t.width * 0.2));
    }
    return h > 0 ? h + (noise2(x * 0.045, y * 0.045, 2) - 0.5) * 6 + (noise2(x * 0.12, y * 0.12, 6) - 0.5) * 2.4 : h;
  };

  const { box } = clay;
  if (!upper) for (const side of [0, 1]) {
    // Las comisuras: un cordón de carne que une las dos encías.
    const cx = side ? KEYS_RIGHT + 6 : KEYS_LEFT - 6;
    clay.lay({ x0: cx - 26, y0: box.y0, x1: cx + 26, y1: KEYS_BOTTOM + 40 }, (x, y, out) => {
      const t = clamp((y - KEYS_TOP) / KEYBED_SPAN);
      const r = 8.5 + 9 * (2 * t - 1) ** 4 + (noise2(3, y * 0.05, 9 + side) - 0.5) * 3;
      const d = Math.abs(x - cx - (noise2(7, y * 0.02, 5 + side) - 0.5) * 7) / r;
      if (d >= 1) { out.cover = 0; return; }
      wax(x / U, y / U, 0, 0.25 * d, out);
      out.h = 4 + r * 1.3 * Math.sqrt(1 - d * d);
      out.cover = clamp((1 - d) * r * clay.scale);
    });
  }

  clay.lay(box, (x, y, out) => {
    const h = gum(x, y);
    if (h <= 0) { out.cover = 0; return; }
    let dark = 0;
    // Aguada oscura donde el diente sale de la carne.
    for (const t of near(x)) dark = Math.max(dark, bump(Math.hypot((x - t.x) / (t.width * 0.62), (y - rootOf(t) - way * 13) / 9)));
    wax(x / U, y / U, h / 60, clamp(0.62 * dark + 0.45 * (1 - clamp(h / 12))), out);
    out.h = h;
    out.cover = clamp((h - 2.5) * 0.45);
  });

  for (const t of teeth) {
    const root = rootOf(t), reach = t.length + 6;
    clay.lay({ x0: t.x - t.width, x1: t.x + t.width, y0: upper ? root : root - reach, y1: upper ? root + reach : root }, (x, y, out, under) => {
      const k = ((y - root) * way) / reach;
      if (k < 0 || k >= 1) { out.cover = 0; return; }
      const belly = lerp(0.8, 1, smoothstep(0, 0.32, k)) * Math.pow(1 - Math.pow(k, 2.1), 0.8);
      const half = Math.max(0.4, (t.width / 2) * belly), nx = (x - t.x - t.lean * k * k * reach) / half;
      if (Math.abs(nx) >= 1) { out.cover = 0; return; }
      bone(wrap(nx * 0.12 + t.seed * 0.31), wrap(k * reach * 0.0042 + t.seed * 0.17), out);
      toward(out, [142, 92, 50], 0.62 * (1 - smoothstep(0.08, 0.5, k)));
      out.g *= 0.97; out.b *= 0.88;
      out.h = 9 + 5 * k + half * 1.15 * Math.sqrt(1 - nx * nx) + out.h * 1.4;
      out.gloss = 0.5; out.wax = 0.45;
      // Sale de debajo del cuello de encía.
      out.cover = clamp((1 - Math.abs(nx)) * half * clay.scale) * smoothstep(-2, 2, out.h - under) * clamp((1 - k) * reach * clay.scale * 0.6);
    });
  }
};
const KEYBED_SPAN = KEYS_BOTTOM - KEYS_TOP;

const carveTile = (clay: Clay, wall: boolean) => {
  const { box } = clay, paint = wall ? stonePainter(61) : plankPainter();
  clay.lay(box, (x, y, out) => {
    paint(x / box.x1, y / box.y1, out);
    out.h *= wall ? 8 : 6;
    // La luz es de velas, y apenas llega al fondo.
    if (wall) { out.r *= 0.95; out.g *= 0.8; out.b *= 0.6; } else { out.r *= 0.8; out.g *= 0.57; out.b *= 0.4; }
  });
};

/** Las manchas del hueso de las teclas, cada una con las suyas. Se multiplican sobre el dibujo: el blanco no mancha. */
const stainIvory = (scale: number): Slab => {
  const box = PARTS.ivory, bone = bonePainter(23, 0.5);
  const width = Math.round((box.x1 - box.x0) * scale), height = Math.round((box.y1 - box.y0) * scale);
  const data = new Uint8ClampedArray(width * height * 4);
  const out = { r: 0, g: 0, b: 0, h: 0, rough: 0 };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const px = x / scale, key = Math.floor(px / KEY_STEP), q = (y * width + x) * 4;
    bone(wrap((px - key * KEY_STEP) / 260 + key * 0.37), wrap(y / scale / 420 + key * 0.23), out);
    data[q] = (out.r / 240) * 255; data[q + 1] = (out.g / 224) * 255; data[q + 2] = (out.b / 192) * 255; data[q + 3] = 255;
  }
  return { ...box, data, width, height };
};

/** Talla una pieza. Tarda: mejor fuera del hilo de la página. */
export const carve = (part: Part, scale: number): Slab => {
  if (part === 'ivory') return stainIvory(scale);
  const clay = new Clay(PARTS[part], scale);
  if (part === 'body') carveBody(clay);
  else if (part === 'upper' || part === 'lower') carveJaw(clay, part === 'upper');
  else carveTile(clay, part === 'wall');
  return clay.light();
};

