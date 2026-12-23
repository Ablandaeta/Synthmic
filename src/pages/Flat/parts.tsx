import type { Placement } from '@/synth/panelLayout';
import { KEY_BOTTOM, U } from './plan';

// Las piezas que se mueven. Van en SVG con degradados que siguen a la misma lámpara que el
// relieve: luz de arriba a la izquierda, sombra abajo a la derecha.

/** Los degradados que comparten todas. */
export const Paints = () => (
  <defs>
    <radialGradient id="f-skirt" cx=".34" cy=".26" r=".85"><stop offset="0" stopColor="#6a625b" /><stop offset=".45" stopColor="#35302c" /><stop offset="1" stopColor="#0f0c0a" /></radialGradient>
    <radialGradient id="f-cap" cx=".32" cy=".24" r=".95"><stop offset="0" stopColor="#7b726a" /><stop offset=".4" stopColor="#453f3a" /><stop offset="1" stopColor="#1b1715" /></radialGradient>
    <linearGradient id="f-fader" x2="0" y2="1"><stop offset="0" stopColor="#8a8078" /><stop offset=".22" stopColor="#4a433e" /><stop offset=".5" stopColor="#2b2623" /><stop offset="1" stopColor="#100d0b" /></linearGradient>
    <radialGradient id="f-iron" cx=".32" cy=".26" r=".9"><stop offset="0" stopColor="#d6cbbd" /><stop offset=".35" stopColor="#857b70" /><stop offset="1" stopColor="#2c2622" /></radialGradient>
    <linearGradient id="f-stick" x2="1" y2="0"><stop offset="0" stopColor="#5e564f" /><stop offset=".3" stopColor="#cfc4b6" /><stop offset=".65" stopColor="#70675e" /><stop offset="1" stopColor="#2a2420" /></linearGradient>
    <radialGradient id="f-ebony" cx=".33" cy=".25" r=".95"><stop offset="0" stopColor="#a69a8e" /><stop offset=".22" stopColor="#4f4640" /><stop offset="1" stopColor="#0f0c0b" /></radialGradient>
    <radialGradient id="f-dome" cx=".36" cy=".3" r=".85"><stop offset="0" stopColor="#fff6dd" /><stop offset=".45" stopColor="#ecd8ad" /><stop offset="1" stopColor="#94714a" /></radialGradient>
    <linearGradient id="f-roll" x2="0" y2="1"><stop offset="0" stopColor="#5d4329" /><stop offset=".2" stopColor="#d9c296" /><stop offset=".42" stopColor="#f8ebcb" /><stop offset=".72" stopColor="#cfb382" /><stop offset="1" stopColor="#4a331f" /></linearGradient>
    <linearGradient id="f-tooth" x2="0" y2="1"><stop offset="0" stopColor="#a87c4c" /><stop offset=".4" stopColor="#ecdab2" /><stop offset="1" stopColor="#fff3d6" /></linearGradient>
    <linearGradient id="f-white" x2="0" y2="1"><stop offset="0" stopColor="#6d5032" /><stop offset=".14" stopColor="#b79c70" /><stop offset=".36" stopColor="#e6d2a6" /><stop offset=".8" stopColor="#f2e3bf" /><stop offset="1" stopColor="#e5cfa0" /></linearGradient>
    <linearGradient id="f-white-down" x2="0" y2="1"><stop offset="0" stopColor="#4d3721" /><stop offset=".3" stopColor="#ad9263" /><stop offset="1" stopColor="#d3ba87" /></linearGradient>
    <linearGradient id="f-black" x2="1" y2="0"><stop offset="0" stopColor="#6d625a" /><stop offset=".2" stopColor="#3d3530" /><stop offset=".75" stopColor="#25201d" /><stop offset="1" stopColor="#0d0a09" /></linearGradient>
    <linearGradient id="f-black-top" x2="0" y2="1"><stop offset="0" stopColor="#1b1613" /><stop offset=".6" stopColor="#3f3732" /><stop offset="1" stopColor="#5d534c" /></linearGradient>
    <linearGradient id="f-lid" x2="0" y2="1"><stop offset="0" stopColor="#a94c4a" /><stop offset=".7" stopColor="#d87a74" /><stop offset="1" stopColor="#e9958c" /></linearGradient>
    <linearGradient id="f-lid-low" x2="0" y2="1"><stop offset="0" stopColor="#dd837c" /><stop offset="1" stopColor="#994341" /></linearGradient>
    <linearGradient id="f-shade" x2="0" y2="1"><stop offset="0" stopColor="#2b0c08" stopOpacity=".78" /><stop offset=".5" stopColor="#2b0c08" stopOpacity="0" /></linearGradient>
    <linearGradient id="f-gum-shade" x2="0" y2="1"><stop offset="0" stopColor="#1a0805" stopOpacity=".85" /><stop offset=".45" stopColor="#1a0805" stopOpacity=".38" /><stop offset="1" stopColor="#1a0805" stopOpacity="0" /></linearGradient>
    <linearGradient id="f-under" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={KEY_BOTTOM} y2={KEY_BOTTOM + 34}><stop offset="0" stopColor="#160616" stopOpacity=".9" /><stop offset="1" stopColor="#160616" stopOpacity="0" /></linearGradient>
  </defs>
);

interface PartProps { t: number; p: Placement }

/** El canto acanalado de la perilla. */
const FLUTES = (() => {
  const points = Array.from({ length: 132 }, (_, i) => {
    const a = (i / 132) * Math.PI * 2, r = 17.4 - 1.5 * (0.5 + 0.5 * Math.cos(a * 22)) ** 2;
    return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
})();

const Knob = ({ t, p }: PartProps) => {
  const n = p.id === 'wave' ? 3 : 10;
  return (
    <g transform={`scale(${p.scale ?? 1})`}>
      {!p.fleshy && Array.from({ length: n + 1 }, (_, i) => {
        const a = ((135 + (270 * i) / n) * Math.PI) / 180;
        return <circle key={i} cx={Math.cos(a) * 31} cy={Math.sin(a) * 31} r={1.7} className="burnt" />;
      })}
      <circle r={23} fill="url(#f-skirt)" />
      <g transform={`rotate(${-135 + 270 * t})`}><path d={FLUTES} fill="#211c19" /></g>
      <circle r={15.6} fill="url(#f-cap)" />
      <path d="M-11.5 -8.5A14.3 14.3 0 0 1 4 -13.7" className="glint" />
      <path d="M0 -4.5V-16" className="mark" transform={`rotate(${-135 + 270 * t})`} />
    </g>
  );
};

const Fader = ({ t, p }: PartProps) => {
  const h = p.travel! * U;
  return (
    <g>
      {Array.from({ length: 9 }, (_, i) => {
        const y = -(h * i) / 8, r = i % 4 ? 13 : 17;
        return <path key={i} d={`M${-r} ${y}H-8M8 ${y}H${r}`} className="tick" />;
      })}
      <g transform={`translate(0 ${-h * t})`}>
        <rect x={-13} y={-3} width={32} height={16} rx={5} className="cast" />
        <rect x={-15.5} y={-8.5} width={31} height={17} rx={4} fill="url(#f-fader)" />
        <rect x={-12.5} y={-5.5} width={25} height={8.5} rx={2.5} fill="#4c4540" />
        <path d="M-12 -.8H12" className="mark mark--thin" />
      </g>
    </g>
  );
};

export const Wheel = ({ t, h = 96, w = 32 }: { t: number; h?: number; w?: number }) => {
  // Las crestas giran con la rueda: cerca de los bordes se juntan, como en un cilindro.
  const ridges = Array.from({ length: 15 }, (_, i) => (i - 7) * 0.4 + (t - 0.5) * 1.5).filter((a) => Math.abs(a) < 1.35);
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={8} fill="url(#f-roll)" />
      {ridges.map((a, i) => {
        const y = -Math.sin(a) * (h / 2 - 3), k = Math.cos(a);
        return (
          <g key={i} opacity={0.25 + 0.75 * k}>
            <path d={`M${-w / 2 + 2} ${y + 3.2 * k}Q0 ${y + 5.4 * k} ${w / 2 - 2} ${y + 3.2 * k}`} className="ridge" />
            <path d={`M${-w / 2 + 3} ${y - 0.5 * k}Q0 ${y + 1.4 * k} ${w / 2 - 3} ${y - 0.5 * k}`} className="ridge ridge--lit" />
          </g>
        );
      })}
    </g>
  );
};

const Lever = ({ t }: { t: number }) => (
  <g>
    {[-2, -1, 0, 1, 2].map((n) => (
      <text key={n} x={29} y={-n * 17 + 5} className="digit">{n > 0 ? `+${n}` : n}</text>
    ))}
    <g transform={`translate(0 ${(0.5 - t) * 62})`}>
      <ellipse cx={5} cy={7} rx={15} ry={14} className="cast" />
      <circle r={16} fill="url(#f-iron)" />
      <circle cy={-1} r={12} fill="url(#f-ebony)" />
    </g>
  </g>
);

const Toggle = ({ t, p }: PartProps) => {
  const small = p.scale !== undefined;
  return (
    <g transform={`scale(${p.scale ?? 1})`}>
      <path d="M-12 0L-6 -10.4H6L12 0L6 10.4H-6Z" fill="url(#f-iron)" />
      <circle r={6.5} fill="#2a2420" />
      <g transform={`scale(1 ${t > 0.5 ? 1 : -1})`}>
        <path d="M-3.4 0L-5.4 -24A5.4 5.4 0 0 1 5.4 -24L3.4 0Z" fill="url(#f-stick)" />
      </g>
      <text x={small ? 23 : 0} y={small ? -13 : -38} className="digit digit--mid">on</text>
    </g>
  );
};

/** La pieza que toca en cada sitio del panel. */
export const Piece = ({ p, t }: PartProps) => {
  switch (p.kind) {
    case 'knob': return <Knob t={t} p={p} />;
    case 'fader': return <Fader t={t} p={p} />;
    case 'wheel': return <Wheel t={t} />;
    case 'lever': return <Lever t={t} />;
    case 'toggle': return <Toggle t={t} p={p} />;
  }
};

export const BoneButton = ({ lit }: { lit: boolean }) => (
  <g>
    <circle r={19} fill="url(#f-iron)" />
    <circle r={15} fill="#1b130d" />
    <circle r={14} cy={lit ? 1.2 : -0.6} fill="url(#f-dome)" opacity={lit ? 0.78 : 1} />
  </g>
);

/** La boca del estómago: siete colmillos en corro que se encogen al abrirse. */
export const Maw = ({ state }: { state: string }) => (
  <g className="maw" data-state={state}>
    <circle r={21} className="throat" />
    {Array.from({ length: 7 }, (_, i) => (
      <g key={i} transform={`rotate(${(i / 7) * 360}) translate(0 -21)`}>
        <path d="M-6 -1.5C-5.2 6 -2 11 0 15.5C2 11 5.2 6 6 -1.5Z" fill="url(#f-tooth)" className="maw__fang" />
      </g>
    ))}
  </g>
);
