export interface Envelope {
  attack: number; // Tiempo en segundos (0.005 a 2s)
  decay: number; // Tiempo en segundos (0.005 a 2s)
  sustain: number; // Nivel de volumen (0.1 a 1)
  release: number; // Tiempo en segundos (0.005 a 5s)
}

const SHORTEST = 0.005; // por debajo de esto un salto suena como un clic

/** Attack, Decay y Sustain sobre cualquier parámetro que vaya de 0 a 1. */
export const rise = (param: AudioParam, { attack, decay, sustain }: Envelope, now: number) => {
  const top = now + Math.max(attack, SHORTEST);
  param.cancelScheduledValues(now);
  param.setValueAtTime(0, now);
  param.linearRampToValueAtTime(1, top);
  param.linearRampToValueAtTime(sustain, top + Math.max(decay, SHORTEST));
};

/** Release desde donde esté. Devuelve cuántos segundos tarda en callarse. */
export const fall = (param: AudioParam, { release }: Envelope, now: number) => {
  const length = Math.max(release, SHORTEST);
  const from = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(0, now + length);
  return length;
};
