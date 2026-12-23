import { LFO } from "./LFO";

export interface Envelope {
  attack: number; // Tiempo en segundos (0.005 a 2s)
  decay: number; // Tiempo en segundos (0.005 a 2s)
  sustain: number; // Nivel de volumen (0.1 a 1)
  release: number; // Tiempo en segundos (0.005 a 5s)
}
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
    const now = this.ctx.currentTime;
    const { attack, decay, sustain } = this.envelope;
    this.envGain.gain.cancelScheduledValues(now);
    this.envGain.gain.setValueAtTime(0, now);
    // Attack
    const safeAttack = Math.max(attack, 0.005);
    this.envGain.gain.linearRampToValueAtTime(1, now + safeAttack);
    // Decay y Sustain
    const safeDecay = Math.max(decay, 0.005);
    this.envGain.gain.linearRampToValueAtTime(
      sustain,
      now + safeAttack + safeDecay,
    );
  }

  // Metodo para detener y la fase de Release
  stop() {
    if (this.stopping) return;
    this.stopping = true;
    const now = this.ctx.currentTime;

    const { release } = this.envelope;
    const currentGain = this.envGain.gain.value;

    this.envGain.gain.cancelScheduledValues(now);
    this.envGain.gain.setValueAtTime(currentGain, now);

    const safeRelease = Math.max(release, 0.005);
    this.envGain.gain.linearRampToValueAtTime(0, now + safeRelease);

    setTimeout(
      () => {
        this.osc.stop();
        this.osc.disconnect();
        this.envGain.disconnect();
        // Sin esto el LFO guarda una conexión por cada nota tocada
        this.lfo?.disconnect(this.osc.detune);
      },
      (safeRelease + 0.1) * 1000,
    );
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
