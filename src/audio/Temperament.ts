// El humor del mimic, hecho sonido. Va entre el EQ y los efectos:
//   input ─► sombra (lowpass) ─► brillo (highshelf) ─┬─► limpio ─────────┬─► output
//                        garganta (tanh) ─► temblor ─► gruñido ─────────┘

export interface Tint {
  /** Distorsión, 0..1. */
  drive: number;
  /** Corte del lowpass, en Hz. */
  shade: number;
  /** Ganancia de agudos, en dB. */
  shine: number;
}

// Fuerte a propósito: una saturación suave redondea el triángulo y lo deja más dulce, no más fiero.
const DRIVE = 18;
// Los rugidos raspan porque tiemblan entre 20 y 30 veces por segundo.
const RASP_HZ = 27;
// Los humores cambian despacio: un salto se oiría como un clic.
const GLIDE = 0.45;

export class Temperament {
  readonly input: BiquadFilterNode;
  readonly output: GainNode;
  private ctx: AudioContext;
  private shelf: BiquadFilterNode;
  private clean: GainNode;
  private growl: GainNode;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createBiquadFilter();
    this.input.type = 'lowpass';
    this.input.frequency.value = 20000;
    this.input.Q.value = 0.5;
    this.shelf = ctx.createBiquadFilter();
    this.shelf.type = 'highshelf';
    this.shelf.frequency.value = 1100; // más arriba, el triángulo ya no tiene nada que iluminar
    this.shelf.gain.value = 0;

    const throat = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 1024) * 2 - 1) * DRIVE);
    throat.curve = curve;
    // Sin oversampling a propósito: retrasa la señal, y al sumarla con la limpia se cancelan.
    throat.oversample = 'none';
    const rasp = ctx.createGain();
    rasp.gain.value = 0.62;
    const tremble = ctx.createOscillator();
    tremble.frequency.value = RASP_HZ;
    const depth = ctx.createGain();
    depth.gain.value = 0.38;
    tremble.connect(depth);
    depth.connect(rasp.gain);
    tremble.start();

    this.clean = ctx.createGain();
    this.growl = ctx.createGain();
    this.growl.gain.value = 0;
    this.output = ctx.createGain();

    this.input.connect(this.shelf);
    this.shelf.connect(this.clean);
    this.shelf.connect(throat);
    throat.connect(rasp);
    rasp.connect(this.growl);
    this.clean.connect(this.output);
    this.growl.connect(this.output);
  }

  connectOutput(destination: AudioNode) {
    this.output.connect(destination);
  }

  set({ drive, shade, shine }: Tint) {
    const now = this.ctx.currentTime;
    this.input.frequency.setTargetAtTime(shade, now, GLIDE);
    this.shelf.gain.setTargetAtTime(shine, now, GLIDE);
    // tanh sube mucho el nivel medio: el gruñido entra bajo para no gritar más, sino peor.
    this.clean.gain.setTargetAtTime(1 - drive * 0.7, now, GLIDE);
    this.growl.gain.setTargetAtTime(drive * 0.26, now, GLIDE);
  }
}
