import './ControlsDrawer.css';
import { useState, useSyncExternalStore } from 'react';
import type { Instrument } from '@/synth/Instrument';
import { connectMidi } from '@/synth/midi';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';

const GROUPS: { title: string; ids: ParamId[] }[] = [
  { title: 'Voice', ids: ['wave', 'fat', 'sub', 'breath', 'octave', 'voices', 'glide', 'hold'] },
  { title: 'Shape', ids: ['attack', 'decay', 'sustain', 'release'] },
  { title: 'Throat', ids: ['open', 'bite', 'gulp', 'snap'] },
  { title: 'Effects', ids: ['mod', 'wobble', 'width', 'echo', 'cave', 'volume'] },
  { title: 'Beast', ids: ['temper', 'talk', 'tongue', 'answer'] },
  { title: 'Equalizer', ids: ['lowCut', 'eq1', 'eq2', 'eq3', 'eq4', 'highCut'] },
];

interface ControlsDrawerProps {
  mimic: Instrument;
  onClose: () => void;
}

/**
 * Los mismos controles del panel como deslizadores nativos: para teclado,
 * lector de pantalla y dedos grandes en pantallas pequeñas.
 */
export const ControlsDrawer = ({ mimic, onClose }: ControlsDrawerProps) => {
  const { patch } = mimic;
  const values = useSyncExternalStore(patch.subscribe, () => patch.snapshot);
  const [midi, setMidi] = useState('');

  const plug = async () => {
    try {
      const names = await connectMidi(mimic);
      setMidi(names.length ? `Listening to ${names.join(', ')}.` : 'No keyboard found. Plug one in and it will start listening.');
    } catch {
      setMidi('The browser didn’t allow it. Check its MIDI permission for this page.');
    }
  };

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
      {'requestMIDIAccess' in navigator && (
        <div className="drawer__midi">
          <button type="button" onClick={() => { void plug(); }}>Connect a MIDI keyboard</button>
          <p role="status">{midi || 'It feels how hard you play.'}</p>
        </div>
      )}
    </aside>
  );
};
