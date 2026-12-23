import { lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { useSynth } from '@/hooks';
import { Home } from '@/pages/Home/Home';
import { Instrument } from '@/synth/Instrument';

const Classic = lazy(() => import('@/pages/Classic/Classic'));
const Flat = lazy(() => import('@/pages/Flat/Flat'));

const onHashChange = (listen: () => void) => {
  window.addEventListener('hashchange', listen);
  return () => window.removeEventListener('hashchange', listen);
};

/** Cuatro pantallas: portada (#), tocar (#play), el panel en plano (#flat) y el primer sinte 2D (#classic). */
export default function App() {
  const synth = useSynth();
  const [mimic] = useState(() => new Instrument(synth));
  const route = useSyncExternalStore(onHashChange, () => window.location.hash.slice(1));

  if (route === 'classic') return <Suspense fallback={null}><Classic /></Suspense>;
  if (route === 'flat') return <Suspense fallback={null}><Flat mimic={mimic} /></Suspense>;
  return <Home mimic={mimic} playing={route === 'play'} />;
}
