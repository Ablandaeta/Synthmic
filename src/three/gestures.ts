import type { MoodName } from '@/synth/Mood';
import { lerp, smoothstep } from './noise';

// Cómo se mueve el cuerpo en cada humor. Son funciones del tiempo, sin estado ni 3D:
// la escena las sigue con muelles, así pasar de un humor a otro nunca da un salto.

export interface Gesture {
  /** La tapa como cabeza (rad): inclinar a un lado, girar, cabecear. */
  lean: number;
  twist: number;
  nod: number;
  /** Cuánto se hunde el lomo. */
  sag: number;
  stretch: number;
  /** Párpado de arriba: 0 cerrado, 1 abierto. */
  lids: number;
  gape: number;
  /** Adónde mira (rad: giro, altura). null: a ti, o a la tecla que suena. */
  look: [number, number] | null;
  /** La punta de la lengua golpea la mesa, 0..1. */
  tap: number;
}

const REST: Gesture = { lean: 0, twist: 0, nod: 0, sag: 0, stretch: 0, lids: 1, gape: 0, look: null, tap: 0 };

/** Un golpe entre `a` y `b` que sube y baja suave. */
const swell = (p: number, a: number, b: number) => smoothstep(a, (a + b) / 2, p) * (1 - smoothstep((a + b) / 2, b, p));

export const NOD = 5.6; // s que tarda en vencerle el sueño
export const SULK = 11; // s de un aburrimiento completo

const MOVES: Record<MoodName, (t: number) => Partial<Gesture>> = {
  asleep: () => ({ lids: 0 }),

  // Se le cierra todo a la vez, cabecea… y se despierta de un respingo.
  sleepy: (t) => {
    const p = (t % NOD) / NOD;
    const sink = smoothstep(0.08, 0.74, p) * (1 - smoothstep(0.76, 0.8, p));
    const start = swell(p, 0.76, 0.98);
    return {
      nod: 0.015 + 0.085 * sink - 0.03 * start, sag: 0.12 + 0.36 * sink, lean: 0.045 * sink, stretch: 0.02 * start,
      lids: lerp(0.56, 0, smoothstep(0.1, 0.62, p) * (1 - smoothstep(0.76, 0.8, p))) + 0.42 * start,
      gape: 0.1 + 0.42 * sink, look: [0.1, lerp(-0.12, -0.42, sink)],
    };
  },

  calm: (t) => ({ lean: 0.02 * Math.sin(t * 0.55), twist: 0.022 * Math.sin(t * 0.37 + 1), nod: 0.01 * Math.sin(t * 0.8) }),

  happy: (t) => ({ lean: 0.055 * Math.sin(t * 4.4), twist: 0.025 * Math.sin(t * 2.2), stretch: 0.02 * Math.abs(Math.sin(t * 4.4)), nod: -0.015 }),

  angry: (t) => ({ lean: 0.03 * Math.sin(t * 2.7), twist: 0.045 * Math.sin(t * 1.9), nod: 0.05 + 0.02 * Math.sin(t * 5.1), stretch: 0.02 }),

  // Se apoya de lado, mira a otra parte, pone los ojos en blanco, tamborilea y suspira.
  bored: (t) => {
    const p = (t % SULK) / SULK;
    const other = Math.floor(t / SULK) % 2 ? -1 : 1;
    const lean = lerp(-1, 1, smoothstep(0, 0.09, p)) * other;
    const roll = smoothstep(0.42, 0.46, p) * (1 - smoothstep(0.6, 0.64, p));
    const sweep = smoothstep(0.44, 0.62, p);
    const sigh = swell(p, 0.68, 0.84);
    const away: [number, number] = p < 0.24 ? [0.72 * other, 0.04] : [-0.5 * other, 0.2];
    return {
      lean: 0.075 * lean, twist: 0.05 * lean, sag: 0.06 + 0.16 * sigh, stretch: 0.03 * swell(p, 0.6, 0.72) - 0.035 * sigh,
      // Los ojos en blanco dan la vuelta por arriba, con el párpado levantado.
      look: [lerp(away[0], lerp(-0.6, 0.6, sweep) * other, roll), lerp(away[1], 0.62 * Math.sin(sweep * Math.PI), roll)],
      lids: 1 + 0.5 * roll, gape: 0.3 * sigh,
      tap: smoothstep(0.1, 0.13, p) * (1 - smoothstep(0.38, 0.41, p)),
    };
  },
};

/** El gesto de un humor cuando lleva `t` segundos en él. */
export const gestureOf = (mood: MoodName, t: number): Gesture => ({ ...REST, ...MOVES[mood](t) });

/** Muelle amortiguado: se pasa de largo un poco y vuelve, como una masa blanda. */
export class Spring {
  value: number;
  speed = 0;
  private stiff: number;
  private damping: number;

  /** `bounce` 0: no se pasa. 1: no para nunca. */
  constructor(value: number, stiff: number, bounce: number) {
    this.value = value;
    this.stiff = stiff;
    this.damping = 2 * Math.sqrt(stiff) * (1 - bounce);
  }

  step(goal: number, dt: number) {
    // Pasos cortos: con el navegador lento, un muelle rígido explotaría.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.speed += ((goal - this.value) * this.stiff - this.speed * this.damping) * h;
      this.value += this.speed * h;
    }
    return this.value;
  }
}

const CLOSE = 0.075, HOLD = 0.04, OPEN = 0.2;
export const BLINK = CLOSE + HOLD + OPEN;

/** Un parpadeo: cae de golpe y se levanta con pereza. 0 abierto, 1 cerrado. */
export const blinkAt = (t: number) => {
  if (t < 0 || t > BLINK) return 0;
  if (t < CLOSE) return smoothstep(0, CLOSE, t);
  const up = Math.max(0, t - CLOSE - HOLD) / OPEN;
  return (1 - up) ** 2;
};
