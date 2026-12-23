// El carácter del mimic. No sabe nada de 3D ni de audio: escucha cómo tocas,
// decide cómo se siente y publica una "sensación" que el cuerpo y el motor traducen.

export type MoodName = 'asleep' | 'sleepy' | 'calm' | 'happy' | 'angry' | 'bored';

export interface Feeling {
  title: string;
  /** Qué le hace al sonido, o cómo sacarlo de ahí. */
  line: string;
  sound: {
    /** Distorsión, 0..1. */
    drive: number;
    /** Qué tan abierto deja el sonido, en Hz. */
    shade: number;
    /** Brillo de más o de menos, en dB. */
    shine: number;
    /** Afinación que se le cae, en cents. */
    droop: number;
    /** Vibrato propio, en cents. */
    wobble: number;
  };
  body: {
    /** 0: parece un mueble. 1: dientes, encías y ojos fuera. */
    wake: number;
    /** 0: líneas rectas. 1: el mueble se curva entero. */
    pose: number;
    /** Párpado de arriba y de abajo: 0 cerrado, 1 abierto. */
    lids: number;
    under: number;
    /** Ceño: + fruncido, − alicaído. */
    slant: number;
    pupil: number;
    breathRate: number;
    breathDepth: number;
    shake: number;
    gape: number;
    /** Comisuras: + sonríe, − puchero. */
    grin: number;
    /** Inquietud de la lengua. */
    lash: number;
    iris: string;
  };
}

const OPEN = 20000;

export const FEELINGS: Record<MoodName, Feeling> = {
  asleep: {
    title: 'Asleep', line: 'Just furniture. Press a key to wake it.',
    sound: { drive: 0, shade: 700, shine: -12, droop: -60, wobble: 0 },
    body: { wake: 0, pose: 0, lids: 0, under: 0.3, slant: 0, pupil: 0.2, breathRate: 0.6, breathDepth: 0.5, shake: 0, gape: 0, grin: 0, lash: 0, iris: '#ffffff' },
  },
  sleepy: {
    title: 'Sleepy', line: 'The sound goes dark and sinks a little.',
    sound: { drive: 0, shade: 800, shine: -12, droop: -14, wobble: 5 },
    body: { wake: 0.92, pose: 0.62, lids: 1, under: 0.72, slant: -0.22, pupil: 0.6, breathRate: 0.8, breathDepth: 1.5, shake: 0, gape: 0, grin: 0, lash: 0, iris: '#d9dcb8' },
  },
  calm: {
    title: 'Calm', line: 'Your sound, untouched.',
    sound: { drive: 0, shade: OPEN, shine: 0, droop: 0, wobble: 0 },
    body: { wake: 1, pose: 1, lids: 0.96, under: 1, slant: 0, pupil: 0.24, breathRate: 1.25, breathDepth: 1, shake: 0, gape: 0, grin: 0, lash: 0.05, iris: '#ffffff' },
  },
  happy: {
    title: 'Happy', line: 'Brighter, with a wag in the pitch.',
    sound: { drive: 0, shade: OPEN, shine: 9, droop: 0, wobble: 7 },
    body: { wake: 1, pose: 1.08, lids: 1.12, under: 0.62, slant: 0, pupil: 0.9, breathRate: 1.7, breathDepth: 1.1, shake: 0, gape: 0.12, grin: 0.75, lash: 0.4, iris: '#ffffff' },
  },
  angry: {
    title: 'Angry', line: 'It growls over your sound. Slow down to soothe it.',
    sound: { drive: 0.85, shade: OPEN, shine: 2, droop: -8, wobble: 12 },
    body: { wake: 1, pose: 1.3, lids: 0.74, under: 0.66, slant: 0.52, pupil: 0, breathRate: 4.2, breathDepth: 1.7, shake: 0.7, gape: 0.5, grin: 0.35, lash: 0.75, iris: '#ff5a2c' },
  },
  bored: {
    title: 'Bored', line: 'Rolling its eyes. Play something.',
    sound: { drive: 0, shade: OPEN, shine: 0, droop: 0, wobble: 0 },
    body: { wake: 1, pose: 0.8, lids: 0.52, under: 0.94, slant: 0, pupil: 0.14, breathRate: 0.95, breathDepth: 0.8, shake: 0, gape: 0, grin: -0.5, lash: 0, iris: '#ffffff' },
  },
};

/** Segundos sin que pase nada hasta aburrirse y hasta dormirse. */
export const BORED_AFTER = 14;
export const ASLEEP_AFTER = 45;

const MEMORY = 2.5; // s que recuerda al medir la velocidad
const CHORD = 0.05; // notas más juntas que esto son un acorde, no golpes
const FURIOUS = 5.5; // notas por segundo que ya molestan

const toward = (value: number, up: boolean, rise: number, fall: number, dt: number) =>
  Math.min(1, Math.max(0, value + (up ? dt / rise : -dt / fall)));

export class Mood {
  name: MoodName = 'calm';
  private clock = 0;
  private rate = 0;
  private idle = 0;
  private lastNote = -Infinity;
  /** Rabia, disfrute y modorra acumuladas, 0..1. */
  private heat = 0;
  private joy = 0;
  private lull = 0;
  private forced: { name: MoodName; until: number } | null = null;
  private listeners = new Set<() => void>();

  get feeling() {
    return FEELINGS[this.name];
  }

  /** Alguien tocó una tecla. Los golpes fuertes cuentan más y las caricias lo calman. */
  note(velocity = 0.75) {
    const chord = this.clock - this.lastNote < CHORD;
    this.rate += ((chord ? 0.2 : 1) * (0.55 + 0.6 * velocity)) / MEMORY;
    if (velocity < 0.5) this.heat = Math.max(0, this.heat - 0.05);
    this.lastNote = this.clock;
    this.idle = 0;
    // Tocar siempre rompe un humor forzado de siesta: nadie duerme con eso.
    if (this.forced?.name === 'asleep') this.forced = null;
  }

  /** Le hicieron algo: tirarle de la lengua lo enfada; el dado solo lo despierta. */
  poke(anger = 0) {
    this.heat = Math.min(1, this.heat + anger);
    this.idle = 0;
  }

  /** Le dieron de comer: se le pasa el enfado y se pone contento. */
  treat() {
    this.heat *= 0.3;
    this.joy = 1;
    this.idle = 0;
  }

  /** Hay alguien cerca. Dormido no se entera. */
  notice() {
    if (this.name !== 'asleep') this.idle = 0;
  }

  /** Lo pone de un humor durante unos segundos, digan lo que digan las teclas. */
  force(name: MoodName, seconds = 12) {
    this.forced = { name, until: this.clock + seconds };
    this.idle = 0;
    this.settle();
  }

  /** Avanza el tiempo. `busy`: hay alguna tecla apretada. */
  update(dt: number, busy: boolean) {
    this.clock += dt;
    this.rate *= Math.exp(-dt / MEMORY);
    this.idle = busy ? 0 : this.idle + dt;
    const recent = busy || this.clock - this.lastNote < 6;
    this.heat = Math.min(1, Math.max(0, this.heat + (this.rate > FURIOUS ? (this.rate - FURIOUS) * 0.12 : -0.09) * dt));
    this.joy = toward(this.joy, this.rate > 0.9 && this.rate <= FURIOUS, 9, 7, dt);
    this.lull = toward(this.lull, recent && this.rate < 0.75, 15, 4, dt);
    if (this.forced && this.clock > this.forced.until) this.forced = null;
    this.settle();
  }

  subscribe = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };

  private settle() {
    const next = this.forced?.name ?? this.decide();
    if (next === this.name) return;
    this.name = next;
    this.listeners.forEach((listen) => listen());
  }

  private decide(): MoodName {
    // Cuesta más entrar en un humor que quedarse en él: así no parpadea entre dos.
    if (this.heat > (this.name === 'angry' ? 0.2 : 0.6)) return 'angry';
    if (this.idle > ASLEEP_AFTER) return 'asleep';
    if (this.idle > BORED_AFTER) return 'bored';
    if (this.joy > (this.name === 'happy' ? 0.35 : 0.95)) return 'happy';
    if (this.lull > (this.name === 'sleepy' ? 0.3 : 0.95)) return 'sleepy';
    return 'calm';
  }
}
