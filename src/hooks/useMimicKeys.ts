import { useCallback, useEffect, useRef } from 'react';
import { COMPUTER_KEY_MAP } from '@/data/note';
import type { Instrument } from '@/synth/Instrument';
import { useKeyboard } from './useKeyboard';

const MIDDLE_C = 60;
/** Un teclado de computadora no mide la fuerza: Shift toca fuerte. */
const HARD = 1;

/**
 * Teclado de la computadora para el mimic: notas (con Shift, más fuertes), Z/X para la octava
 * y Escape para salir. Con `feeds`, el espacio le da de comer: apretado o a toques.
 */
export const useMimicKeys = (mimic: Instrument, onEscape?: () => void, feeds = false) => {
  const hard = useRef(false);
  useEffect(() => {
    // Se registra en captura: tiene que saber lo de Shift antes de que suene la nota.
    const down = (e: KeyboardEvent) => {
      hard.current = e.shiftKey;
      // Con un botón enfocado, el espacio es del botón.
      if (!feeds || e.key !== ' ' || (document.activeElement && document.activeElement !== document.body)) return;
      e.preventDefault();
      if (e.repeat) return;
      void mimic.engine.initialize();
      mimic.stomach.press();
    };
    const up = (e: KeyboardEvent) => { if (feeds && e.key === ' ') mimic.stomach.release(); };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => { window.removeEventListener('keydown', down, true); window.removeEventListener('keyup', up, true); };
  }, [mimic, feeds]);

  const down = useCallback((key: string) => {
    const { patch, performer } = mimic;
    if (key === 'z') patch.set('octave', patch.get('octave') - 1);
    else if (key === 'x') patch.set('octave', patch.get('octave') + 1);
    else if (key === 'escape') onEscape?.();
    else if (COMPUTER_KEY_MAP[key] !== undefined) performer.noteOn(MIDDLE_C + COMPUTER_KEY_MAP[key], hard.current ? HARD : undefined);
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
