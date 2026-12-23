import './Flat.css';
import { memo, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { LOGO_HEIGHT, LOGO_PATH, LOGO_WIDTH } from '@/data/logo';
import { isBlackKey, noteName } from '@/data/note';
import { useMimicKeys } from '@/hooks/useMimicKeys';
import type { Instrument } from '@/synth/Instrument';
import { FEELINGS } from '@/synth/Mood';
import { BOARDS, CHEEK_WHEELS, EAT_BUTTON, LOGO, PLACEMENTS, PRESET_BUTTONS, SECTIONS, type Placement } from '@/synth/panelLayout';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';
import { PRESETS } from '@/synth/presets';
import type { Digestion } from '@/synth/Stomach';
import { Face } from './Face';
import { BoneButton, Maw, Paints, Piece, Wheel } from './parts';
import {
  CHEEK_WHEEL, FLOOR, H, KEYBED, KEYS_LEFT, KEYS_RIGHT, KEYS_TOP, KEYS_WIDTH, KEY_BOTTOM, KEY_STEP as STEP, KEY_TOP, PANEL_BOTTOM, PARTS, SIDE,
  U, W, WHITES, X, Y, type Box,
} from './plan';
import { useRelief } from './useRelief';

// El mimic de frente y en plano: el modelo 3D aplastado como un bajorrelieve. Por capas,
// de atrás adelante: el cuerpo tallado (carve), los mandos y las teclas en SVG, las dos
// encías talladas y, encima, los ojos y la lengua (Face).

interface ControlProps {
  mimic: Instrument;
  id: ParamId;
  value: number;
  transform: string;
  /** Zona de agarre: [x, y, ancho, alto]. */
  grab: [number, number, number, number];
  children: React.ReactNode;
}

/** Arrastre, rueda del ratón y flechas: lo que toda pieza del panel sabe hacer. */
const Control = ({ mimic, id, value, transform, grab, children }: ControlProps) => {
  const drag = useRef<{ x: number; y: number; from: number } | null>(null);
  const { label, hint, format, min, max, step, spring } = PARAMS[id];
  const isSwitch = step === max - min;
  const t = toUnit(id, value);
  const move = (unit: number) => mimic.patch.set(id, fromUnit(id, unit));

  const onPointerDown = (e: PointerEvent<SVGGElement>) => {
    void mimic.engine.initialize();
    if (isSwitch) { move(t > 0.5 ? 0 : 1); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, from: t };
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag.current) return;
    const { x, y, from } = drag.current;
    move(from + ((y - e.clientY + (e.clientX - x) * 0.5) / 170) * (e.shiftKey ? 0.2 : 1));
  };
  const onPointerUp = () => {
    if (drag.current && spring) mimic.patch.set(id, PARAMS[id].initial);
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (isSwitch && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); move(t > 0.5 ? 0 : 1); return; }
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    move(t + way * (step ? step / (max - min) : 0.04));
  };

  return (
    <g
      transform={transform}
      className="control"
      tabIndex={0}
      role={isSwitch ? 'switch' : 'slider'}
      aria-label={label}
      {...(isSwitch ? { 'aria-checked': value === max } : { 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': value, 'aria-valuetext': format(value) })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <title>{`${label}: ${format(value)}. ${hint}`}</title>
      <rect x={grab[0]} y={grab[1]} width={grab[2]} height={grab[3]} rx={8} className="grab" />
      {children}
    </g>
  );
};

const GRAB: Record<Placement['kind'], (p: Placement) => [number, number, number, number]> = {
  knob: ({ scale = 1 }) => [-34 * scale, -34 * scale, 68 * scale, 68 * scale],
  fader: (p) => [-21, -p.travel! * U - 14, 42, p.travel! * U + 28],
  wheel: () => [-23, -52, 46, 104],
  lever: () => [-24, -46, 66, 92],
  toggle: ({ scale = 1 }) => [-28 * scale, -36 * scale, 56 * scale, 72 * scale],
};

/** La silueta, sin tallar: lo que se ve el segundo que tarda la arcilla. */
const Blank = memo(() => (
  <svg viewBox={`0 0 ${W} ${H}`} className="flat__layer flat__blank" aria-hidden="true">
    <path d={`M8 6H${W - 8}V${FLOOR}H8Z`} fill="#6b3522" />
    {BOARDS.map((b, i) => <rect key={i} x={X(b.x0) + 2} y={Y(b.v1) + 2} width={(b.x1 - b.x0) * U - 4} height={(b.v1 - b.v0) * U - 4} rx={5} fill="#8a7558" />)}
    <rect x={SIDE} y={PANEL_BOTTOM} width={W - SIDE * 2} height={KEYS_TOP - PANEL_BOTTOM} fill="#7a674c" />
    <rect x={KEYS_LEFT - 8} y={KEYS_TOP - 20} width={KEYS_WIDTH + 16} height={KEYBED + 60} rx={10} fill="#0e0806" />
  </svg>
));
Blank.displayName = 'Blank';

/** Rótulos marcados a fuego. Van aparte para no redibujarlos con cada perilla. */
const Lettering = memo(() => (
  <g className="lettering">
    {SECTIONS.map((s) => (
      <g key={s.title}>
        <path d={`M${X(s.x0)} ${Y(s.v) + 13}v-9H${X(s.x1)}v9`} className="bracket" />
        <text x={X((s.x0 + s.x1) / 2)} y={Y(s.v) - 3} className="heading">{s.title}</text>
      </g>
    ))}
    {PLACEMENTS.map((p) => <text key={p.id} x={X(p.x)} y={Y(p.labelV) + 5} className={p.kind === 'fader' || p.scale ? 'label label--tight' : 'label'}>{p.label}</text>)}
    {PRESET_BUTTONS.map((b) => <text key={b.label} x={X(b.x) + 25} y={Y(b.v) + 5} className="label label--tight label--left">{b.label}</text>)}
    <text x={X(EAT_BUTTON.x)} y={Y(EAT_BUTTON.labelV) + 5} className="label">{EAT_BUTTON.label}</text>
    <path
      d={LOGO_PATH} fillRule="evenodd" className="burnt"
      transform={`translate(${X(LOGO.x - LOGO.width / 2)} ${Y(LOGO.v) - (LOGO_HEIGHT * LOGO.width * U) / LOGO_WIDTH / 2}) scale(${(LOGO.width * U) / LOGO_WIDTH})`}
    />
  </g>
));
Lettering.displayName = 'Lettering';

const WHITE_H = KEY_BOTTOM - KEY_TOP, BLACK_H = KEYBED * 0.62, BLACK_W = 23;

const Keys = ({ mimic }: { mimic: Instrument }) => {
  const held = useRef(new Map<number, number>());
  const down = useSyncExternalStore(mimic.performer.subscribe, () => mimic.performer.pressed);
  const play = (e: PointerEvent, midi: number) => {
    void mimic.engine.initialize();
    const target = e.target as Element;
    target.releasePointerCapture?.(e.pointerId);
    held.current.set(e.pointerId, midi);
    // Cuanto más cerca del borde, más palanca: suena más fuerte. Igual que en el 3D.
    const { top, height } = target.getBoundingClientRect();
    const near = height ? Math.min(1, Math.max(0, (e.clientY - top) / height)) : 0.6;
    mimic.performer.noteOn(midi, 0.35 + 0.65 * near);
  };
  const lift = (e: PointerEvent) => {
    const midi = held.current.get(e.pointerId);
    if (midi !== undefined) mimic.performer.noteOff(midi);
    held.current.delete(e.pointerId);
  };
  const slide = (e: PointerEvent, midi: number) => { if (held.current.has(e.pointerId)) { lift(e); play(e, midi); } };
  const touch = (midi: number) => ({ onPointerDown: (e: PointerEvent) => play(e, midi), onPointerEnter: (e: PointerEvent) => slide(e, midi) });

  return (
    <g className="keys" onPointerUp={lift} onPointerLeave={lift} onPointerCancel={lift}>
      {WHITES.map((midi, i) => {
        const x = KEYS_LEFT + i * STEP;
        return (
          <g key={midi} className="key" data-down={down.has(midi) || undefined}>
            <rect x={x + 1.2} y={KEY_TOP} width={STEP - 2.4} height={WHITE_H} rx={4} className="white" {...touch(midi)}><title>{noteName(midi)}</title></rect>
            <path d={`M${x + 3} ${KEY_TOP}V${KEY_TOP + WHITE_H - 5}`} className="key__lit" />
            <path d={`M${x + STEP - 3} ${KEY_TOP}V${KEY_TOP + WHITE_H - 5}`} className="key__shade" />
          </g>
        );
      })}
      {WHITES.map((midi, i) => {
        if (i === WHITES.length - 1 || !isBlackKey(midi + 1)) return null;
        const x = KEYS_LEFT + (i + 1) * STEP - BLACK_W / 2;
        return (
          <g key={midi + 1} className="key key--black" data-down={down.has(midi + 1) || undefined}>
            <rect x={x + 3} y={KEY_TOP} width={BLACK_W + 4} height={BLACK_H + 9} rx={6} className="cast" />
            <rect x={x} y={KEY_TOP} width={BLACK_W} height={BLACK_H} rx={4} className="black" {...touch(midi + 1)}><title>{noteName(midi + 1)}</title></rect>
            <rect x={x + 3.5} y={KEY_TOP} width={BLACK_W - 8} height={BLACK_H - 12} rx={3} className="black__top" />
          </g>
        );
      })}
      {/* La sombra de la encía sobre las teclas. */}
      <rect x={KEYS_LEFT} y={KEY_TOP} width={KEYS_RIGHT - KEYS_LEFT} height={78} fill="url(#f-gum-shade)" pointerEvents="none" />
    </g>
  );
};

/** Qué hace el botón EAT según lo que lleve en el estómago. */
const FEEDING: Record<Digestion, string> = {
  empty: 'Feed it a phrase',
  swallowing: 'Swallowing. Press again and it chews',
  chewing: 'Chewing. Press to make it burp',
};

const Eat = ({ mimic }: { mimic: Instrument }) => {
  const state = useSyncExternalStore(mimic.stomach.subscribe, () => mimic.stomach.state);
  const press = () => { void mimic.engine.initialize(); mimic.stomach.press(); };
  const isPress = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <g
      transform={`translate(${X(EAT_BUTTON.x)} ${Y(EAT_BUTTON.v)})`} className="control" role="button" tabIndex={0}
      aria-label={`${EAT_BUTTON.label}: ${FEEDING[state]}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); press(); }}
      onPointerUp={() => mimic.stomach.release()} onPointerCancel={() => mimic.stomach.release()}
      onKeyDown={(e) => { if (isPress(e)) { e.preventDefault(); if (!e.repeat) press(); } }}
      onKeyUp={(e) => { if (isPress(e)) mimic.stomach.release(); }}
    >
      <title>{FEEDING[state]}</title>
      <circle r={36} className="grab" />
      <Maw state={state} />
    </g>
  );
};

/** Un trozo del dibujo, como sitio dentro del escenario. */
const place = ({ x0, y0, x1, y1 }: Box) => ({ left: `${(x0 / W) * 100}%`, top: `${(y0 / H) * 100}%`, width: `${((x1 - x0) / W) * 100}%`, height: `${((y1 - y0) / H) * 100}%` });

const leave = () => { window.location.hash = ''; };

export default function Flat({ mimic }: { mimic: Instrument }) {
  const values = useSyncExternalStore(mimic.patch.subscribe, () => mimic.patch.snapshot);
  const mood = useSyncExternalStore(mimic.mood.subscribe, () => mimic.mood.name);
  const [preset, setPreset] = useState(mimic.preset);
  const page = useRelief();
  const load = (index: number) => { void mimic.engine.initialize(); mimic.loadPreset(index); setPreset(index); };
  useMimicKeys(mimic, leave, true);

  // Aquí no hay escena que marque el paso, pero el mimic sigue teniendo humor.
  useEffect(() => {
    const beat = setInterval(() => mimic.tick(0.1), 100);
    return () => clearInterval(beat);
  }, [mimic]);

  return (
    <main className="flat" ref={page}>
      <header>
        <h1>The panel, flat</h1>
        <p role="status"><strong>{FEELINGS[mood].title}</strong> {FEELINGS[mood].line}</p>
        <nav><a href="#play">See it in 3D</a> <a href="#">Home</a></nav>
      </header>
      <div className="flat__scroll">
        <div className="flat__stage">
          <Blank />
          <canvas data-part="body" className="flat__layer flat__clay" aria-hidden="true" />
          <svg viewBox={`0 0 ${W} ${H}`} className="flat__layer flat__synth" aria-label="Synthmic control panel" role="group">
            <Paints />
            <Lettering />
            {PLACEMENTS.map((p) => (
              <Control key={p.id} mimic={mimic} id={p.id} value={values[p.id]} transform={`translate(${X(p.x)} ${Y(p.v)})`} grab={GRAB[p.kind](p)}>
                <Piece p={p} t={toUnit(p.id, values[p.id])} />
              </Control>
            ))}
            {PRESET_BUTTONS.map((b, i) => (
              <g
                key={b.label} transform={`translate(${X(b.x)} ${Y(b.v)})`} className="control" role="button" tabIndex={0}
                aria-label={`Load ${PRESETS[i].name}`} aria-pressed={preset === i}
                onClick={() => load(i)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); load(i); } }}
              >
                <title>{`${PRESETS[i].name}. ${PRESETS[i].line}`}</title>
                <rect x={-20} y={-19} width={100} height={38} rx={8} className="grab" />
                <BoneButton lit={preset === i} />
              </g>
            ))}
            <Eat mimic={mimic} />
            {CHEEK_WHEELS.map(({ id, label }, i) => (
              <g key={id}>
                <Control mimic={mimic} id={id} value={values[id]} transform={`translate(${CHEEK_WHEEL.x(i)} ${CHEEK_WHEEL.y})`} grab={[-26, -66, 52, 132]}>
                  <Wheel t={toUnit(id, values[id])} h={CHEEK_WHEEL.h} w={CHEEK_WHEEL.w} />
                </Control>
                <text x={CHEEK_WHEEL.x(i)} y={CHEEK_WHEEL.y + 84} className="label label--gold">{label}</text>
              </g>
            ))}
            <Keys mimic={mimic} />
          </svg>
          <canvas data-part="ivory" className="flat__clay flat__ivory" style={place(PARTS.ivory)} aria-hidden="true" />
          <canvas data-part="lower" className="flat__clay flat__jaw flat__jaw--lower" style={place(PARTS.lower)} aria-hidden="true" />
          <canvas data-part="upper" className="flat__clay flat__jaw flat__jaw--upper" style={place(PARTS.upper)} aria-hidden="true" />
          <Face mimic={mimic} />
        </div>
      </div>
    </main>
  );
}
