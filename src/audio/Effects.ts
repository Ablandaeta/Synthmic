// Cuatro caminos en paralelo hacia la salida:
//   input ─┬─► seco ───────────────────────────────────────────► output
//          ├─► coro: dos copias que flotan, una en cada oído ──►
//          ├─► eco izquierdo ⇄ eco derecho ────────────────────►
//          └─► cueva: del armario a la caverna ────────────────►

const ECHO_TIME = 0.34;
const ECHO_FEEDBACK = 0.45;

export interface Room { name: string; seconds: number; /** Hueco antes de la primera pared, s. */ gap: number; /** Lo opaca que es, 0..1. */ damp: number }

/** De dentro de un armario a una caverna: la rueda Cave recorre estas salas en orden. */
export const ROOMS: Room[] = [
  { name: 'cupboard', seconds: 0.28, gap: 0.001, damp: 0.35 },
  { name: 'cellar', seconds: 1.1, gap: 0.009, damp: 0.5 },
  { name: 'crypt', seconds: 2.7, gap: 0.022, damp: 0.42 },
  { name: 'cavern', seconds: 6, gap: 0.055, damp: 0.6 },
];

/** Cuánto suena cada sala en cada punto de la rueda. Entre dos salas, se funden. */
export const roomsAt = (amount: number): number[] => {
  const at = Math.min(ROOMS.length - 1, Math.max(0, amount * ROOMS.length - 1));
  const wet = amount < 0.25 ? amount * 4 * 0.6 : 0.6 + ((amount - 0.25) / 0.75) * 0.45;
  return ROOMS.map((_, i) => {
    const far = Math.abs(i - at);
    return far >= 1 ? 0 : Math.cos((far * Math.PI) / 2) * wet;
  });
};

/** En qué sala estás, para enseñarlo junto al control. */
export const roomName = (amount: number) => (amount < 0.02 ? 'open air' : ROOMS[Math.round(Math.max(0, amount * ROOMS.length - 1))].name);

export class Effects {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private ctx: AudioContext;
  private echoGain: GainNode;
  private chorusGain: GainNode;
  private pans: [StereoPannerNode, StereoPannerNode];
  private wet = { echo: 0, width: 0, cave: 0 };
  private rooms: ({ gain: GainNode; convolver: ConvolverNode; open: boolean; level: number } | null)[] = ROOMS.map(() => null);

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.input.connect(this.output);

    // Eco de lado a lado: cada repetición pasa por un filtro, vuelve más oscura y cambia de oído.
    this.echoGain = ctx.createGain();
    this.echoGain.gain.value = 0;
    this.echoGain.connect(this.output);
    const sides = [0, 1].map(() => {
      const delay = ctx.createDelay(1), tone = ctx.createBiquadFilter(), feedback = ctx.createGain(), pan = ctx.createStereoPanner();
      delay.delayTime.value = ECHO_TIME;
      tone.type = 'lowpass';
      tone.frequency.value = 2400;
      feedback.gain.value = ECHO_FEEDBACK;
      delay.connect(tone);
      tone.connect(feedback);
      tone.connect(pan);
      pan.connect(this.echoGain);
      return { delay, feedback, pan };
    });
    this.input.connect(sides[0].delay);
    sides[0].feedback.connect(sides[1].delay);
    sides[1].feedback.connect(sides[0].delay);
    this.pans = [sides[0].pan, sides[1].pan];

    // Coro: el retraso de cada copia sube cuando el de la otra baja.
    this.chorusGain = ctx.createGain();
    this.chorusGain.gain.value = 0;
    this.chorusGain.connect(this.output);
    const drift = ctx.createOscillator();
    drift.frequency.value = 0.55;
    [-1, 1].forEach((side) => {
      const delay = ctx.createDelay(0.1), depth = ctx.createGain(), pan = ctx.createStereoPanner();
      delay.delayTime.value = side < 0 ? 0.013 : 0.019;
      depth.gain.value = 0.0026 * side;
      pan.pan.value = side;
      drift.connect(depth);
      depth.connect(delay.delayTime);
      this.input.connect(delay);
      delay.connect(pan);
      pan.connect(this.chorusGain);
    });
    drift.start();
  }

  connectOutput(destination: AudioNode) {
    this.output.connect(destination);
  }

  /** 0 (seco) a 1. */
  setEcho(amount: number) {
    this.echoGain.gain.setTargetAtTime(amount * 0.7, this.ctx.currentTime, 0.05);
    this.makeRoom({ echo: amount });
  }

  /** 0: todo al centro. 1: de oreja a oreja. */
  setWidth(amount: number) {
    const now = this.ctx.currentTime;
    this.chorusGain.gain.setTargetAtTime(amount * 0.75, now, 0.05);
    this.pans.forEach((p, i) => p.pan.setTargetAtTime(i ? amount : -amount, now, 0.05));
    this.makeRoom({ width: amount });
  }

  /** 0 (al aire) a 1 (la caverna). */
  setCave(amount: number) {
    this.makeRoom({ cave: amount });
    roomsAt(amount).forEach((level, i) => {
      // Cada sala se construye la primera vez que entras, y se cierra al salir: así no gasta.
      let room = this.rooms[i];
      if (!room) {
        if (!level) return;
        const gain = this.ctx.createGain(), convolver = this.ctx.createConvolver();
        gain.gain.value = 0;
        convolver.buffer = this.build(ROOMS[i]);
        convolver.connect(gain);
        gain.connect(this.output);
        room = this.rooms[i] = { gain, convolver, open: false, level: 0 };
      }
      const { gain, convolver } = room, here = room;
      here.level = level;
      if (level && !here.open) { this.input.connect(convolver); here.open = true; }
      gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.06);
      if (!level && here.open) {
        setTimeout(() => { if (!here.level && here.open) { this.input.disconnect(convolver); here.open = false; } }, 600);
      }
    });
  }

  /** Los efectos se suman a la nota: se baja todo un poco para que no choque con el limitador. */
  private makeRoom(change: Partial<Effects['wet']>) {
    this.wet = { ...this.wet, ...change };
    const { echo, width, cave } = this.wet;
    this.output.gain.setTargetAtTime(1 / (1 + echo * 0.1 + width * 0.25 + cave * 0.45), this.ctx.currentTime, 0.08);
  }

  /** Ruido que se apaga. Las primeras paredes devuelven golpes sueltos; el resto se va oscureciendo. */
  private build({ seconds, gap, damp }: Room) {
    const { sampleRate } = this.ctx;
    const length = Math.floor(sampleRate * seconds), start = Math.floor(sampleRate * gap);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = start; i < length; i++) {
        const t = (i - start) / (length - start);
        const open = (1 - damp) * Math.pow(1 - t, 2) + 0.05;
        low += (Math.random() * 2 - 1 - low) * open;
        // Cae 60 dB en total, y al final se cierra del todo para no cortar en seco.
        data[i] = low * Math.pow(10, -3 * t) * Math.min(1, (1 - t) * 12);
      }
      for (let wall = 1; wall <= 5; wall++) {
        const at = start + Math.floor(sampleRate * gap * (wall * 0.9 + channel * 0.37 + Math.random() * 0.3));
        if (at < length) data[at] += (wall % 2 ? 1 : -1) * 0.7 / wall;
      }
    }
    return buffer;
  }
}
