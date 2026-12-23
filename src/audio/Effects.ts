// Dos efectos en paralelo con la señal seca:
//   input ─┬────────────────────────────► output
//          ├─► delay ⟲ (tono + feedback) ─► echoGain ─► output
//          └─► convolver ────────────────► caveGain ─► output

const ECHO_TIME = 0.34;
const ECHO_FEEDBACK = 0.45;
const CAVE_SECONDS = 3.2;

export class Effects {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private ctx: AudioContext;
  private echoGain: GainNode;
  private caveGain: GainNode;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.input.connect(this.output);

    // Eco: cada repetición pasa por un filtro y vuelve más oscura.
    const delay = ctx.createDelay(1);
    delay.delayTime.value = ECHO_TIME;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    const feedback = ctx.createGain();
    feedback.gain.value = ECHO_FEEDBACK;
    this.echoGain = ctx.createGain();
    this.echoGain.gain.value = 0;
    this.input.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    tone.connect(this.echoGain);
    this.echoGain.connect(this.output);

    // Cueva: convolución con una respuesta sintética de piedra húmeda.
    const cave = ctx.createConvolver();
    cave.buffer = this.createCave();
    this.caveGain = ctx.createGain();
    this.caveGain.gain.value = 0;
    this.input.connect(cave);
    cave.connect(this.caveGain);
    this.caveGain.connect(this.output);
  }

  connectOutput(destination: AudioNode) {
    this.output.connect(destination);
  }

  /** 0 (seco) a 1. */
  setEcho(amount: number) {
    this.echoGain.gain.setTargetAtTime(amount * 0.7, this.ctx.currentTime, 0.05);
  }

  /** 0 (seco) a 1. */
  setCave(amount: number) {
    this.caveGain.gain.setTargetAtTime(amount * 0.9, this.ctx.currentTime, 0.05);
  }

  /** Ruido que se apaga; el filtro se cierra con el tiempo como en una sala real. */
  private createCave() {
    const { sampleRate } = this.ctx;
    const length = Math.floor(sampleRate * CAVE_SECONDS);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const open = 0.55 * Math.pow(1 - t, 2) + 0.04;
        low += (Math.random() * 2 - 1 - low) * open;
        data[i] = low * Math.pow(1 - t, 3.2);
      }
    }
    return buffer;
  }
}
