import './Home.css';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import sketch from '@/assets/sketch.jpg';
import { Logo } from '@/components/atoms/Logo';
import { ControlsDrawer } from '@/components/modules/ControlsDrawer';
import { MimicStage } from '@/components/modules/MimicStage';
import { useMimicKeys } from '@/hooks/useMimicKeys';
import type { Instrument } from '@/synth/Instrument';
import { FEELINGS, type MoodName } from '@/synth/Mood';
import type { Digestion, StomachEvent } from '@/synth/Stomach';
import type { MimicScene } from '@/three/MimicScene';
import type { ViewName } from '@/three/views';

interface HomeProps {
  mimic: Instrument;
  playing: boolean;
}

const REPO = 'https://github.com/Ablandaeta/Synthmic';

// El teclado de la PC tal y como toca el mimic: negras arriba, blancas abajo.
const BLACK_ROW = ['W', 'E', '', 'T', 'Y', 'U', '', 'O', 'P'];
const WHITE_ROW = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';'];

const TRY_MOODS: MoodName[] = ['asleep', 'sleepy', 'happy', 'angry', 'bored'];

/** Lo que hace el botón del estómago en cada momento. */
const FEED: Record<Digestion, string> = { empty: 'Feed it', swallowing: 'Make it chew', chewing: 'Make it burp' };
const DIGESTION: Record<StomachEvent, string> = {
  open: 'Its mouth is open. Play something, then press again.',
  chew: 'Chewing. Play over it, or make it burp.',
  nothing: 'Nothing to chew. Play while its mouth is open.',
  burp: 'Excuse you.',
  choke: 'It choked. This browser can’t record sound.',
};

const leave = () => { if (window.location.hash === '#play') window.location.hash = ''; };

const verdict = (roll: number) => {
  if (roll === 1) return 'A 1. It yawned.';
  if (roll === 20) return 'Natural 20. Good luck with that.';
  if (roll < 8) return `A ${roll}. Barely stirred.`;
  if (roll < 15) return `A ${roll}. Something shifted.`;
  return `A ${roll}. That’s not a normal noise.`;
};

export const Home = ({ mimic, playing }: HomeProps) => {
  const scene = useRef<MimicScene | null>(null);
  const [alive, setAlive] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [notice, setNotice] = useState('');
  const [rolled, setRolled] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const view = useRef<ViewName>('hero');
  const scroll = useRef(0);
  const singing = useSyncExternalStore(mimic.subscribeSinging, () => mimic.isSinging);
  const mood = useSyncExternalStore(mimic.mood.subscribe, () => mimic.mood.name);
  const { title, line } = FEELINGS[mood];
  const digestion = useSyncExternalStore(mimic.stomach.subscribe, () => mimic.stomach.state);

  const onReady = useCallback((next: MimicScene | null) => {
    scene.current = next;
    setAlive(next !== null);
    next?.show(view.current);
  }, []);

  const onPreset = useCallback((index: number) => {
    const { name, line } = mimic.loadPreset(index);
    setNotice(`${name}. ${line}.`);
  }, [mimic]);

  const onRoll = useCallback(() => {
    const value = mimic.roll();
    setRolled(value);
    // En su sección el resultado ya sale junto al botón.
    if (view.current !== 'dice') setNotice(verdict(value));
    return value;
  }, [mimic]);

  const rollFromPage = () => {
    void mimic.engine.initialize();
    const value = onRoll();
    scene.current?.throwDie(value);
  };

  const toggleSong = () => { if (mimic.isSinging) mimic.hush(); else void mimic.sing(); };

  const feed = () => { void mimic.engine.initialize(); mimic.stomach.press(); };

  useMimicKeys(mimic, leave, playing);

  useEffect(() => mimic.subscribeStomach((event) => {
    setNotice(DIGESTION[event]);
    scene.current?.gulp(event);
  }), [mimic]);

  // ── Cámara: sigue a la sección visible, o se planta delante al tocar ──
  useEffect(() => {
    const go = (name: ViewName) => { view.current = name; scene.current?.show(name); };
    if (playing) {
      go('play');
      document.documentElement.classList.add('is-playing');
      return () => {
        document.documentElement.classList.remove('is-playing');
        window.scrollTo(0, scroll.current);
        setDrawer(false);
      };
    }
    const onScroll = () => { scroll.current = window.scrollY; };
    window.addEventListener('scroll', onScroll, { passive: true });
    const seen = new IntersectionObserver(
      (entries) => { for (const e of entries) if (e.isIntersecting) go((e.target as HTMLElement).dataset.view as ViewName); },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    document.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => seen.observe(el));
    return () => { window.removeEventListener('scroll', onScroll); seen.disconnect(); };
  }, [playing]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3200);
    return () => clearTimeout(timer);
  }, [notice]);

  const saveModel = async () => {
    if (!scene.current) return;
    setSaving(true);
    try {
      const { downloadModel } = await import('@/three/exportModel');
      await downloadModel(scene.current);
    } catch (error) {
      console.error('No se pudo exportar el modelo', error);
      setNotice('The model wouldn’t export. Try again.');
    }
    setSaving(false);
  };

  const songButton = (className: string) => (
    <button type="button" className={className} onClick={toggleSong} aria-pressed={singing}>
      {singing ? 'Make it stop' : 'Let it sing'}
    </button>
  );

  return (
    <div className="home" data-playing={playing || undefined} data-alive={alive || undefined}>
      <MimicStage mimic={mimic} onReady={onReady} onPreset={onPreset} onRoll={onRoll} />
      <p className="notice" role="status" data-show={notice !== '' || undefined}>{notice}</p>

      {playing ? (
        <>
          <nav className="playbar" aria-label="Instrument">
            <a href="#">Leave</a>
            <p className="mood" data-mood={mood} role="status"><strong>{title}</strong> <span>{line}</span></p>
            {songButton('')}
            <button type="button" onClick={feed}>{FEED[digestion]}</button>
            <button type="button" onClick={() => setDrawer((open) => !open)} aria-expanded={drawer}>Controls</button>
          </nav>
          <p className="playhelp">
            <span><kbd>A</kbd> to <kbd>;</kbd> play</span>
            <span><kbd>Shift</kbd> hits harder</span>
            <span><kbd>Z</kbd> <kbd>X</kbd> octave</span>
            <span><kbd>Space</kbd> feeds it</span>
            <span>Drag a knob up or down</span>
            <span>Drag the table to look around</span>
            <span className="playhelp__tall">Turn it sideways for bigger keys</span>
          </p>
          {drawer && <ControlsDrawer mimic={mimic} onClose={() => setDrawer(false)} />}
        </>
      ) : (
        <main className="pitch">
          <section className="scene scene--hero" data-view="hero">
            <div className="copy">
              <h1>Careful, that’s not a keyboard.</h1>
              <div className="lede">
                <p>Synthmic is a synthesizer with fangs, two eyes and a tongue. It runs in your browser and every part of it plays. Go ahead, press a key.</p>
                <div className="actions">
                  <a className="button" href="#play">Play it</a>
                  {songButton('link')}
                </div>
              </div>
            </div>
          </section>

          <section className="scene" data-view="mouth">
            <div className="copy">
              <h2>Put your hands in its mouth</h2>
              <p>Forty-four bone keys sit between the jaws. Click one, drag across them for a run, or play from the keyboard you’re already using. Closer to the edge is louder.</p>
              <div className="keymap" role="img" aria-label="Computer keys A to semicolon play the white notes; W, E, T, Y, U, O and P play the black ones.">
                <div className="keymap__black">{BLACK_ROW.map((k, i) => <kbd key={i} data-gap={!k || undefined}>{k}</kbd>)}</div>
                <div className="keymap__white">{WHITE_ROW.map((k) => <kbd key={k}>{k}</kbd>)}</div>
              </div>
              <p className="aside"><kbd>Z</kbd> and <kbd>X</kbd> move it down or up an octave. Hold <kbd>Shift</kbd> to hit harder.</p>
            </div>
          </section>

          <section className="scene scene--right" data-view="eyes">
            <div className="copy">
              <h2>The eyes follow your notes</h2>
              <p>They track your cursor until you play something, then they track the key. Louder notes widen the pupils and open the jaw.</p>
            </div>
          </section>

          <section className="scene" data-view="panel">
            <div className="copy">
              <h2>Nothing on the panel is painted on</h2>
              <p>It reads left to right, the way the sound travels: voice, shape, throat, effects. Turn up Talk, then move the Mod wheel, and its lips will say it with you.</p>
              <p>Three bone buttons hold ready-made sounds: a growl, a crypt choir and a lullaby. You can also <a href="#flat">play the panel flat</a>.</p>
            </div>
          </section>

          <section className="scene scene--right" data-view="moods">
            <div className="copy">
              <h2>It has moods</h2>
              <p>They come from how you treat it. A steady hand makes it happy and the sound brightens. Hammer the keys, or pull its tongue, and it growls over whatever you play.</p>
              <p>Walk away and it turns back into furniture. See for yourself:</p>
              <div className="moods" role="group" aria-label="Put it in a mood">
                {TRY_MOODS.map((name) => (
                  <button key={name} type="button" aria-pressed={mood === name} onClick={() => mimic.mood.force(name)}>{FEELINGS[name].title}</button>
                ))}
              </div>
              <p className="aside">Want a quieter housemate? Turn the Temper knob down and your sound stays as you set it.</p>
            </div>
          </section>

          <section className="scene" data-view="mouth">
            <div className="copy">
              <h2>Stop, and it answers</h2>
              <p>Play a few notes and wait. It works out your key and plays something back: brighter if it’s happy, wrong on purpose if you’ve made it angry.</p>
              <p>You can feed it, too. Press Eat, play, press again, and it chews on what you played, over and over, until you make it burp.</p>
              <div className="actions"><a className="button" href="#play">Play it</a></div>
            </div>
          </section>

          <section className="scene scene--right" data-view="dice">
            <div className="copy">
              <h2>Roll for a new voice</h2>
              <p>The d20 rewrites the sound. A 1 hardly moves it. A 20 takes it somewhere you’ll struggle to get back from.</p>
              <div className="actions">
                <button type="button" className="button" onClick={rollFromPage}>Roll the d20</button>
                <span className="rolled" role="status">{rolled !== null && verdict(rolled)}</span>
              </div>
            </div>
          </section>

          <section className="paper">
            <figure>
              <img src={sketch} width={1500} height={817} loading="lazy" alt="The original illustration: a wooden synthesizer seen from the front, with fangs above and below the keys, two reptile eyes and a long purple tongue." />
            </figure>
            <div className="paper__text">
              <h2>First it was a drawing</h2>
              <p>Synthmic began as one developer’s way to learn how sound works in a browser: oscillators, envelopes, filters, and a lot of tests. The drawing came with it. This is that drawing, finally able to bite.</p>
              <p>The first version, flat and just as playable, is <a href="#classic">still here</a>. The code is <a href={REPO}>on GitHub</a>.</p>
              <div className="actions">
                <a className="button" href="#play">Play it</a>
                <button type="button" className="link" onClick={saveModel} disabled={!alive || saving}>
                  {saving ? 'Packing the model…' : 'Download the 3D model (.glb, 32 MB)'}
                </button>
              </div>
            </div>
            <Logo className="paper__logo" />
          </section>
        </main>
      )}
    </div>
  );
};
