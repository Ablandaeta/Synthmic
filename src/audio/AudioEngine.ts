import { Oscillator, type Envelope } from './Oscillator';
import { LFO } from './LFO';
import { Effects } from './Effects';
import { Temperament, type Tint } from './Temperament';
import { EQ, type EQBandId, type EQBandParams } from './EQ';
// Extendemos el global Window para incluir webkitAudioContext de Safari
declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export class AudioEngine {
  // Contexto de audio
  private ctx: AudioContext;
  // Canal maestro de volumen
  private masterGain: GainNode;
  // Map para guardar los osciladores activos
  private activeOscillators: Map<number, Oscillator> = new Map();
  // Polifonia
  private currentPolyphony: number = 10;
  // Detune
  private currentDetune: number = 0;
  // El tipo de onda actual (sawtooth, sine, square, triangle)
  private currentWaveform: OscillatorType = 'triangle';
  //Estado del Envelope (Valores por defecto)
  private currentEnvelope: Envelope = {
    attack: 0.01,
    decay: 0.1,
    sustain: 0.9,
    release: 0.5,
  };
  private globalLFO: LFO | null = null;
  
  private monoOscillator: Oscillator | null = null;
  private monoNoteFrequency: number | null = null;

  private currentGlissando: number = 0;
  // Teclas apretadas en modo mono, de la más vieja a la más nueva
  private heldNotes: number[] = [];

  // Se recuerdan aparte porque el LFO no existe hasta initialize()
  private currentModulation: number = 0;
  private currentModulationRate: number = 5;

  // Instancia del ecualizador
  private eq: EQ;
  private effects: Effects;
  private temperament: Temperament;
  // Lo que el humor suma a la afinación y al vibrato, en cents
  private moodDetune: number = 0;
  private moodVibrato: number = 0;
  private analyser: AnalyserNode;
  private meter: Float32Array<ArrayBuffer>;
  
  // Estado actual del EQ (para la UI)
  private currentEQ: Record<EQBandId, EQBandParams> = {
    lowCut: { frequency: 20, Q: 0.70 }, // Roll-off inicial
    band1: { frequency: 100, Q: 1, gain: 0 },
    band2: { frequency: 500, Q: 1, gain: 0 },
    band3: { frequency: 2000, Q: 1, gain: 0 },
    band4: { frequency: 5000, Q: 1, gain: 0 },
    highCut: { frequency: 20000, Q: 0.70 },
  };

  constructor() {
    // Creamos el contexto
    // (Usamos window.AudioContext o webkitAudioContext para compatibilidad con Safari)
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContextClass();

    // Creamos el canal maestro de volumen
    this.masterGain = this.ctx.createGain();

    // Instanciamos el EQ
    this.eq = new EQ(this.ctx);

    // Sincronizar filtros EQ con currentEQ
    for (const [bandId, params] of Object.entries(this.currentEQ)) {
      this.eq.updateBand(bandId as EQBandId, params);
    }

    // El limitador evita la distorsión cuando suenan muchas voces a la vez
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 10;
    limiter.ratio.value = 14;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.22;

    // El analizador deja que la interfaz reaccione al sonido
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.meter = new Float32Array(this.analyser.fftSize);

    // EQ -> Humor -> Efectos -> Volumen -> Limitador -> Analizador -> Altavoces
    this.effects = new Effects(this.ctx);
    this.temperament = new Temperament(this.ctx);
    this.eq.connectOutput(this.temperament.input);
    this.temperament.connectOutput(this.effects.input);
    this.effects.connectOutput(this.masterGain);
    this.masterGain.connect(limiter);
    limiter.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    // Volumen inicial
    this.masterGain.gain.value = 0.3;
  }

  // Los navegadores bloquean el audio hasta que el usuario interactúa.
  // Llamaremos a esto en el primer clic.
  async initialize() {
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if(!this.globalLFO){
      this.globalLFO = new LFO(this.ctx, 'sine', this.currentModulationRate);
      this.globalLFO.start();
      this.setModulation(this.currentModulation);
    }
  }

  // GETTERS
  get waveform() {
    return this.currentWaveform;
  }
  get envelope() {
    return this.currentEnvelope;
  }
  get polyphony() {
    return this.currentPolyphony;
  }
  get detune() {
    return this.currentDetune;
  }
  get glissando() {
    return this.currentGlissando;
  }
  get volume() {
    return this.masterGain.gain.value;
  }  
  get eqParams() {
    return this.currentEQ;
  }

  /** Volumen instantáneo (RMS) de la salida, entre 0 y 1 aprox. */
  get level() {
    this.analyser.getFloatTimeDomainData(this.meter);
    let sum = 0;
    for (const v of this.meter) sum += v * v;
    return Math.sqrt(sum / this.meter.length);
  }

  // METHODS
  // Método para cambiar el volumen
  setVolume(value: number) {
    // value debe ser entre 0 y 1
    // Usamos setTargetAtTime para que el cambio de volumen sea suave y no brusco
    this.masterGain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.01);
  }

  // Método para cambiar el tipo de onda
  setWaveform(type: OscillatorType) {
    this.currentWaveform = type;
  }

  // Método para cambiar la forma del Envelope
  setEnvelope(params: Partial<Envelope>) {
    // Fusionamos los cambios con los valores actuales
    this.currentEnvelope = { ...this.currentEnvelope, ...params };
  }

  // Método para cambiar la polifonia
  setPolyphony(polyphony: number) {
    this.currentPolyphony = Math.max(1, Math.min(polyphony, 16));
    if (this.currentPolyphony > 1) {
      // Al salir de mono, la próxima vez no hay que deslizar una voz ya muerta
      this.monoOscillator = null;
      this.monoNoteFrequency = null;
      this.heldNotes = [];
    }
    while (this.activeOscillators.size > this.currentPolyphony) {
      this.stopOldestOscillator();
    }
  }

  setGlissando(value: number) {
    this.currentGlissando = Math.max(0, Math.min(1, value));
  }

  // Método para cambiar el detune
  setPitchBend(cents: number) {
    this.currentDetune = cents;
    this.retune();
  }

  // Actualizamos todos los osciladores activos inmediatamente
  private retune() {
    this.activeOscillators.forEach((osc) => {
      osc.setDetune(this.currentDetune + this.moodDetune);
    });
  }

  // El humor del mimic tiñe el sonido sin tocar los controles del panel
  setMood({ droop, wobble, ...tint }: Tint & { droop: number; wobble: number }) {
    this.temperament.set(tint);
    this.moodDetune = droop;
    this.moodVibrato = wobble;
    this.retune();
    this.setModulation(this.currentModulation);
  }

  setModulation(value: number) {
    this.currentModulation = value;
    if (!this.globalLFO) return;

    // Rueda va de 0 a 100. Mapeamos a 0-50 cents de vibrato.
    const depth = (value / 100) * 50; 
    this.globalLFO.setDepth(depth + this.moodVibrato);
  }

  // Velocidad del vibrato en Hz
  setModulationRate(hz: number) {
    this.currentModulationRate = hz;
    this.globalLFO?.setRate(hz);
  }

  setEcho(amount: number) {
    this.effects.setEcho(amount);
  }

  setCave(amount: number) {
    this.effects.setCave(amount);
  }

  // Método para actualizar una banda del EQ
  setEQBand(bandId: EQBandId, params: Partial<EQBandParams>) {
    // 1. Actualizamos nuestro state interno para la UI
    this.currentEQ[bandId] = { ...this.currentEQ[bandId], ...params };
    
    // 2. Mandamos la señal al procesador de audio real (EQ.ts)
    this.eq.updateBand(bandId, params);
  }

  // Método para tocar una nota
  playTone(frequency: number) {
    // Quien empieza por el teclado de la PC nunca hizo clic: despertamos el audio aquí
    if (this.ctx.state === 'suspended') void this.initialize();
    if (this.polyphony === 1) {
      this.heldNotes = [...this.heldNotes.filter((f) => f !== frequency), frequency];
    }
    this.startVoice(frequency);
  }

  private startVoice(frequency: number) {
    // Mono legato glissando mode: glide instead of retrigger
    if (this.polyphony === 1 && this.currentGlissando > 0 && this.monoOscillator !== null) {
      const glideTime = this.currentGlissando * 2;
      this.monoOscillator.glideFrequency(frequency, glideTime);
      if (this.monoNoteFrequency !== null) {
        this.activeOscillators.delete(this.monoNoteFrequency);
      }
      this.activeOscillators.set(frequency, this.monoOscillator);
      this.monoNoteFrequency = frequency;
      return;
    }
    // Si ya está sonando, la paramos
    if (this.activeOscillators.has(frequency)) {
      this.release(frequency);
    }
    // Si se supera la polifonia, eliminamos la más vieja
    if (this.activeOscillators.size >= this.polyphony) {
      this.stopOldestOscillator();
    }
    // Creamos un nuevo oscilador
    const newOsc = new Oscillator(
      this.ctx,
      this.currentWaveform,
      frequency,
      this.currentDetune + this.moodDetune,
      this.currentEnvelope,
      this.eq.preEQGain, // Osc -> Envelope -> EQ
      this.globalLFO || undefined
    );
    this.activeOscillators.set(frequency, newOsc);

    if (this.polyphony === 1) {
      this.monoOscillator = newOsc;
      this.monoNoteFrequency = frequency;
    }
  }

  // Método para detener una nota
  stopTone(frequency: number) {
    const wasSounding = this.activeOscillators.has(frequency);
    this.heldNotes = this.heldNotes.filter((f) => f !== frequency);
    // En mono, al soltar vuelve a sonar la tecla que siga apretada
    const previous = this.heldNotes.at(-1);
    if (wasSounding && this.polyphony === 1 && previous !== undefined) {
      this.startVoice(previous);
      return;
    }
    this.release(frequency);
  }

  // Silencia todo: cambio de ventana, fin de una canción...
  stopAll() {
    this.heldNotes = [];
    for (const frequency of [...this.activeOscillators.keys()]) this.release(frequency);
  }

  private release(frequency: number) {
    const osc = this.activeOscillators.get(frequency);
    if (!osc) return;
    osc.stop();
    this.activeOscillators.delete(frequency);
    if (osc === this.monoOscillator) {
      this.monoOscillator = null;
      this.monoNoteFrequency = null;
    }
  }

  private stopOldestOscillator() {
    const firstKey = this.activeOscillators.keys().next().value;
    if (firstKey !== undefined) {
      this.release(firstKey);
    }
  }
}
