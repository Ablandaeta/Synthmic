import './ControlsDrawer.css';
import { useSyncExternalStore } from 'react';
import type { PatchStore } from '@/synth/PatchStore';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';

const GROUPS: { title: string; ids: ParamId[] }[] = [
  { title: 'Voice', ids: ['wave', 'octave', 'voices', 'glide', 'hold'] },
  { title: 'Shape', ids: ['attack', 'decay', 'sustain', 'release'] },
  { title: 'Tone', ids: ['lowCut', 'highCut', 'bite', 'eq1', 'eq2', 'eq3', 'eq4'] },
  { title: 'Effects', ids: ['mod', 'wobble', 'echo', 'cave', 'volume'] },
  { title: 'Beast', ids: ['temper', 'tongue'] },
];

interface ControlsDrawerProps {
  patch: PatchStore;
  onClose: () => void;
}

/**
 * Los mismos controles del panel como deslizadores nativos: para teclado,
 * lector de pantalla y dedos grandes en pantallas pequeñas.
 */
export const ControlsDrawer = ({ patch, onClose }: ControlsDrawerProps) => {
  const values = useSyncExternalStore(patch.subscribe, () => patch.snapshot);

  return (
    <aside className="drawer" aria-label="Controls">
      <header className="drawer__head">
        <h2>Controls</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      {GROUPS.map(({ title, ids }) => (
        <fieldset key={title}>
          <legend>{title}</legend>
          {ids.map((id) => {
            const { label, hint, format, step, min, max } = PARAMS[id];
            return (
              <label key={id} title={hint}>
                <span>{label}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={step ? step / (max - min) : 0.005}
                  value={toUnit(id, values[id])}
                  aria-valuetext={format(values[id])}
                  onChange={(e) => patch.set(id, fromUnit(id, Number(e.target.value)))}
                />
                <output>{format(values[id])}</output>
              </label>
            );
          })}
        </fieldset>
      ))}
    </aside>
  );
};
