import './Flat.css';
import { memo, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react';
import { LOGO_HEIGHT, LOGO_PATH, LOGO_WIDTH } from '@/data/logo';
import { FIRST_MIDI, LAST_MIDI, isBlackKey, noteName } from '@/data/note';
import { LOWER_TEETH, TOOTH_SCALE, UPPER_TEETH, lowerAt, upperAt } from '@/data/teeth';
import { useMimicKeys } from '@/hooks/useMimicKeys';
import type { Instrument } from '@/synth/Instrument';
import {
  BOARDS, CHEEK_WHEELS, EYE_SPOTS, LOGO, PANEL_SIZE, PLACEMENTS, PRESET_BUTTONS, SCREWS, SECTIONS, type Placement,
} from '@/synth/panelLayout';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';
import { FEELINGS } from '@/synth/Mood';
import { PRESETS } from '@/synth/presets';

// El mimic de frente y en plano: el mismo panel que el modelo 3D (synth/panelLayout),
// dibujado como la ilustración original. Sirve para decidir dónde va cada control
// y para tocar cuando no hay WebGL.

const U = 100; // píxeles por unidad del modelo
const SIDE = 66, LID = 74, STRIP = 74, KEYBED = 236, BASE = 96;
const PANEL_H = PANEL_SIZE.height * U;
const W = PANEL_SIZE.width * U + SIDE * 2;
const PANEL_BOTTOM = LID + PANEL_H;
const KEYS_TOP = PANEL_BOTTOM + STRIP;
const KEYS_BOTTOM = KEYS_TOP + KEYBED;
const H = KEYS_BOTTOM + BASE;
const KEYS_LEFT = SIDE + 145, KEYS_WIDTH = 1030;

const X = (x: number) => SIDE + (x + PANEL_SIZE.width / 2) * U;
const Y = (v: number) => PANEL_BOTTOM - v * U;

interface PartProps { t: number; p: Placement }

const Knob = ({ t, p }: PartProps) => (
  <g transform={`scale(${p.scale ?? 1})`}>
    {p.fleshy && <circle r={36} className="flesh ink" />}
    {Array.from({ length: 11 }, (_, i) => {
      const a = ((135 + i * 27) * Math.PI) / 180;
      return !p.fleshy && <circle key={i} cx={Math.cos(a) * 32} cy={Math.sin(a) * 32} r={1.6} className="burnt" />;
    })}
    <circle r={24} className="knob ink" />
    <circle r={17} cy={-3} className="knob-top" />
    <line y1={-19} y2={-7} className="mark" transform={`rotate(${-135 + 270 * t})`} />
  </g>
);

const Fader = ({ t, p }: PartProps) => {
  const h = p.travel! * U;
  return (
    <g>
      {Array.from({ length: 9 }, (_, i) => {
        const y = -(h * i) / 8, r = i % 4 ? 14 : 19;
        return <path key={i} d={`M${-r} ${y}H-7M7 ${y}H${r}`} className="tick" />;
      })}
      <rect x={-4} y={-h - 8} width={8} height={h + 16} rx={3} className="slot" />
      <g transform={`translate(0 ${-h * t})`}>
        <rect x={-16} y={-9} width={32} height={18} rx={3} className="knob ink" />
        <line x1={-12} x2={12} y1={-1} y2={-1} className="mark" />
      </g>
    </g>
  );
};

const Wheel = ({ t, h = 100, w = 34 }: { t: number; h?: number; w?: number }) => {
  const ridge = 20, shift = (t * 80) % ridge;
  return (
    <g>
      <rect x={-w / 2 - 4} y={-h / 2} width={w + 8} height={h} rx={4} className="slot" />
      <rect x={-w / 2} y={-h / 2 + 5} width={w} height={h - 10} rx={9} className="bone ink" />
      {Array.from({ length: Math.floor((h - 18) / ridge) }, (_, i) => (
        <line key={i} x1={-w / 2 + 5} x2={w / 2 - 5} y1={h / 2 - 12 - i * ridge - shift} y2={h / 2 - 12 - i * ridge - shift} className="ridge" />
      ))}
    </g>
  );
};

const Lever = ({ t }: { t: number }) => (
  <g>
    {[-2, -1, 0, 1, 2].map((n) => (
      <text key={n} x={26} y={-n * 17 + 5} className="digit">{n > 0 ? `+${n}` : n}</text>
    ))}
    <rect x={-6} y={-42} width={12} height={84} rx={6} className="slot" />
    <rect x={-13} y={-13 + (0.5 - t) * 68} width={26} height={26} rx={10} className="knob ink" />
  </g>
);

const Toggle = ({ t }: { t: number }) => (
  <g>
    <circle r={13} className="iron ink" />
    <rect x={-6} y={t > 0.5 ? -32 : 2} width={12} height={30} rx={6} className="iron ink" />
    <text y={-38} className="digit digit--mid">on</text>
  </g>
);

const draw = (p: Placement, t: number) => {
  switch (p.kind) {
    case 'knob': return <Knob t={t} p={p} />;
    case 'fader': return <Fader t={t} p={p} />;
    case 'wheel': return <Wheel t={t} />;
    case 'lever': return <Lever t={t} />;
    case 'toggle': return <Toggle t={t} />;
  }
};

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
      <rect x={grab[0]} y={grab[1]} width={grab[2]} height={grab[3]} rx={6} className="grab" />
      {children}
    </g>
  );
};

const GRAB: Record<Placement['kind'], (p: Placement) => [number, number, number, number]> = {
  knob: () => [-34, -34, 68, 68],
  fader: (p) => [-24, -p.travel! * U - 16, 48, p.travel! * U + 32],
  wheel: () => [-23, -52, 46, 104],
  lever: () => [-24, -46, 66, 92],
  toggle: () => [-28, -44, 56, 88],
};

const fang = (x: number, y: number, len: number, w: number, dir: 1 | -1, lean: number) =>
  `M${x - w / 2} ${y}C${x - w / 2} ${y + dir * len * 0.5} ${x + lean} ${y + dir * len * 0.85} ${x + lean} ${y + dir * len}C${x + lean + w * 0.12} ${y + dir * len * 0.8} ${x + w / 2} ${y + dir * len * 0.5} ${x + w / 2} ${y}Q${x} ${y - dir * w * 0.5} ${x - w / 2} ${y}Z`;

/** Encía y dientes: lóbulos sueltos con un trazo oscuro detrás que los une en una sola silueta. */
const Jaw = ({ upper }: { upper: boolean }) => {
  const teeth = (upper ? UPPER_TEETH : LOWER_TEETH).map(([px, len], i) => ({
    x: KEYS_LEFT + (upper ? upperAt : lowerAt)(px) * KEYS_WIDTH, len: len * TOOTH_SCALE * U * 0.92, w: 15 + len * 0.17, lean: Math.sin(i * 4.1) * 4,
  }));
  const y = upper ? KEYS_TOP - 30 : KEYS_BOTTOM + 44;
  const lobes = teeth.map((t, i) => (
    <ellipse key={i} cx={t.x} cy={y + (upper ? -4 : 6)} rx={t.w * 0.85 + 7} ry={(upper ? 17 : 15) + t.len * 0.24} />
  ));
  const band = <rect x={KEYS_LEFT} y={upper ? y - 12 : y - 4} width={KEYS_WIDTH} height={24} rx={12} />;
  return (
    <g className="jaw">
      <g className="flesh-line">{band}{lobes}</g>
      <g className="flesh">{band}{lobes}</g>
      {teeth.map((t, i) => <path key={i} d={fang(t.x, y, t.len, t.w, upper ? 1 : -1, t.lean)} className="tooth ink" />)}
    </g>
  );
};

const Eye = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M${-r * 1.9} ${r * 0.1}C${-r * 1.5} ${-r * 1.7} ${r * 1.2} ${-r * 1.9} ${r * 1.9} ${-r * 0.2}C${r * 1.8} ${r * 1.5} ${-r * 1.1} ${r * 1.9} ${-r * 1.9} ${r * 0.1}Z`} className="flesh ink" />
    <path d={`M${-r} 0Q0 ${-r * 1.25} ${r} 0Q0 ${r * 1.25} ${-r} 0Z`} className="iris ink" />
    <ellipse rx={r * 0.13} ry={r * 0.56} className="pupil" />
  </g>
);

/** Todo lo que no cambia al tocar. Va aparte para no redibujarlo con cada perilla. */
const Body = memo(() => (
  <g>
    <rect x={2} y={2} width={W - 4} height={H - 4} rx={26} className="leather ink" />
    <rect x={13} y={13} width={W - 26} height={H - 26} rx={18} className="stitch" />
    <rect x={SIDE - 13} y={LID - 8} width={W - (SIDE - 13) * 2} height={H - LID - 8} rx={6} className="stitch" />
    <rect x={SIDE} y={14} width={W - SIDE * 2} height={LID - 14} className="leather-dark ink" />
    {[430, 880].map((x) => <rect key={x} x={X(-6.4) + x} y={4} width={62} height={LID - 2} rx={4} className="leather ink" />)}

    {BOARDS.map((b, i) => (
      <g key={i}>
        <rect x={X(b.x0)} y={Y(b.v1)} width={(b.x1 - b.x0) * U} height={(b.v1 - b.v0) * U} className="wood ink" />
        {Array.from({ length: Math.round((b.v1 - b.v0) * 7) }, (_, k) => {
          const y = Y(b.v1) + 13 + k * 14.6, x0 = X(b.x0) + 8 + ((k * 97 + i * 61) % 180), len = 90 + ((k * 137 + i * 53) % 260);
          return <path key={k} d={`M${x0} ${y}q${len / 2} ${k % 2 ? 5 : -5} ${Math.min(len, X(b.x1) - 8 - x0)} 0`} className="grain" />;
        })}
      </g>
    ))}
    {SCREWS.map(([x, v], i) => <circle key={i} cx={X(x)} cy={Y(v)} r={5} className="iron ink" />)}
    {SECTIONS.map((s) => (
      <g key={s.title}>
        <path d={`M${X(s.x0)} ${Y(s.v) + 13}v-9H${X(s.x1)}v9`} className="bracket" />
        <text x={X((s.x0 + s.x1) / 2)} y={Y(s.v) - 3} className="heading">{s.title}</text>
      </g>
    ))}
    {PLACEMENTS.map((p) => <text key={p.id} x={X(p.x)} y={Y(p.labelV) + 5} className={p.kind === 'fader' ? 'label label--tight' : 'label'}>{p.label}</text>)}
    <path
      d={LOGO_PATH} fillRule="evenodd" className="burnt"
      transform={`translate(${X(LOGO.x - LOGO.width / 2)} ${Y(LOGO.v) - (LOGO_HEIGHT * LOGO.width * U) / LOGO_WIDTH / 2}) scale(${(LOGO.width * U) / LOGO_WIDTH})`}
    />
    <Eye x={X(EYE_SPOTS.big.x)} y={Y(EYE_SPOTS.big.v)} r={36} />
    <Eye x={X(EYE_SPOTS.small.x)} y={Y(EYE_SPOTS.small.v)} r={24} />

    <rect x={SIDE} y={PANEL_BOTTOM} width={W - SIDE * 2} height={STRIP} className="wood wood--dark ink" />
    <rect x={SIDE} y={KEYS_TOP} width={W - SIDE * 2} height={KEYBED} className="leather-dark ink" />
    <rect x={KEYS_LEFT} y={KEYS_TOP - 6} width={KEYS_WIDTH} height={KEYBED + 40} className="slot" />
    <rect x={SIDE} y={KEYS_BOTTOM + 34} width={W - SIDE * 2} height={BASE - 44} className="wood wood--dark ink" />
  </g>
));
Body.displayName = 'Body';

const WHITES = Array.from({ length: LAST_MIDI - FIRST_MIDI + 1 }, (_, i) => FIRST_MIDI + i).filter((n) => !isBlackKey(n));
const STEP = KEYS_WIDTH / WHITES.length;

const Keys = ({ mimic }: { mimic: Instrument }) => {
  const held = useRef(new Map<number, number>());
  const down = useSyncExternalStore(mimic.performer.subscribe, () => mimic.performer.pressed);
  const play = (e: PointerEvent, midi: number) => {
    void mimic.engine.initialize();
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    held.current.set(e.pointerId, midi);
    mimic.performer.noteOn(midi);
  };
  const lift = (e: PointerEvent) => {
    const midi = held.current.get(e.pointerId);
    if (midi !== undefined) mimic.performer.noteOff(midi);
    held.current.delete(e.pointerId);
  };
  const slide = (e: PointerEvent, midi: number) => { if (held.current.has(e.pointerId)) { lift(e); play(e, midi); } };
  const key = (midi: number, x: number, w: number, h: number, name: string) => (
    <rect
      key={midi} x={x} y={KEYS_TOP - 6} width={w} height={h} rx={3} className={`${name} ink`} data-down={down.has(midi) || undefined}
      onPointerDown={(e) => play(e, midi)} onPointerEnter={(e) => slide(e, midi)}
    ><title>{noteName(midi)}</title></rect>
  );
  return (
    <g onPointerUp={lift} onPointerLeave={lift} onPointerCancel={lift}>
      {WHITES.map((midi, i) => key(midi, KEYS_LEFT + i * STEP, STEP, KEYBED - 2, 'white'))}
      {WHITES.map((midi, i) => i < WHITES.length - 1 && isBlackKey(midi + 1) && key(midi + 1, KEYS_LEFT + (i + 1) * STEP - 12, 24, KEYBED * 0.6, 'black'))}
    </g>
  );
};

const leave = () => { window.location.hash = ''; };

export default function Flat({ mimic }: { mimic: Instrument }) {
  const values = useSyncExternalStore(mimic.patch.subscribe, () => mimic.patch.snapshot);
  const [preset, setPreset] = useState(mimic.preset);
  const load = (index: number) => { void mimic.engine.initialize(); mimic.loadPreset(index); setPreset(index); };
  useMimicKeys(mimic, leave);
  const mood = useSyncExternalStore(mimic.mood.subscribe, () => mimic.mood.name);

  // Aquí no hay escena que marque el paso, pero el mimic sigue teniendo humor.
  useEffect(() => {
    const beat = setInterval(() => mimic.tick(0.1), 100);
    return () => clearInterval(beat);
  }, [mimic]);

  return (
    <main className="flat">
      <header>
        <h1>The panel, flat</h1>
        <p>Same controls and same sound as the 3D mimic, without the depth.</p>
        <p role="status"><strong>{FEELINGS[mood].title}</strong> {FEELINGS[mood].line}</p>
        <nav><a href="#play">See it in 3D</a> <a href="#">Home</a></nav>
      </header>
      <svg viewBox={`0 0 ${W} ${H + 20}`} className="flat__synth" data-mood={mood} aria-label="Synthmic control panel" role="group">
        <Body />
        {PLACEMENTS.map((p) => (
          <Control key={p.id} mimic={mimic} id={p.id} value={values[p.id]} transform={`translate(${X(p.x)} ${Y(p.v)})`} grab={GRAB[p.kind](p)}>
            {draw(p, toUnit(p.id, values[p.id]))}
          </Control>
        ))}
        {PRESET_BUTTONS.map((b, i) => (
          <g
            key={b.label} transform={`translate(${X(b.x)} ${Y(b.v)})`} className="control" role="button" tabIndex={0} aria-label={`Load ${PRESETS[i].name}`}
            onClick={() => load(i)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); load(i); } }}
          >
            <title>{`${PRESETS[i].name}. ${PRESETS[i].line}`}</title>
            <rect x={-18} y={-18} width={90} height={36} className="grab" />
            <rect x={-15} y={-13} width={30} height={26} rx={9} className="bone ink" />
            {preset === i && <circle r={4} className="lit" />}
            <text x={22} y={5} className="label label--left">{b.label}</text>
          </g>
        ))}
        {CHEEK_WHEELS.map(({ id, label }, i) => (
          <g key={id}>
            <Control mimic={mimic} id={id} value={values[id]} transform={`translate(${SIDE + 44 + i * 60} ${KEYS_TOP + 100})`} grab={[-26, -66, 52, 132]}>
              <Wheel t={toUnit(id, values[id])} h={124} w={30} />
            </Control>
            <text x={SIDE + 44 + i * 60} y={KEYS_TOP + 188} className="label label--gold">{label}</text>
          </g>
        ))}
        <Keys mimic={mimic} />
        <g pointerEvents="none"><Jaw upper /><Jaw upper={false} /></g>
      </svg>
    </main>
  );
}
