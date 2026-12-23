import { useEffect, useRef, useState } from 'react';
import { lipsAt } from '@/audio/Vowel';
import type { Instrument } from '@/synth/Instrument';
import type { MoodName } from '@/synth/Mood';
import { BLINK, Spring, blinkAt, gestureOf } from '@/three/gestures';
import { clamp, lerp } from '@/three/noise';
import { irisPixels } from '@/three/painters';
import { EYES, FLOOR, H, KEY_BOTTOM, TONGUE_X, W } from './plan';

// Lo que está vivo: ojos, boca y lengua. Hace los mismos gestos que el modelo 3D
// (three/gestures), pero en vez de doblar una malla mueve unas cuantas curvas.

const damp = (from: number, to: number, speed: number, dt: number) => lerp(from, to, 1 - Math.exp(-speed * dt));

/** El globo del ojo del modelo, hecho imagen una sola vez. */
const irisUrl = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  // En los tests no hay lienzo de verdad.
  const ctx = typeof ImageData === 'undefined' ? null : canvas.getContext('2d');
  if (!ctx) return '';
  ctx.putImageData(new ImageData(irisPixels(256), 256, 256), 0, 0);
  return canvas.toDataURL();
};

/** Borde de un párpado: una curva de comisura a comisura que pasa por `y` en el centro. */
const edge = (a: number, y: number, tilt: number) => `Q0 ${(2 * y).toFixed(1)} ${a} ${tilt.toFixed(1)}`;

/** La lengua: cuelga de debajo de las teclas, se tumba en la mesa y se riza. */
const tongue = (reach: number, time: number, lash: number, tap: number) => {
  const spine: { x: number; y: number; nx: number; ny: number; half: number }[] = [];
  const steps = 30, long = 40 + 420 * reach;
  let x = TONGUE_X, y = KEY_BOTTOM - 12, turn = 0;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    // Baja recta hasta la mesa y allí se tumba hacia la izquierda, con la punta levantada.
    const down = clamp((y - FLOOR + 14) / 46);
    const goal = down * 1.5 + Math.sin(time * 1.5 - k * 5) * (0.1 + 0.25 * lash) * k + (k > 0.7 ? (k - 0.7) * (1.6 + tap * 2.4) : 0);
    turn += (goal - turn) * 0.34;
    const half = 27 * Math.pow(1 - k ** 1.9, 0.72) * (0.6 + 0.4 * Math.min(1, reach * 1.4)) + 0.6;
    spine.push({ x, y, nx: Math.cos(turn), ny: Math.sin(turn), half });
    x -= Math.sin(turn) * (long / steps);
    y += Math.cos(turn) * (long / steps);
  }
  // `across` recorre el ancho de lado a lado, de -1 a 1; el volumen son cintas cada vez más finas, una sobre otra.
  const line = (across: number, from = 0, to = steps + 1) => spine.slice(from, to).map((p) => `${(p.x + p.nx * p.half * across).toFixed(1)} ${(p.y + p.ny * p.half * across).toFixed(1)}`);
  const band = (a: number, b: number) => `M${line(a).join('L')}L${line(b).reverse().join('L')}Z`;
  return { body: band(-1, 1), mid: band(-0.92, 0.72), top: band(-0.74, 0.3), groove: `M${line(0.06, 0, steps - 6).join('L')}`, light: `M${line(-0.5, 3, steps - 4).join('L')}` };
};

export const Face = ({ mimic }: { mimic: Instrument }) => {
  const root = useRef<SVGSVGElement>(null);
  const [iris] = useState(irisUrl);

  useEffect(() => {
    const svg = root.current!;
    const page = svg.parentElement!;
    const eyes = [...svg.querySelectorAll('.eye')].map((el) => {
      const get = (name: string) => el.querySelector<SVGElement>(`.${name}`)!;
      return { ball: get('eye__ball'), slit: get('eye__slit'), tint: get('eye__tint'), upper: get('eye__upper'), lower: get('eye__lower'), crease: get('eye__crease'), rim: get('eye__rim') };
    });
    const [skin, mid, top, groove, light, shadow, under] = ['skin', 'mid', 'top', 'groove', 'light', 'shadow', 'root'].map((c) => `tongue__${c}`).map((c) => svg.querySelector<SVGElement>(`.${c}`)!);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const { patch, performer, mood, stomach } = mimic;
    const gape = new Spring(0, 260, 0.45);
    const pointer = { x: 0, y: 0, seen: false };
    let last = performance.now(), time = 0, since = 0, feeling: MoodName = mood.name, energy = 0, reach = 0;
    let yaw = 0, pitch = 0, up = 0, low = 0.3, slant = 0, wide = 0.24, next = 2, blink = 9, wink = 9, glance = [0, 0], look = 1, awake = 0;

    const onMove = (e: PointerEvent) => {
      const r = page.getBoundingClientRect();
      pointer.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      pointer.y = clamp(1 - ((e.clientY - r.top) / r.height) * 2, -1, 1);
      pointer.seen = true;
      mood.notice();
    };
    const unsubscribe = mimic.subscribeStomach((event) => { if (event === 'burp') { gape.speed += 14; wink = 0; } if (event === 'chew') blink = 0; });

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now; time += dt; since += dt; blink += dt; wink += dt * 0.6; next -= dt; look -= dt;
      if (mood.name !== feeling) {
        if (mood.name === 'happy') wink = 0;
        if (mood.name === 'angry' || feeling === 'asleep') gape.speed += 5;
        feeling = mood.name; since = 0;
      }
      const { body } = mood.feeling, gesture = gestureOf(feeling, calm ? 0 : since);
      const level = clamp((mimic.engine.level || 0) * 3);
      energy = damp(energy, level, level > energy ? 26 : 5, dt);
      awake = damp(awake, body.wake, body.wake > awake ? 7 : 1.4, dt);

      // ── Ojos ──
      if (next < 0) { blink = 0; next = Math.random() > 0.82 ? BLINK + 0.08 : 1.8 + Math.random() * 4.2; }
      if (look < 0) { glance = [(Math.random() - 0.5) * 0.5, (Math.random() - 0.35) * 0.26]; look = 0.8 + Math.random() * 2.6; }
      let goal = glance;
      if (performer.busy && performer.lastMidi !== null) goal = [((performer.lastMidi - 62.5) / 21.5) * 0.7, -0.45];
      else if (gesture.look) goal = gesture.look;
      else if (pointer.seen) goal = [pointer.x * 0.62 + glance[0] * 0.12, pointer.y * 0.4 + glance[1] * 0.12];
      const dart = gesture.look ? 7 : 16;
      yaw = damp(yaw, goal[0], dart, dt); pitch = damp(pitch, goal[1], dart, dt);
      up = damp(up, body.lids * gesture.lids + energy * 0.25, 14, dt);
      low = damp(low, body.under, 7, dt); slant = damp(slant, body.slant, 7, dt);
      wide = damp(wide, body.pupil + energy * 0.5 * (body.pupil > 0.05 ? 1 : 0.2), 6, dt);
      eyes.forEach((eye, i) => {
        const { a, b, r } = EYES[i];
        const shut = Math.max(blinkAt(blink - i * 0.025), i ? blinkAt(wink) : 0);
        const top = clamp((up + pitch * 0.28) * (1 - shut), 0, 1.15), bottom = clamp(low - Math.max(0, pitch) * 0.1, 0, 1.1) * clamp(top * 4); // al cerrar, el de abajo sube a encontrarse
        const tilt = slant * b * 0.75 * (i ? -1 : 1) * (1 - shut);
        const y0 = lerp(b * 0.42, -b * 1.02, top), y1 = lerp(b * 0.42, b * 1.02, bottom);
        const x = Math.sin(yaw) * r * 0.62, y = -Math.sin(pitch) * r * 0.62;
        eye.ball.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
        eye.slit.setAttribute('rx', (r * (0.045 + 0.2 * clamp(wide))).toFixed(2));
        eye.slit.setAttribute('ry', (r * 0.44).toFixed(2));
        eye.tint.setAttribute('fill', body.iris);
        const far = a * 1.12;
        eye.upper.setAttribute('d', `M${-far} ${(-tilt).toFixed(1)}${edge(far, y0, tilt)}V${-b * 2}H${-far}Z`);
        eye.lower.setAttribute('d', `M${-far} ${b * 0.1}${edge(far, y1, b * 0.1)}V${b * 2}H${-far}Z`);
        eye.rim.setAttribute('d', `M${-far} ${(-tilt).toFixed(1)}${edge(far, y0, tilt)}`);
        eye.crease.setAttribute('d', `M${-far} ${(-tilt - 3).toFixed(1)}${edge(far, y0 - b * 0.3, tilt - 3)}`);
      });

      // ── Boca ──
      const talk = patch.get('talk') * clamp(energy * 3), lips = lipsAt(patch.get('mod') / 100);
      const munch = stomach.state === 'chewing' ? 0.5 + 0.5 * Math.sin((calm ? 0 : stomach.time) * 13) : 0;
      const idle = energy * 0.7 + body.gape + gesture.gape;
      const open = gape.step(clamp(lerp(idle, lips.gape + lips.pucker * 0.5, talk) + (stomach.state === 'swallowing' ? 0.75 : 0) + munch * 0.45), dt);
      page.style.setProperty('--gape', (calm ? open * 0.4 : open).toFixed(3));
      page.style.setProperty('--wake', awake.toFixed(3));

      // ── Lengua ──
      reach = damp(reach, patch.get('tongue') && awake > 0.6 ? 1 : 0, reach < 0.5 ? 2.4 : 3.4, dt);
      const shape = tongue(reach, calm ? 0 : time, clamp(energy + body.lash), gesture.tap * Math.max(0, Math.sin(since * 9)));
      for (const el of [skin, shadow, under]) el.setAttribute('d', shape.body);
      mid.setAttribute('d', shape.mid); top.setAttribute('d', shape.top);
      groove.setAttribute('d', shape.groove); light.setAttribute('d', shape.light);
      svg.dataset.tongue = reach > 0.04 ? 'out' : 'in';
      request = requestAnimationFrame(frame);
    };
    let request = requestAnimationFrame(frame);
    window.addEventListener('pointermove', onMove);
    return () => { cancelAnimationFrame(request); window.removeEventListener('pointermove', onMove); unsubscribe(); };
  }, [mimic]);

  return (
    <svg ref={root} viewBox={`0 0 ${W} ${H}`} className="flat__face" aria-hidden="true">
      <defs>
        {EYES.map(({ a, b }, i) => (
          <clipPath key={i} id={`f-eye-${i}`}><path d={`M${-a * 1.03} 0Q0 ${-b * 2.12} ${a * 1.03} 0Q0 ${b * 2.12} ${-a * 1.03} 0Z`} /></clipPath>
        ))}
        <clipPath id="f-mouth"><rect y={KEY_BOTTOM} x={0} width={W} height={H} /></clipPath>
      </defs>
      <g clipPath="url(#f-mouth)" className="tongue">
        <path className="tongue__shadow" transform="translate(10 11)" />
        <path className="tongue__skin" />
        <path className="tongue__mid" />
        <path className="tongue__top" />
        <path className="tongue__groove" />
        <path className="tongue__light" />
        <path className="tongue__root" fill="url(#f-under)" />
      </g>
      {EYES.map(({ x, y, a, b, r }, i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="eye" clipPath={`url(#f-eye-${i})`}>
            <rect x={-a * 1.2} y={-b * 1.2} width={a * 2.4} height={b * 2.4} fill="#c9a58c" />
            <g className="eye__ball">
              {iris && <image href={iris} x={-r * 1.25} y={-r * 1.25} width={r * 2.5} height={r * 2.5} />}
              <circle r={r * 0.86} className="eye__tint" />
              <ellipse className="eye__slit" rx={4} ry={r * 0.44} />
            </g>
            <rect x={-a * 1.2} y={-b * 1.1} width={a * 2.4} height={b * 2.2} fill="url(#f-shade)" />
            <ellipse cx={-r * 0.2} cy={-r * 0.24} rx={r * 0.13} ry={r * 0.09} className="eye__glint" transform="rotate(-24)" />
            <circle cx={r * 0.24} cy={r * 0.2} r={r * 0.045} className="eye__glint" opacity=".6" />
            <path className="eye__lower" fill="url(#f-lid-low)" />
            <path className="eye__upper" fill="url(#f-lid)" />
            <path className="eye__crease" />
            <path className="eye__rim" />
          </g>
        </g>
      ))}
    </svg>
  );
};
