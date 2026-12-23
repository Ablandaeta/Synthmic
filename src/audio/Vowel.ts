// La boca como filtro. Una vocal es una garganta que resuena en tres sitios a la vez:
//   input ─┬─► limpio ──────────────────────────┬─► output
//          ├─► formante 1 ─┐                    │
//          ├─► formante 2 ─┼─► habla ───────────┘
//          ├─► formante 3 ─┤
//          └─► pecho ──────┘

type Formant = [hertz: number, gain: number];
const OOH: Formant[] = [[310, 1], [870, 0.34], [2240, 0.05]];
const AAH: Formant[] = [[730, 1], [1090, 0.72], [2440, 0.16]];
const EEH: Formant[] = [[280, 0.9], [2250, 0.55], [3010, 0.4]];
const Q = [5, 9, 12];
// Las formantes dejan pasar solo tres rendijas del sonido: hay que devolverle el cuerpo.
const MAKEUP = 2.1;

/** Las tres resonancias a mitad de camino entre vocales: 0 «u», 0.5 «a», 1 «i». */
export const formantsAt = (shape: number): Formant[] => {
  const t = Math.min(1, Math.max(0, shape)) * 2;
  const [from, to, k] = t < 1 ? [OOH, AAH, t] : [AAH, EEH, t - 1];
  // El oído mide por octavas: se camina en logaritmo.
  return from.map(([hz, gain], i) => [hz * Math.pow(to[i][0] / hz, k), gain + (to[i][1] - gain) * k]);
};

/** Cómo se ponen los labios para esa vocal, 0..1 cada gesto. */
export const lipsAt = (shape: number) => {
  const t = Math.min(1, Math.max(0, shape));
  return { pucker: Math.max(0, 1 - t * 2.4), gape: Math.max(0, 1 - Math.abs(t - 0.5) * 2.4), grin: Math.max(0, (t - 0.55) / 0.45) };
};

export class Vowel {
  readonly input: GainNode;
  readonly output: GainNode;
  private ctx: AudioContext;
  private clean: GainNode;
  private talk: GainNode;
  private bands: { filter: BiquadFilterNode; gain: GainNode }[];

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.clean = ctx.createGain();
    this.talk = ctx.createGain();
    this.talk.gain.value = 0;
    this.input.connect(this.clean);
    this.clean.connect(this.output);
    this.talk.connect(this.output);
    this.bands = formantsAt(0).map(([hz, level], i) => {
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = Q[i];
      gain.gain.value = level;
      this.input.connect(filter);
      filter.connect(gain);
      gain.connect(this.talk);
      return { filter, gain };
    });
    const chest = ctx.createBiquadFilter(), body = ctx.createGain();
    chest.type = 'lowpass';
    chest.frequency.value = 170;
    body.gain.value = 0.3;
    this.input.connect(chest);
    chest.connect(body);
    body.connect(this.talk);
  }

  connectOutput(destination: AudioNode) {
    this.output.connect(destination);
  }

  /** 0: no habla. 1: solo se oye su boca. */
  setTalk(amount: number) {
    const now = this.ctx.currentTime;
    this.clean.gain.setTargetAtTime(Math.cos((amount * Math.PI) / 2), now, 0.03);
    this.talk.gain.setTargetAtTime(Math.sin((amount * Math.PI) / 2) * MAKEUP, now, 0.03);
  }

  /** 0 «u», 0.5 «a», 1 «i». */
  setShape(shape: number) {
    const now = this.ctx.currentTime;
    formantsAt(shape).forEach(([hz, level], i) => {
      this.bands[i].filter.frequency.setTargetAtTime(hz, now, 0.03);
      this.bands[i].gain.gain.setTargetAtTime(level, now, 0.03);
    });
  }
}
