import type { Instrument } from './Instrument';

// Un teclado MIDI de verdad: manda con cuánta fuerza se toca cada tecla.

const NOTE_OFF = 0x80, NOTE_ON = 0x90, CONTROL = 0xb0, BEND = 0xe0;
const MOD_WHEEL = 1, SUSTAIN = 64;

/** Traduce un mensaje MIDI en algo que el mimic entiende. */
export const handleMidi = ({ patch, performer }: Instrument, data: ArrayLike<number>) => {
  const kind = data[0] & 0xf0, a = data[1], b = data[2] ?? 0;
  if (kind === NOTE_ON && b) performer.noteOn(a, b / 127);
  else if (kind === NOTE_OFF || kind === NOTE_ON) performer.noteOff(a);
  else if (kind === CONTROL && a === MOD_WHEEL) patch.set('mod', (b / 127) * 100);
  else if (kind === CONTROL && a === SUSTAIN) patch.set('hold', b >= 64 ? 1 : 0);
  else if (kind === BEND) patch.set('pitch', (((b << 7) | a) / 8192 - 1) * 200);
};

/** Pide permiso y escucha todos los teclados, también los que se enchufen después. Devuelve sus nombres. */
export const connectMidi = async (mimic: Instrument, nav: Pick<Navigator, 'requestMIDIAccess'> = navigator): Promise<string[]> => {
  const access = await nav.requestMIDIAccess();
  const listen = () => {
    const inputs = [...access.inputs.values()];
    for (const input of inputs) input.onmidimessage = ({ data }) => { if (data) handleMidi(mimic, data); };
    return inputs.map((i) => i.name ?? 'MIDI keyboard');
  };
  access.onstatechange = listen;
  await mimic.engine.initialize();
  return listen();
};
