import type { LFO } from './LFO';
import { Oscillator } from './Oscillator';
import { fall, rise, type Envelope } from './envelope';

// Una nota entera. Cada tecla tiene su propia garganta:
//
//   oscilador ──┐
//   gemelo  ────┼─► mezcla ─► filtro ─► filtro ─┬─► fuerza ─► salida
//   sub (−8ª) ──┘        (se abre y se cierra)  │
//   aire (ruido) ───────────────────────────────┘

export interface Throat {
  /** Hasta dónde deja pasar el sonido, en Hz. */
  open: number;
  /** Resonancia justo en ese borde, en dB. */
  bite: number;
  /** Cuánto se abre de golpe con cada nota, 0..1. */
  gulp: number;
  /** Segundos que tarda en volver a cerrarse. */
  snap: number;
}

export interface Flesh {
  /** Un segundo oscilador apenas desafinado, 0..1. */
  fat: number;
  /** Otro, una octava por debajo, 0..1. */
  sub: number;
  /** Aire alrededor de la nota, 0..1. */
  breath: number;
}

export const OPEN_THROAT: Throat = { open: 20000, bite: 0.7, gulp: 0, snap: 0.3 };
export const NO_FLESH: Flesh = { fat: 0, sub: 0, breath: 0 };

/** Fuerza de quien no puede medirla: el teclado de la computadora, la canción. */
export const EVEN = 0.75;

export interface VoiceSettings {
  frequency: number;
  waveform: OscillatorType;
  detune: number;
  envelope: Envelope;
  throat: Throat;
  flesh: Flesh;
  /** Con cuánta fuerza se tocó, 0..1. */
  velocity: number;
}

// Una voz sola se queda por debajo de media escala: así un acorde suma antes de tocar el limitador.
const LEVEL = 0.46;
// A igual amplitud, la sierra y la cuadrada se oyen mucho más fuerte que el triángulo.
const LOUDNESS: Partial<Record<OscillatorType, number>> = { sine: 1.05, triangle: 1, sawtooth: 0.66, square: 0.52 };
const GULP_CENTS = 6000; // cinco octavas
const MIDDLE_C = 261.63;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Cuánto suena una nota según la fuerza. A fuerza normal, 1. */
export const loudnessOf = (velocity: number) => 0.22 + 1.04 * velocity;

const hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Dos segundos de ruido blanco, los mismos para todas las voces. */
export const noiseOf = (ctx: BaseAudioContext) => {
  let buffer = hiss.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss.set(ctx, buffer);
  }
  return buffer;
};

interface Layer { osc: Oscillator; gain: GainNode }

export class Voice {
  private ctx: AudioContext;
  private lfo?: LFO;
  private settings: VoiceSettings;
  private mix: GainNode;
  private filters: [BiquadFilterNode, BiquadFilterNode];
  private strength: GainNode;
  private main: Layer;
  private twin: Layer | null = null;
  private deep: Layer | null = null;
  private air: { source: AudioBufferSourceNode; band: BiquadFilterNode; envelope: GainNode; gain: GainNode } | null = null;
  private stopping = false;

  constructor(ctx: AudioContext, settings: VoiceSettings, output: AudioNode, lfo?: LFO) {
    this.ctx = ctx;
    this.lfo = lfo;
    this.settings = settings;
    const { throat, velocity } = settings;

    this.mix = ctx.createGain();
    this.filters = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
    this.strength = ctx.createGain();
    this.strength.gain.value = LEVEL * loudnessOf(velocity);
    this.mix.connect(this.filters[0]);
    this.filters[0].connect(this.filters[1]);
    this.filters[1].connect(this.strength);
    this.strength.connect(output);

    const now = ctx.currentTime;
    this.filters.forEach((f, i) => {
      f.type = 'lowpass';
      f.frequency.value = this.cutoff();
      // Solo el primero muerde; el segundo hace la pendiente más empinada, sin pico propio.
      f.Q.value = i ? -3 : throat.bite;
      if (!throat.gulp) return;
      // El trago va en `detune` y no en `frequency`: así se puede mover Open con la nota sonando.
      const top = now + clamp(settings.envelope.attack, 0.004, 0.4);
      f.detune.setValueAtTime(0, now);
      f.detune.linearRampToValueAtTime(throat.gulp * GULP_CENTS * (0.4 + 0.8 * velocity), top);
      f.detune.setTargetAtTime(0, top, throat.snap / 3);
    });

    this.main = this.layer(settings.waveform, 1, -this.spread() / 2);
    this.main.gain.gain.value = 1;
    this.setFlesh(settings.flesh, true);
  }

  private layer(waveform: OscillatorType, ratio: number, cents: number): Layer {
    const { frequency, detune, envelope } = this.settings;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.mix);
    return { gain, osc: new Oscillator(this.ctx, waveform, frequency * ratio, detune + cents, envelope, gain, this.lfo) };
  }

  /** Las notas agudas y las fuertes abren algo más: así ninguna se queda sin voz. */
  private cutoff() {
    const { frequency, throat, velocity } = this.settings;
    return clamp(throat.open * Math.pow(frequency / MIDDLE_C, 0.35) * Math.pow(2, (velocity - EVEN) * 1.8), 30, 20000);
  }

  private spread() {
    const { fat } = this.settings.flesh;
    return fat ? 3 + fat * 21 : 0;
  }

  setFlesh(flesh: Flesh, instant = false) {
    this.settings = { ...this.settings, flesh };
    if (this.stopping) return;
    const now = this.ctx.currentTime;
    const { fat, sub, breath } = flesh;
    // Cada capa nace solo cuando hace falta: una nota sencilla sigue siendo un solo oscilador.
    if (fat && !this.twin) this.twin = this.layer(this.settings.waveform, 1, this.spread() / 2);
    if (sub && !this.deep) this.deep = this.layer('sine', 0.5, 0);
    if (breath && !this.air) this.air = this.exhale();
    const twin = Math.min(1, fat * 3) * 0.85, deep = sub * 1.25;
    const set = (param: AudioParam, value: number) => { if (instant) param.value = value; else param.setTargetAtTime(value, now, 0.03); };
    if (this.twin) set(this.twin.gain.gain, twin);
    if (this.deep) set(this.deep.gain.gain, deep);
    if (this.air) set(this.air.gain.gain, breath * breath * 1.5);
    // Más capas no deberían sonar más fuerte, solo más gordas.
    set(this.mix.gain, (LOUDNESS[this.settings.waveform] ?? 1) / Math.sqrt(1 + twin * twin + deep * deep * 0.6));
    if (!instant) this.setDetune(this.settings.detune);
  }

  private exhale() {
    const { frequency, envelope } = this.settings;
    const source = this.ctx.createBufferSource();
    source.buffer = noiseOf(this.ctx);
    source.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = clamp(frequency * 4, 900, 7000);
    band.Q.value = 0.7;
    const swell = this.ctx.createGain(), gain = this.ctx.createGain();
    swell.gain.value = 0;
    gain.gain.value = 0;
    source.connect(band);
    band.connect(swell);
    swell.connect(gain);
    gain.connect(this.strength);
    source.start(0, Math.random());
    rise(swell.gain, envelope, this.ctx.currentTime);
    return { source, band, envelope: swell, gain };
  }

  setThroat(throat: Throat) {
    this.settings = { ...this.settings, throat };
    const now = this.ctx.currentTime;
    for (const f of this.filters) f.frequency.setTargetAtTime(this.cutoff(), now, 0.02);
    this.filters[0].Q.setTargetAtTime(throat.bite, now, 0.02);
  }

  setWaveform(waveform: OscillatorType) {
    this.settings = { ...this.settings, waveform };
    this.main.osc.setWaveform(waveform);
    this.twin?.osc.setWaveform(waveform);
    this.setFlesh(this.settings.flesh);
  }

  setDetune(cents: number) {
    this.settings = { ...this.settings, detune: cents };
    const half = this.spread() / 2;
    this.main.osc.setDetune(cents - half);
    this.twin?.osc.setDetune(cents + half);
    this.deep?.osc.setDetune(cents);
  }

  glideFrequency(frequency: number, time: number) {
    this.settings = { ...this.settings, frequency };
    this.main.osc.glideFrequency(frequency, time);
    this.twin?.osc.glideFrequency(frequency, time);
    this.deep?.osc.glideFrequency(frequency / 2, time);
    for (const f of this.filters) f.frequency.setTargetAtTime(this.cutoff(), this.ctx.currentTime, time / 3 + 0.01);
  }

  stop() {
    if (this.stopping) return;
    this.stopping = true;
    for (const layer of [this.main, this.twin, this.deep]) layer?.osc.stop();
    let left = this.settings.envelope.release;
    if (this.air) left = fall(this.air.envelope.gain, this.settings.envelope, this.ctx.currentTime);
    setTimeout(() => {
      if (this.air) { this.air.source.stop(); for (const node of Object.values(this.air)) node.disconnect(); }
      for (const node of [this.main.gain, this.twin?.gain, this.deep?.gain, this.mix, ...this.filters, this.strength]) node?.disconnect();
    }, (Math.max(left, 0.005) + 0.2) * 1000);
  }
}
