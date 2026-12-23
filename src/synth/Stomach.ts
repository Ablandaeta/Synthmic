import type { AudioEngine } from '@/audio/AudioEngine';

export type Digestion = 'empty' | 'swallowing' | 'chewing';

export type StomachEvent = 'open' | 'chew' | 'nothing' | 'burp' | 'choke';

/** Segundos que le caben. */
export const FULL = 12;
/** Más que esto apretado ya no es un clic: al soltar, mastica. */
const HOLD = 0.45;

/**
 * El looper con estómago. Un clic abre la boca, otro mastica en bucle y otro lo echa.
 * También se puede dejar apretado mientras tocas y soltar para que mastique.
 */
export class Stomach {
  state: Digestion = 'empty';
  /** Segundos que lleva en el estado actual. */
  time = 0;
  /** Lo que dura la frase que mastica. */
  length = 1;
  /** Avisa de lo que pasa por dentro: la boca y el humor reaccionan. */
  onEvent: ((event: StomachEvent) => void) | null = null;
  private engine: AudioEngine;
  private pressed = false;
  private listeners = new Set<() => void>();

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  press() {
    this.pressed = true;
    if (this.state === 'empty') this.open();
    else if (this.state === 'swallowing') this.close();
    else this.burp();
  }

  release() {
    const held = this.pressed && this.time > HOLD;
    this.pressed = false;
    if (held && this.state === 'swallowing') this.close();
  }

  tick(dt: number) {
    this.time += dt;
    if (this.state === 'swallowing' && this.time > FULL) this.close();
  }

  /** Vacía sin hacer ruido: al irse de la página. */
  empty() {
    if (this.state === 'empty') return;
    this.engine.spit();
    this.become('empty');
  }

  subscribe = (listen: () => void) => {
    this.listeners.add(listen);
    return () => { this.listeners.delete(listen); };
  };

  private open() {
    this.become('swallowing');
    this.onEvent?.('open');
    void this.engine.swallow().then(() => {
      // La primera vez tarda en cargar: si ya cerraste la boca, que no se quede grabando.
      if (this.state !== 'swallowing') this.engine.spit();
    }, () => {
      // Sin AudioWorklet no hay forma de grabar.
      this.become('empty');
      this.onEvent?.('choke');
    });
  }

  private close() {
    const length = this.engine.chew();
    if (length) this.length = length;
    this.become(length ? 'chewing' : 'empty');
    this.onEvent?.(length ? 'chew' : 'nothing');
  }

  private burp() {
    this.engine.burp();
    this.become('empty');
    this.onEvent?.('burp');
  }

  private become(state: Digestion) {
    this.state = state;
    this.time = 0;
    this.listeners.forEach((listen) => listen());
  }
}
