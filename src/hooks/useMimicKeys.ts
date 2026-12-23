import { useCallback, useEffect } from 'react';
import { COMPUTER_KEY_MAP } from '@/data/note';
import type { Instrument } from '@/synth/Instrument';
import { useKeyboard } from './useKeyboard';

const MIDDLE_C = 60;

/** Teclado de la computadora para el mimic: notas, Z/X para la octava y Escape para salir. */
export const useMimicKeys = (mimic: Instrument, onEscape?: () => void) => {
  const down = useCallback((key: string) => {
    const { patch, performer } = mimic;
    if (key === 'z') patch.set('octave', patch.get('octave') - 1);
    else if (key === 'x') patch.set('octave', patch.get('octave') + 1);
    else if (key === 'escape') onEscape?.();
    else if (COMPUTER_KEY_MAP[key] !== undefined) performer.noteOn(MIDDLE_C + COMPUTER_KEY_MAP[key]);
  }, [mimic, onEscape]);
  const up = useCallback((key: string) => {
    if (COMPUTER_KEY_MAP[key] !== undefined) mimic.performer.noteOff(MIDDLE_C + COMPUTER_KEY_MAP[key]);
  }, [mimic]);
  useKeyboard(down, up);

  useEffect(() => {
    // Otra vista pudo cambiar el motor mientras tanto.
    mimic.patch.applyAll();
    const hush = () => mimic.hush();
    window.addEventListener('blur', hush);
    return () => { window.removeEventListener('blur', hush); mimic.rest(); };
  }, [mimic]);
};
