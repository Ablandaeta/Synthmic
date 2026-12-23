// Qué le hace el estómago a lo que se traga. Funciones puras sobre muestras: sin nodos ni contexto.

const LOUD = 0.004;

/** Quita el silencio de delante y el que sobra detrás. null si no hay nada que masticar. */
export const trim = (tape: Float32Array, rate: number): Float32Array | null => {
  let from = 0, to = tape.length - 1;
  while (from < tape.length && Math.abs(tape[from]) < LOUD) from++;
  while (to > from && Math.abs(tape[to]) < LOUD) to--;
  if (to - from < rate * 0.08) return null;
  return tape.slice(Math.max(0, from - Math.floor(rate * 0.004)), Math.min(tape.length, to + Math.floor(rate * 0.12)));
};

const reversed = (a: Float32Array) => a.slice().reverse();

/** A mitad de velocidad: una octava abajo. Interpola entre muestras para no chirriar. */
const slowed = (a: Float32Array) => {
  const out = new Float32Array(a.length * 2);
  for (let i = 0; i < out.length; i++) {
    const at = i / 2, k = Math.floor(at);
    out[i] = a[k] + ((a[k + 1] ?? a[k]) - a[k]) * (at - k);
  }
  return out;
};

/** Suaviza los cantos: un corte en seco suena como un chasquido. */
const soften = (a: Float32Array, rate: number) => {
  const edge = Math.min(Math.floor(rate * 0.006), a.length >> 1);
  for (let i = 0; i < edge; i++) { a[i] *= i / edge; a[a.length - 1 - i] *= i / edge; }
  return a;
};

const cut = (a: Float32Array, pieces: number) => {
  const size = Math.floor(a.length / pieces);
  return Array.from({ length: pieces }, (_, i) => a.slice(i * size, (i + 1) * size));
};

/**
 * Una digestión completa, lista para sonar en bucle. Son cuatro mordiscos de lo mismo:
 * del revés, picado y revuelto, una octava abajo, y a trozos hacia delante y hacia atrás.
 */
export const chew = (phrase: Float32Array, rate: number, random = Math.random): Float32Array => {
  const { length } = phrase;
  const bites = 8;
  const chopped = cut(phrase, bites).map((_, i, all) => {
    // Repite el trozo anterior de vez en cuando, como quien mastica dos veces.
    const from = i && random() < 0.3 ? i - 1 : Math.floor(random() * all.length);
    return soften(all[from].slice(0, Math.floor(all[from].length * (random() < 0.4 ? 0.55 : 0.92))), rate);
  });
  const gnawed = cut(phrase, 4).map((piece, i) => soften(i % 2 ? reversed(piece) : piece, rate));
  const out = new Float32Array(length * 4);
  const place = (pieces: Float32Array[], at: number, step: number) => pieces.forEach((p, i) => {
    const from = at + i * step;
    out.set(p.subarray(0, Math.max(0, Math.min(p.length, out.length - from))), from);
  });
  place([soften(reversed(phrase), rate)], 0, 0);
  place(chopped, length, Math.floor(length / bites));
  place([soften(slowed(phrase.slice(0, length >> 1)), rate)], length * 2, 0);
  place(gnawed, length * 3, Math.floor(length / 4));
  return out;
};
