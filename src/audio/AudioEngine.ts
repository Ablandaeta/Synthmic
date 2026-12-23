import { EVEN, NO_FLESH, OPEN_THROAT, Voice, type Flesh, type Throat } from './Voice';
import type { Envelope } from './envelope';
import { LFO } from './LFO';
import { Effects } from './Effects';
import { Looper } from './Looper';
import { Temperament, type Tint } from './Temperament';
import { Vowel } from './Vowel';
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
  // Map para guardar las voces activas
  private voices: Map<number, Voice> = new Map();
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
  // La garganta y la carne de cada nota. Sin tocar nada, una voz es un solo oscilador
  private throat: Throat = OPEN_THROAT;
  private flesh: Flesh = NO_FLESH;
  private globalLFO: LFO | null = null;
  
  private monoVoice: Voice | null = null;
  private monoNoteFrequency: number | null = null;

  private currentGlissando: number = 0;
  // Teclas apretadas en modo mono, de la más vieja a la más nueva
  private heldNotes: number[] = [];

  // Se recuerdan aparte porque el LFO no existe hasta initialize()
  private currentModulation: number = 0;
  private currentModulationRate: number = 5;
  // Cuánto habla: al hablar, la rueda Mod mueve los labios en vez del vibrato
  private talk: number = 0;

  // Instancia del ecualizador
  private eq: EQ;
  private effects: Effects;
  private temperament: Temperament;
  private vowel: Vowel;
  private looper: Looper;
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

    // El limitador solo entra con muchas voces a la vez: una nota suelta ni lo roza
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -7;
    limiter.knee.value = 5;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;

    // El analizador deja que la interfaz reaccione al sonido, esté como esté el volumen
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.meter = new Float32Array(this.analyser.fftSize);

    // Voces -> EQ -> Humor -> Boca -> Efectos -> Limitador -> Analizador -> Volumen -> Altavoces
    //                          └─► Estómago ─┘
    this.effects = new Effects(this.ctx);
    this.temperament = new Temperament(this.ctx);
    this.vowel = new Vowel(this.ctx);
    this.looper = new Looper(this.ctx);
    this.eq.connectOutput(this.temperament.input);
    this.temperament.connectOutput(this.vowel.input);
    this.vowel.connectOutput(this.effects.input);
    this.vowel.connectOutput(this.looper.input);
    this.looper.connectOutput(this.effects.input);
    this.effects.connectOutput(limiter);
    limiter.connect(this.analyser);
    // El volumen va al final: antes del limitador, subirlo solo aplastaba más el sonido
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Volumen inicial
    this.masterGain.gain.value = 0.7;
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
    this.voices.forEach((voice) => voice.setWaveform(type));
  }

  // El filtro de cada nota: las que ya suenan también lo notan
  setThroat(params: Partial<Throat>) {
    this.throat = { ...this.throat, ...params };
    this.voices.forEach((voice) => voice.setThroat(this.throat));
  }

  // Segundo oscilador, sub y aire
  setFlesh(params: Partial<Flesh>) {
    this.flesh = { ...this.flesh, ...params };
    this.voices.forEach((voice) => voice.setFlesh(this.flesh));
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
      this.monoVoice = null;
      this.monoNoteFrequency = null;
      this.heldNotes = [];
    }
    while (this.voices.size > this.currentPolyphony) {
      this.stopOldestVoice();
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

  // Actualizamos todas las voces activas inmediatamente
  private retune() {
    this.voices.forEach((voice) => {
      voice.setDetune(this.currentDetune + this.moodDetune);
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
    this.vowel.setShape(value / 100);
    if (!this.globalLFO) return;

    // Rueda va de 0 a 100. Mapeamos a 0-50 cents de vibrato, menos cuanto más habla.
    const depth = (value / 100) * 50 * (1 - this.talk);
    this.globalLFO.setDepth(depth + this.moodVibrato);
  }

  /** Cuánto de lo que suena pasa por su boca, 0 a 1. */
  setTalk(amount: number) {
    this.talk = amount;
    this.vowel.setTalk(amount);
    this.setModulation(this.currentModulation);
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

  setWidth(amount: number) {
    this.effects.setWidth(amount);
  }

  /** Deja las voces desnudas, como las del sinte clásico, que no tiene estos controles. */
  plain() {
    this.setThroat(OPEN_THROAT);
    this.setFlesh(NO_FLESH);
    this.setTalk(0);
    this.setWidth(0);
    this.looper.spit();
  }

  // ── El estómago ──

  /** Empieza a tragarse lo que suene. */
  async swallow() {
    await this.initialize();
    await this.looper.swallow();
  }

  /** Mastica lo tragado en bucle. Devuelve cuántos segundos dura la frase; 0 si no había nada. */
  chew() {
    return this.looper.chew();
  }

  burp() {
    this.looper.burp();
  }

  spit() {
    this.looper.spit();
  }

  // Método para actualizar una banda del EQ
  setEQBand(bandId: EQBandId, params: Partial<EQBandParams>) {
    // 1. Actualizamos nuestro state interno para la UI
    this.currentEQ[bandId] = { ...this.currentEQ[bandId], ...params };
    
    // 2. Mandamos la señal al procesador de audio real (EQ.ts)
    this.eq.updateBand(bandId, params);
  }

  // Método para tocar una nota. velocity: con cuánta fuerza, de 0 a 1
  playTone(frequency: number, velocity: number = EVEN) {
    // Quien empieza por el teclado de la PC nunca hizo clic: despertamos el audio aquí
    if (this.ctx.state === 'suspended') void this.initialize();
    if (this.polyphony === 1) {
      this.heldNotes = [...this.heldNotes.filter((f) => f !== frequency), frequency];
    }
    this.startVoice(frequency, velocity);
  }

  private startVoice(frequency: number, velocity: number) {
    // Mono legato glissando mode: glide instead of retrigger
    if (this.polyphony === 1 && this.currentGlissando > 0 && this.monoVoice !== null) {
      const glideTime = this.currentGlissando * 2;
      this.monoVoice.glideFrequency(frequency, glideTime);
      if (this.monoNoteFrequency !== null) {
        this.voices.delete(this.monoNoteFrequency);
      }
      this.voices.set(frequency, this.monoVoice);
      this.monoNoteFrequency = frequency;
      return;
    }
    // Si ya está sonando, la paramos
    if (this.voices.has(frequency)) {
      this.release(frequency);
    }
    // Si se supera la polifonia, eliminamos la más vieja
    if (this.voices.size >= this.polyphony) {
      this.stopOldestVoice();
    }
    // Creamos una nueva voz
    const voice = new Voice(
      this.ctx,
      {
        frequency,
        waveform: this.currentWaveform,
        detune: this.currentDetune + this.moodDetune,
        envelope: this.currentEnvelope,
        throat: this.throat,
        flesh: this.flesh,
        velocity,
      },
      this.eq.preEQGain, // Voz -> EQ
      this.globalLFO || undefined
    );
    this.voices.set(frequency, voice);

    if (this.polyphony === 1) {
      this.monoVoice = voice;
      this.monoNoteFrequency = frequency;
    }
  }

  // Método para detener una nota
  stopTone(frequency: number) {
    const wasSounding = this.voices.has(frequency);
    this.heldNotes = this.heldNotes.filter((f) => f !== frequency);
    // En mono, al soltar vuelve a sonar la tecla que siga apretada
    const previous = this.heldNotes.at(-1);
    if (wasSounding && this.polyphony === 1 && previous !== undefined) {
      this.startVoice(previous, EVEN);
      return;
    }
    this.release(frequency);
  }

  // Silencia todo: cambio de ventana, fin de una canción...
  stopAll() {
    this.heldNotes = [];
    for (const frequency of [...this.voices.keys()]) this.release(frequency);
  }

  private release(frequency: number) {
    const voice = this.voices.get(frequency);
    if (!voice) return;
    voice.stop();
    this.voices.delete(frequency);
    if (voice === this.monoVoice) {
      this.monoVoice = null;
      this.monoNoteFrequency = null;
    }
  }

  private stopOldestVoice() {
    const firstKey = this.voices.keys().next().value;
    if (firstKey !== undefined) {
      this.release(firstKey);
    }
  }
}
