import { chew, trim } from './chew';

// El estómago. Graba lo que suena antes de los efectos, lo mastica y lo devuelve al mismo sitio:
//   lo que tocas ─► cinta (worklet)        bucle ─► tripa (lowpass que gorgotea) ─► output

// La cinta corre en el hilo de audio y manda cada bloque de muestras. Va como texto porque un
// worklet se carga por URL, y así no depende de cómo empaquete los archivos cada herramienta.
const TAPE = `
class Tape extends AudioWorkletProcessor {
  constructor() { super(); this.on = true; this.port.onmessage = () => { this.on = false; }; }
  process([input]) {
    this.port.postMessage(input[0] ? input[0].slice() : new Float32Array(128));
    return this.on;
  }
}
registerProcessor('tape', Tape);
`;

export class Looper {
  readonly input: GainNode;
  readonly output: GainNode;
  private ctx: AudioContext;
  private belly: BiquadFilterNode;
  private loading: Promise<void> | null = null;
  private tape: AudioWorkletNode | null = null;
  private blocks: Float32Array[] = [];
  private loop: AudioBufferSourceNode | null = null;
  private phrase: Float32Array | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    // Desde dentro todo suena tapado, y la tripa se mueve.
    this.belly = ctx.createBiquadFilter();
    this.belly.type = 'lowpass';
    this.belly.frequency.value = 1500;
    this.belly.Q.value = 5;
    const gurgle = ctx.createOscillator(), depth = ctx.createGain();
    gurgle.frequency.value = 0.7;
    depth.gain.value = 1300; // cents
    gurgle.connect(depth);
    depth.connect(this.belly.detune);
    gurgle.start();
    this.belly.connect(this.output);
  }

  connectOutput(destination: AudioNode) {
    this.output.connect(destination);
  }

  /** Empieza a tragar. Falla si el navegador no tiene AudioWorklet. */
  async swallow() {
    this.loading ??= this.ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAPE], { type: 'text/javascript' })));
    await this.loading;
    this.spit();
    this.blocks = [];
    this.tape = new AudioWorkletNode(this.ctx, 'tape', { channelCount: 1, channelCountMode: 'explicit' });
    this.tape.port.onmessage = ({ data }: MessageEvent<Float32Array>) => { this.blocks.push(data); };
    this.input.connect(this.tape);
    this.tape.connect(this.ctx.destination); // no suena a nada, pero sin destino no corre
  }

  /** Cierra la boca y mastica en bucle. Devuelve los segundos que dura la frase, o 0 si no tragó nada. */
  chew(random = Math.random) {
    this.stopTape();
    const { sampleRate } = this.ctx;
    const tape = new Float32Array(this.blocks.reduce((n, b) => n + b.length, 0));
    let at = 0;
    for (const b of this.blocks) { tape.set(b, at); at += b.length; }
    this.blocks = [];
    this.phrase = trim(tape, sampleRate);
    if (!this.phrase) return 0;
    this.loop = this.play(chew(this.phrase, sampleRate, random));
    this.loop.loop = true;
    this.loop.connect(this.belly);
    this.loop.start();
    return this.phrase.length / sampleRate;
  }

  /** Lo echa todo de golpe: la frase sale cada vez más lenta y más grave, con un eructo encima. */
  burp() {
    const { phrase, ctx } = this;
    const now = ctx.currentTime;
    this.spit();
    if (!phrase) return;
    this.phrase = null;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.linearRampToValueAtTime(1, now + 0.03);
    out.gain.setTargetAtTime(0, now + 0.42, 0.09);
    out.connect(this.output);

    const last = this.play(phrase);
    last.playbackRate.setValueAtTime(2.4, now);
    last.playbackRate.exponentialRampToValueAtTime(0.3, now + 0.7);
    last.connect(out);
    last.start(now);
    last.stop(now + 1);

    const belch = ctx.createOscillator(), flutter = ctx.createOscillator(), depth = ctx.createGain(), throat = ctx.createBiquadFilter(), level = ctx.createGain();
    belch.type = 'sawtooth';
    belch.frequency.setValueAtTime(118, now);
    belch.frequency.exponentialRampToValueAtTime(52, now + 0.6);
    flutter.frequency.setValueAtTime(34, now);
    flutter.frequency.linearRampToValueAtTime(17, now + 0.6);
    level.gain.value = 0.3;
    depth.gain.value = 0.24;
    throat.type = 'bandpass';
    throat.Q.value = 2.2;
    throat.frequency.setValueAtTime(420, now);
    throat.frequency.linearRampToValueAtTime(760, now + 0.18);
    throat.frequency.linearRampToValueAtTime(300, now + 0.6);
    flutter.connect(depth);
    depth.connect(level.gain);
    belch.connect(throat);
    throat.connect(level);
    level.connect(out);
    for (const osc of [belch, flutter]) { osc.start(now); osc.stop(now + 1); }
    setTimeout(() => { out.disconnect(); }, 1200);
  }

  /** Calla el bucle sin ceremonia. */
  spit() {
    this.stopTape();
    this.loop?.stop();
    this.loop?.disconnect();
    this.loop = null;
  }

  private stopTape() {
    if (!this.tape) return;
    this.tape.port.postMessage('stop');
    this.input.disconnect(this.tape);
    this.tape.disconnect();
    this.tape = null;
  }

  private play(samples: Float32Array) {
    const buffer = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    return source;
  }
}
