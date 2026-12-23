import { LFO } from "./LFO";
import { fall, rise, type Envelope } from "./envelope";

export type { Envelope };

export class Oscillator {
  private ctx: AudioContext;
  private envelope: Envelope;
  private osc: OscillatorNode;
  private envGain: GainNode;
  private lfo?: LFO;
  private stopping = false;

  constructor(
    ctx: AudioContext,
    WaveType: OscillatorType,
    Frequency: number,
    Detune: number,
    Envelope: Envelope,
    Output: AudioNode,
    lfo?: LFO,
  ) {
    this.ctx = ctx;
    this.envelope = Envelope;

    // Crear el oscilador
    this.osc = this.ctx.createOscillator();
    this.osc.frequency.value = Frequency;
    this.osc.detune.value = Detune;
    this.osc.type = WaveType;

    // Conectar el LFO al detune del oscilador
    this.lfo = lfo;
    if (lfo) {
      lfo.connect(this.osc.detune);
    }

    // Crear el control de volumen del oscilador para el envelope
    this.envGain = this.ctx.createGain();
    this.envGain.gain.value = 0;

    // Conectar el oscilador al "envelope"Gain y este a la salida
    this.osc.connect(this.envGain);
    this.envGain.connect(Output);

    // Iniciar el oscilador y el envelope
    this.osc.start();
    this.start();
  }
  // Metodo para iniciar la fase de Attack, Decay y Sustain
  start() {
    rise(this.envGain.gain, this.envelope, this.ctx.currentTime);
  }

  // Metodo para detener y la fase de Release
  stop() {
    if (this.stopping) return;
    this.stopping = true;
    const release = fall(this.envGain.gain, this.envelope, this.ctx.currentTime);

    setTimeout(
      () => {
        this.osc.stop();
        this.osc.disconnect();
        this.envGain.disconnect();
        // Sin esto el LFO guarda una conexión por cada nota tocada
        this.lfo?.disconnect(this.osc.detune);
      },
      (release + 0.1) * 1000,
    );
  }

  setWaveform(type: OscillatorType) {
    this.osc.type = type;
  }

  setDetune(cents: number) {
    const now = this.ctx.currentTime;
    this.osc.detune.setTargetAtTime(cents, now, 0.02);
  }

  glideFrequency(targetFreq: number, glideTime: number): void {
    const now = this.ctx.currentTime;
    this.osc.frequency.cancelScheduledValues(now);
    this.osc.frequency.setValueAtTime(this.osc.frequency.value, now);
    this.osc.frequency.linearRampToValueAtTime(targetFreq, now + glideTime);
  }
}
