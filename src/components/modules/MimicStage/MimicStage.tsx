import './MimicStage.css';
import { useEffect, useRef, useState } from 'react';
import type { Instrument } from '@/synth/Instrument';
import type { Hint, MimicScene } from '@/three/MimicScene';

interface MimicStageProps {
  mimic: Instrument;
  onReady: (scene: MimicScene | null) => void;
  onPreset: (index: number) => void;
  onRoll: () => number;
}

type Status = { phase: 'building'; done: number } | { phase: 'alive' } | { phase: 'failed' };

/** El lienzo 3D. Three.js se carga aparte para que el texto de la portada no espere. */
export const MimicStage = ({ mimic, onReady, onPreset, onRoll }: MimicStageProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<Status>({ phase: 'building', done: 0 });
  const [hint, setHint] = useState<Hint | null>(null);
  const events = useRef({ onReady, onPreset, onRoll });

  useEffect(() => {
    events.current = { onReady, onPreset, onRoll };
  });

  useEffect(() => {
    let gone = false;
    let scene: MimicScene | null = null;
    // El respiro evita construir dos veces con el doble montaje de StrictMode.
    const timer = setTimeout(async () => {
      try {
        const { MimicScene } = await import('@/three/MimicScene');
        if (gone) return;
        scene = await MimicScene.create(canvas.current!, mimic, {
          onHint: setHint,
          onPreset: (index) => events.current.onPreset(index),
          onRoll: () => events.current.onRoll(),
        }, (done) => { if (!gone) setStatus({ phase: 'building', done }); });
        if (gone) { scene.dispose(); return; }
        setStatus({ phase: 'alive' });
        events.current.onReady(scene);
      } catch (error) {
        console.error('No se pudo despertar al mimic en 3D', error);
        if (!gone) setStatus({ phase: 'failed' });
      }
    }, 0);
    return () => {
      gone = true;
      clearTimeout(timer);
      scene?.dispose();
      events.current.onReady(null);
    };
  }, [mimic]);

  return (
    <div className="stage" data-phase={status.phase}>
      <canvas ref={canvas} className="stage__canvas" aria-hidden="true" />
      {status.phase === 'building' && (
        <div className="stage__wait" role="status">
          <span>Waking it up</span>
          <progress value={status.done} max={1} />
        </div>
      )}
      {status.phase === 'failed' && (
        <p className="stage__failed" role="alert">
          This browser can’t draw the 3D mimic. <a href="#classic">The 2D one still bites.</a>
        </p>
      )}
      {hint && (
        <div className="stage__hint" style={{ left: hint.x, top: hint.y }} data-flip={hint.x > window.innerWidth - 240 || undefined} aria-hidden="true">
          <strong>{hint.title}</strong>
          {hint.value && <b>{hint.value}</b>}
          {hint.note && <span>{hint.note}</span>}
        </div>
      )}
    </div>
  );
};
