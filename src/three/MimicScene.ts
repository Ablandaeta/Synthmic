import * as THREE from 'three';
import { lipsAt } from '@/audio/Vowel';
import type { Instrument } from '@/synth/Instrument';
import type { Digestion, StomachEvent } from '@/synth/Stomach';
import { FEELINGS, type MoodName } from '@/synth/Mood';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';
import { PRESETS } from '@/synth/presets';
import { noteName } from '@/data/note';
import { createEnvironment, createLights } from './lighting';
import { buildMimic, type MimicModel } from './buildMimic';
import { BLINK, Spring, blinkAt, gestureOf, type Gesture } from './gestures';
import { KEYS, PANEL } from './layout';
import { clamp, lerp, makeRng, smoothstep } from './noise';
import type { Control, PresetButton } from './parts/controls';
import type { KeyRig } from './parts/keyboard';
import { flicker } from './parts/clutter';
import { faceUp } from './parts/props';
import { plainMeshes } from './plainMeshes';
import { VIEWS, type View, type ViewName } from './views';
import { awakeAt, bake, warpPoint } from './warp';

/** Lo que la interfaz muestra junto al cursor. */
export interface Hint { title: string; value: string; note: string; x: number; y: number }

export interface SceneEvents {
  onHint: (hint: Hint | null) => void;
  onPreset: (index: number) => void;
  onRoll: () => number;
}

type Hit =
  | { kind: 'key'; key: KeyRig; velocity: number }
  | { kind: 'control'; control: Control }
  | { kind: 'preset'; preset: PresetButton }
  | { kind: 'maw' }
  | { kind: 'die' }
  | { kind: 'tongue' };

/** Aproxima `from` a `to` sin depender de los FPS. */
const damp = (from: number, to: number, speed: number, dt: number) => lerp(from, to, 1 - Math.exp(-speed * dt));

const RATIO_MAX = 2;

/** El botón del estómago hace una cosa distinta según lo que lleve dentro. */
const MAW: Record<Digestion, { value: string; note: string }> = {
  empty: { value: 'feed it', note: 'Press, play something, press again' },
  swallowing: { value: 'swallowing', note: 'Play. Press again and it chews' },
  chewing: { value: 'chewing', note: 'Press to make it burp' },
};

/** El plano del panel y el de las mejillas antes de doblarse. */
const FACE = new THREE.Plane().setFromNormalAndCoplanarPoint(
  new THREE.Vector3(0, Math.sin(PANEL.tilt), Math.cos(PANEL.tilt)), new THREE.Vector3(0, PANEL.y, PANEL.z),
);
const CHEEK = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.15);

export class MimicScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(27, 1, 0.5, 120);
  private canvas: HTMLCanvasElement;
  private model: MimicModel;
  private instrument: Instrument;
  private events: SceneEvents;
  private candles: THREE.PointLight[];
  private environment: THREE.WebGLRenderTarget;
  private clock = new THREE.Timer();
  private abort = new AbortController();
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private rng = makeRng(Date.now());

  // Cámara
  private view: View = VIEWS.hero;
  private eye = { target: new THREE.Vector3(...VIEWS.hero.target), azimuth: 0.62, elevation: 0.5, width: 23, height: 13, shift: new THREE.Vector2(0, 0.1) };
  private orbit = { azimuth: 0, elevation: 0, zoom: 1 };
  private playing = false;

  // Puntero
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(0, 0);
  private pointerSeen = false;
  private moved = false;
  private targets: THREE.Object3D[];
  private panelTargets: THREE.Object3D[];
  private held = new Map<number, number>(); // puntero → nota
  private drag: { id: number; control: Control; x: number; y: number; from: number } | null = null;
  private turning: { id: number; x: number; y: number } | null = null;
  private feeding: number | null = null;

  // Criatura
  private position = new Map<ParamId, number>();
  private body = { ...FEELINGS.calm.body, wake: 0, pose: 0 };
  // Todo lo que se mueve en el cuerpo va por muelles: llega, se pasa un poco y se asienta.
  private springs = {
    pose: new Spring(0, 120, 0.62), stretch: new Spring(0, 150, 0.66), gape: new Spring(0, 260, 0.45), grin: new Spring(0, 60, 0.4),
    pucker: new Spring(0, 110, 0.5), belly: new Spring(0, 70, 0.4), maw: new Spring(0, 170, 0.45),
    lean: new Spring(0, 34, 0.35), twist: new Spring(0, 30, 0.3), nod: new Spring(0, 60, 0.4), sag: new Spring(0, 40, 0.35),
  };
  private breath = 0;
  private yawn = 0;
  private mood: MoodName = 'calm';
  private moodTime = 0;
  /** Hacia qué lado ladeó la tapa con la última nota: alterna, como quien sigue el ritmo. */
  private beat = 1;
  private bob = 0;
  private iris = new THREE.Color('#ffffff');
  private irisGoal = new THREE.Color();
  private energy = 0;
  /** Cuánto de lo que suena lo está diciendo con los labios. */
  private speech = 0;
  private bite = 0;
  private lids = 0;
  private under = 1;
  private slant = 0;
  private awake = 0;
  private nextBlink = 2.4;
  /** Segundos desde que empezó el parpadeo de cada ojo. Negativo: todavía no le toca. */
  private blinks: [number, number] = [9, 9];
  private winking = 0;
  private gaze = new THREE.Vector2();
  private glance = new THREE.Vector2();
  private nextGlance = 1;
  private reach = 1;
  private throwing: { t: number; yaw: number; from: THREE.Quaternion; to: THREE.Quaternion; spin: THREE.Vector3; home: THREE.Vector3 } | null = null;

  static async create(canvas: HTMLCanvasElement, instrument: Instrument, events: SceneEvents, onProgress: (done: number) => void) {
    // Primero WebGL: si no hay, falla rápido y la página muestra la ilustración.
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    try {
      return new MimicScene(renderer, canvas, await buildMimic(onProgress), instrument, events);
    } catch (error) {
      renderer.dispose();
      throw error;
    }
  }

  private constructor(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, model: MimicModel, instrument: Instrument, events: SceneEvents) {
    this.renderer = renderer;
    this.canvas = canvas;
    this.model = model;
    this.instrument = instrument;
    this.events = events;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, RATIO_MAX));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.12;

    const lights = createLights();
    this.candles = lights.candles;
    this.environment = createEnvironment(renderer);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.8;
    this.scene.background = new THREE.Color('#2f2820'); // el borde de la pared
    this.scene.add(lights.group, model.room, model.props, model.synth);

    for (const c of model.controls) {
      const t = toUnit(c.id, instrument.patch.get(c.id));
      this.position.set(c.id, t);
      c.set(t);
    }
    this.targets = [model.keyboard, model.tongue.object, model.d20.object];
    this.panelTargets = [...model.controls.map((c) => c.object), ...model.presets.map((p) => p.object), model.maw.object];
    model.eyes.forEach((e) => e.lids(0, 0, 0));

    model.maw.open(0);

    this.listen();
    this.resize();
    renderer.setAnimationLoop(this.frame);
  }

  // ── API para la página ─────────────────────────────────────────────────────

  show(name: ViewName) {
    this.view = VIEWS[name];
    this.playing = name === 'play';
    this.orbit = { azimuth: 0, elevation: 0, zoom: 1 };
    this.canvas.style.touchAction = this.playing ? 'none' : 'pan-y';
    // Al llegar a otra sección tiene que estar despierto para la foto.
    this.instrument.mood.poke();
  }

  /** Lanza el dado; `value` ya está decidido, la animación solo lo cuenta. */
  throwDie(value: number) {
    const { object } = this.model.d20;
    const yaw = (this.rng() - 0.5) * 0.9;
    this.model.halo.visible = false;
    this.throwing = {
      t: 0, yaw,
      from: object.quaternion.clone(),
      to: faceUp(this.model.d20, value, yaw),
      spin: new THREE.Vector3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).normalize(),
      home: object.position.clone().setY(this.model.d20.rest),
    };
  }

  /** Guiña el ojo pequeño. */
  wink() {
    this.blinks[1] = 0;
    this.winking = 1;
  }

  /** Le pasa algo en el estómago: lo nota todo el cuerpo. */
  gulp(event: StomachEvent) {
    if (this.calm.matches) return;
    const { stretch, gape, nod } = this.springs;
    if (event === 'open') stretch.speed += 0.35;
    if (event === 'chew') { stretch.speed -= 0.8; this.blinks = [0, -0.02]; }
    if (event === 'burp') { stretch.speed += 1.1; gape.speed += 16; nod.speed -= 0.5; this.bite = 0.8; this.wink(); }
  }

  /** El modelo sin piezas invisibles ni estado, listo para exportar. */
  snapshot() {
    // Aunque esté dormido, se exporta despierto y quieto. El siguiente fotograma lo devuelve a su sitio.
    const { warp, eyes } = this.model;
    eyes.forEach((e, i) => { e.emerge(1); e.lids(0.96, 1, 0); warp.uEyes.value[i].w = 0; });
    this.model.tongue.update(0, 1, 0);
    for (const u of [warp.uStretch, warp.uBreath, warp.uBelly]) u.value = 0;
    warp.uPose.value = 1;
    warp.uHead.value.set(0, 0, 0, 0);
    warp.uMouth.value.set(0, 0, 0);
    this.model.synth.updateMatrixWorld(true);
    const root = new THREE.Group();
    root.name = 'Synthmic';
    this.model.synth.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material as THREE.Material;
      if (!material.colorWrite) return;
      for (const piece of plainMeshes(o.geometry, material)) {
        piece.name = o.name || o.parent?.name || 'part';
        piece.geometry = piece.geometry.clone().applyMatrix4(o.matrixWorld);
        // La deformación vive en la tarjeta gráfica: el archivo la necesita ya hecha.
        if (!o.userData.key) bake(piece.geometry, warp);
        root.add(piece);
      }
    });
    return root;
  }

  get stats() {
    return this.renderer.info.render;
  }

  dispose() {
    this.abort.abort();
    this.renderer.setAnimationLoop(null);
    const textures = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return;
      o.geometry.dispose();
      for (const mat of [o.material, o.customDepthMaterial ?? []].flat() as THREE.Material[]) {
        for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
        mat.dispose();
      }
    });
    textures.forEach((t) => t.dispose());
    this.environment.dispose();
    this.renderer.dispose();
  }

  // ── Entrada ────────────────────────────────────────────────────────────────

  private listen() {
    const { signal } = this.abort;
    const c = this.canvas;
    window.addEventListener('resize', this.resize, { signal });
    window.addEventListener('pointermove', this.onMove, { signal });
    c.addEventListener('pointerdown', this.onDown, { signal });
    window.addEventListener('pointerup', this.onUp, { signal });
    window.addEventListener('pointercancel', this.onUp, { signal });
    c.addEventListener('pointerleave', () => { if (!this.drag) this.events.onHint(null); }, { signal });
    c.addEventListener('wheel', this.onWheel, { signal, passive: false });
    // En la portada se hace scroll con el dedo, salvo que empiece sobre algo tocable.
    c.addEventListener('touchstart', (e) => {
      const touch = e.changedTouches[0];
      if (this.pick(touch.clientX, touch.clientY)) e.preventDefault();
    }, { signal, passive: false });
  }

  private pick(clientX: number, clientY: number): Hit | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2);
    const { raycaster } = this;
    raycaster.setFromCamera(ndc, this.camera);
    const found = raycaster.intersectObjects(this.targets, true);
    raycaster.ray.origin.sub(this.bentBy(raycaster.ray));
    found.push(...raycaster.intersectObjects(this.panelTargets, true));
    found.sort((a, b) => a.distance - b.distance);
    for (const { object, point } of found) {
      const d = object.userData;
      if (d.key) {
        // Cuanto más cerca del borde, más palanca: suena más fuerte.
        const near = clamp((point.z - KEYS.back - 0.6) / (KEYS.front - KEYS.back - 0.9));
        return { kind: 'key', key: d.key as KeyRig, velocity: 0.35 + 0.65 * near };
      }
      if (d.maw) return { kind: 'maw' };
      if (d.control) return { kind: 'control', control: d.control as Control };
      if (d.preset) return { kind: 'preset', preset: d.preset as PresetButton };
      if (d.die) return { kind: 'die' };
      if (d.tongue && object.visible) return { kind: 'tongue' };
    }
    return null;
  }

  /**
   * Cuánto se ha desplazado el trozo de panel que se ve bajo un rayo. La tarjeta gráfica dobla
   * el panel, pero aquí sigue plano: en vez de doblarlo, se corre el rayo lo mismo al revés.
   */
  private bentBy(ray: THREE.Ray) {
    const shift = new THREE.Vector3(), at = new THREE.Vector3(), bent = new THREE.Vector3();
    const probe = ray.clone();
    const plane = ray.intersectPlane(FACE, at) && at.y > PANEL.y - 0.4 ? FACE : CHEEK;
    for (let i = 0; i < 5; i++) {
      probe.origin.copy(ray.origin).sub(shift);
      if (!probe.intersectPlane(plane, at)) break;
      shift.subVectors(warpPoint(this.model.warp, at, bent), at);
    }
    return shift;
  }

  private hint(hit: Hit | null, x: number, y: number) {
    if (!hit) { this.events.onHint(null); return; }
    const { patch } = this.instrument;
    if (hit.kind === 'control') {
      const p = PARAMS[hit.control.id];
      this.events.onHint({ title: p.label, value: p.format(patch.get(hit.control.id)), note: p.hint, x, y });
    } else if (hit.kind === 'key') {
      this.events.onHint({ title: noteName(hit.key.midi + patch.get('octave') * 12), value: '', note: '', x, y });
    } else if (hit.kind === 'preset') {
      const p = PRESETS[hit.preset.index];
      this.events.onHint({ title: p.name, value: 'press', note: p.line, x, y });
    } else if (hit.kind === 'maw') {
      this.events.onHint({ title: 'Stomach', ...MAW[this.instrument.stomach.state], x, y });
    } else if (hit.kind === 'die') {
      this.events.onHint({ title: 'd20', value: 'roll', note: 'A random sound. High rolls get stranger', x, y });
    } else {
      this.events.onHint({ title: 'Tongue', value: 'poke', note: 'Go on, see what happens', x, y });
    }
  }

  private onMove = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.pointerSeen = true;
    this.instrument.mood.notice();

    if (this.drag?.id === e.pointerId) {
      const { control, x, y, from } = this.drag;
      const fine = e.shiftKey ? 0.2 : 1;
      const delta = (y - e.clientY + (e.clientX - x) * 0.5) / control.travel;
      this.instrument.patch.set(control.id, fromUnit(control.id, from + delta * fine));
      this.hint({ kind: 'control', control }, e.clientX, e.clientY);
      return;
    }
    if (this.turning?.id === e.pointerId) {
      this.orbit.azimuth = clamp(this.orbit.azimuth - (e.clientX - this.turning.x) * 0.005, -1.1, 1.1);
      this.orbit.elevation = clamp(this.orbit.elevation + (e.clientY - this.turning.y) * 0.004, -0.42, 0.7);
      this.turning.x = e.clientX;
      this.turning.y = e.clientY;
      return;
    }
    if (this.held.has(e.pointerId)) {
      // Arrastrar por el teclado toca un glissando.
      const hit = this.pick(e.clientX, e.clientY);
      const next = hit?.kind === 'key' ? hit.key.midi : null;
      const now = this.held.get(e.pointerId)!;
      if (next !== null && next !== now) {
        this.instrument.performer.noteOff(now);
        this.instrument.performer.noteOn(next, hit?.kind === 'key' ? hit.velocity : undefined);
        this.held.set(e.pointerId, next);
      }
      return;
    }
    if (e.target === this.canvas) this.moved = true;
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    void this.instrument.engine.initialize();
    const hit = this.pick(e.clientX, e.clientY);
    if (!hit) {
      this.events.onHint(null);
      if (this.playing) this.turning = { id: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    e.preventDefault();
    const { patch, performer, mood } = this.instrument;
    if (hit.kind !== 'key') mood.poke(hit.kind === 'tongue' ? 0.45 : 0);
    switch (hit.kind) {
      case 'key':
        this.held.set(e.pointerId, hit.key.midi);
        performer.noteOn(hit.key.midi, hit.velocity);
        this.events.onHint(null);
        break;
      case 'control': {
        const { id, travel } = hit.control;
        if (!travel) patch.set(id, patch.get(id) ? 0 : 1);
        else this.drag = { id: e.pointerId, control: hit.control, x: e.clientX, y: e.clientY, from: toUnit(id, patch.get(id)) };
        this.hint(hit, e.clientX, e.clientY);
        break;
      }
      case 'preset':
        hit.preset.press = 1;
        this.wink();
        this.events.onPreset(hit.preset.index);
        break;
      case 'maw':
        this.feeding = e.pointerId;
        this.instrument.stomach.press();
        this.hint(hit, e.clientX, e.clientY);
        break;
      case 'die':
        this.throwDie(this.events.onRoll());
        break;
      case 'tongue':
        this.bite = 1;
        patch.set('tongue', 0);
        this.events.onHint(null);
    }
  };

  private onUp = (e: PointerEvent) => {
    const note = this.held.get(e.pointerId);
    if (note !== undefined) {
      this.instrument.performer.noteOff(note);
      this.held.delete(e.pointerId);
    }
    if (this.drag?.id === e.pointerId) {
      const { id } = this.drag.control;
      if (PARAMS[id].spring) this.instrument.patch.set(id, PARAMS[id].initial);
      this.drag = null;
      if (e.pointerType === 'touch') this.events.onHint(null);
    }
    if (this.turning?.id === e.pointerId) this.turning = null;
    if (this.feeding === e.pointerId) {
      this.feeding = null;
      this.instrument.stomach.release();
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (!this.playing) return;
    e.preventDefault();
    const hit = this.pick(e.clientX, e.clientY);
    if (hit?.kind === 'control' && hit.control.travel && !PARAMS[hit.control.id].spring) {
      const { id } = hit.control;
      const { step, min, max } = PARAMS[id];
      const nudge = step ? step / (max - min) : 0.03;
      this.instrument.patch.set(id, fromUnit(id, toUnit(id, this.instrument.patch.get(id)) - Math.sign(e.deltaY) * nudge));
      this.hint(hit, e.clientX, e.clientY);
    } else {
      this.orbit.zoom = clamp(this.orbit.zoom * (1 + e.deltaY * 0.0007), 0.45, 1.5);
    }
  };

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  };

  // ── Cuadro a cuadro ────────────────────────────────────────────────────────

  private frame = (now: number) => {
    this.clock.update(now);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const time = this.clock.getElapsed();
    if (this.moved) {
      this.moved = false;
      const r = this.canvas.getBoundingClientRect();
      const x = r.left + (this.pointer.x + 1) * r.width / 2, y = r.top + (1 - this.pointer.y) * r.height / 2;
      const hit = this.pick(x, y);
      this.canvas.style.cursor = !hit ? (this.playing ? 'grab' : '') : hit.kind === 'control' && hit.control.travel ? 'ns-resize' : 'pointer';
      this.hint(hit, x, y);
    }
    this.moveCamera(dt);
    this.moveCreature(time, dt);
    this.moveDie(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private moveCamera(dt: number) {
    const v = this.view, e = this.eye, aspect = this.camera.aspect;
    const speed = this.calm.matches ? 12 : 2.6;
    const tall = aspect < 0.9;
    const shift = tall && v.shiftTall ? v.shiftTall : v.shift;
    const width = tall && v.widthTall ? v.widthTall : v.width;
    e.target.set(damp(e.target.x, v.target[0], speed, dt), damp(e.target.y, v.target[1], speed, dt), damp(e.target.z, v.target[2], speed, dt));
    const sway = this.calm.matches || this.playing || !this.pointerSeen ? 0 : 1;
    e.azimuth = damp(e.azimuth, v.azimuth + this.orbit.azimuth + sway * this.pointer.x * 0.06, speed, dt);
    e.elevation = damp(e.elevation, clamp(v.elevation + this.orbit.elevation - sway * this.pointer.y * 0.03, 0.12, 1.35), speed, dt);
    e.width = damp(e.width, width * this.orbit.zoom, speed, dt);
    e.height = damp(e.height, v.height * this.orbit.zoom, speed, dt);
    e.shift.set(damp(e.shift.x, shift[0], speed, dt), damp(e.shift.y, shift[1], speed, dt));

    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(e.height / (2 * half), e.width / (2 * half * aspect));
    this.camera.position.set(
      e.target.x + Math.sin(e.azimuth) * Math.cos(e.elevation) * distance,
      e.target.y + Math.sin(e.elevation) * distance,
      e.target.z + Math.cos(e.azimuth) * Math.cos(e.elevation) * distance,
    );
    this.camera.lookAt(e.target);
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.camera.setViewOffset(w, h, -e.shift.x * w, -e.shift.y * h, w, h);
  }

  /** El cuerpo tarda en cambiar de humor: cada rasgo se acerca al del humor actual. */
  private feel(time: number, dt: number) {
    const { body } = this.instrument.mood.feeling;
    const now = this.body;
    // Se despierta de un salto y se duerme poco a poco, hasta quedar recto como un mueble.
    const up = time > 0.9;
    const wake = up ? body.wake : 0, pose = up ? body.pose : 0;
    now.wake = this.calm.matches ? body.wake : damp(now.wake, wake, wake > now.wake ? 7 : 1.1, dt);
    now.pose = this.calm.matches ? body.pose : damp(now.pose, pose, pose > now.pose ? 30 : 1.5, dt);
    for (const key of ['pupil', 'breathRate', 'breathDepth', 'shake', 'gape', 'lash'] as const) now[key] = damp(now[key], body[key], 3, dt);
    this.iris.lerp(this.irisGoal.set(body.iris), 1 - Math.exp(-3 * dt));
    this.breath += dt * now.breathRate;
    return now;
  }

  /** Solo cuando cambia de humor: un sobresalto, un bostezo, un guiño o un tarareo. */
  private react(name: MoodName, dt: number) {
    this.moodTime += dt;
    if (name === this.mood) return;
    if (this.mood === 'asleep' || name === 'angry') {
      this.bite = 1;
      if (!this.calm.matches) this.springs.stretch.speed += name === 'angry' ? 0.9 : 0.7;
    }
    if (name === 'sleepy') this.yawn = 1;
    if (name === 'happy') this.wink();
    if (name === 'bored' && this.playing) this.instrument.hum();
    this.mood = name;
    this.moodTime = 0;
  }

  private moveCreature(time: number, dt: number) {
    const { model, instrument } = this;
    const { patch, performer, mood, stomach } = instrument;
    const calm = this.calm.matches;
    instrument.tick(dt);
    this.react(mood.name, dt);
    const body = this.feel(time, dt);
    const gesture = gestureOf(this.mood, calm ? 0 : this.moodTime);

    // El sonido manda: `energy` sube de golpe y baja despacio.
    const level = clamp(instrument.engine.level * 3);
    this.energy = level > this.energy ? damp(this.energy, level, 26, dt) : damp(this.energy, level, 5, dt);
    this.bite = damp(this.bite, 0, 3.2, dt);
    this.yawn = Math.max(0, this.yawn - dt / 2.4);
    const energy = calm ? this.energy * 0.35 : this.energy;

    for (const c of model.controls) {
      const goal = toUnit(c.id, patch.get(c.id));
      const at = damp(this.position.get(c.id)!, goal, this.drag?.control === c ? 40 : 13, dt);
      this.position.set(c.id, at);
      c.set(at);
    }

    for (const key of model.keys.values()) {
      const down = performer.isDown(key.midi);
      if (down && !key.pressed) {
        const force = performer.strength(key.midi);
        this.bite = Math.max(this.bite, 0.47 * force);
        // Cada nota lo aplasta un poco, todo a la vez, y ladea la tapa hacia el otro lado.
        this.beat = -this.beat;
        this.bob = 0.4 + 0.8 * force;
        if (!calm) this.springs.stretch.speed -= 0.1 + 0.32 * force;
      }
      key.pressed = down;
      key.object.rotation.x = damp(key.object.rotation.x, down ? 0.03 + 0.027 * performer.strength(key.midi) : 0, down ? 45 : 22, dt);
    }

    // Un solo cuerpo: la silueta se curva, la tapa se mueve como una cabeza y la boca se abre.
    const { warp } = model, { springs } = this;
    const yawn = Math.sin(this.yawn * Math.PI);
    this.bob = damp(this.bob, 0, 4, dt);
    // Mientras giras una perilla se queda quieto: no es momento de bailar.
    const loose = (this.drag ? 0.2 : 1) * body.wake;
    warp.uTime.value = calm ? 0 : time;
    warp.uWake.value = body.wake;
    warp.uBreath.value = calm ? 0 : Math.sin(this.breath) * body.breathDepth;
    warp.uPose.value = calm ? body.pose : springs.pose.step(body.pose, dt);
    warp.uStretch.value = clamp(springs.stretch.step(gesture.stretch * loose + yawn * 0.02, dt), -0.09, 0.11);
    warp.uShake.value = calm ? 0 : Math.max(this.bite * this.bite * 0.35, body.shake * (0.45 + 0.55 * energy));
    warp.uHead.value.set(
      springs.lean.step((gesture.lean + this.beat * this.bob * 0.028) * loose, dt),
      springs.twist.step(gesture.twist * loose, dt),
      springs.nod.step((gesture.nod - yawn * 0.05) * loose, dt),
      springs.sag.step(gesture.sag * loose, dt),
    );
    // Los labios ponen la vocal que suena: uh, ah, ih. Solo mientras suena algo.
    const talk = patch.get('talk');
    this.speech = damp(this.speech, talk * smoothstep(0.03, 0.3, this.energy) * body.wake, 9, dt);
    const lips = lipsAt(patch.get('mod') / 100), say = this.speech;
    // Comer: traga con la boca abierta y mastica a bocados.
    const swallowing = stomach.state === 'swallowing', chewing = stomach.state === 'chewing';
    const munch = chewing ? 0.5 + 0.5 * Math.sin((calm ? 0 : stomach.time) * 13) : 0;
    const idle = energy * 0.7 + this.bite * 0.3 + body.gape + gesture.gape + yawn * 0.9;
    warp.uMouth.value.set(
      springs.gape.step(clamp(lerp(idle, 0.1 + lips.gape * 0.95 + this.bite * 0.2, say) + (swallowing ? 0.75 : 0) + munch * 0.42), dt),
      springs.pucker.step(lips.pucker * say * 1.15, dt),
      springs.grin.step(lerp(mood.feeling.body.grin * body.wake, lips.grin * 1.25, say), dt),
    );
    const full = swallowing ? Math.min(1, 0.15 + stomach.time * 0.12 + energy * 0.3) : chewing ? 0.75 + 0.25 * Math.sin((calm ? 0 : stomach.time) * 6.5) : 0;
    warp.uBelly.value = clamp(springs.belly.step(full, dt), 0, 1.3);
    model.maw.open(clamp(springs.maw.step(swallowing ? 1 : munch * 0.45, dt), 0, 1.25));

    const out = patch.get('tongue') && body.wake > 0.6;
    this.reach = damp(this.reach, out ? 1 : 0, out ? 2.2 : 4.5, dt);
    model.tongue.update(calm ? 0 : time, smoothstep(0, 1, this.reach), clamp(energy + (calm ? 0 : body.lash) + yawn * 0.3), gesture.tap);

    for (const b of model.presets) {
      // El sonido cargado se queda hundido, como la tecla de una radio vieja.
      b.press = damp(b.press, instrument.preset === b.index ? 0.6 : 0, 9, dt);
      b.cap.position.z = -0.075 * b.press;
    }

    const light = model.flames.map((f) => (calm ? 1 : flicker(f, time)));
    this.candles.forEach((c, i) => { c.intensity = 26 * light[i * 2] + energy * 8; });
    this.moveEyes(time, dt, energy, yawn, gesture);
  }

  /** Cuándo parpadea: a veces dos veces seguidas, los ojos nunca a la vez del todo, y contento guiña. */
  private planBlink(dt: number) {
    this.nextBlink -= dt;
    this.winking = Math.max(0, this.winking - dt / 0.75);
    // Con sueño los parpadeos pesan: pasan a la mitad de velocidad.
    const pace = this.mood === 'sleepy' ? 0.5 : this.winking ? 0.62 : 1;
    this.blinks[0] += dt * (this.winking ? 1 : pace);
    this.blinks[1] += dt * pace;
    if (this.nextBlink > 0 || this.winking) return;
    const whim = this.rng();
    if (this.mood === 'happy' && whim < 0.35) this.wink();
    else this.blinks = [0, -0.025];
    // Dos parpadeos seguidos de vez en cuando.
    this.nextBlink = whim > 0.82 ? BLINK + 0.08 : 1.8 + this.rng() * 4.2;
  }

  private moveEyes(time: number, dt: number, energy: number, yawn: number, gesture: Gesture) {
    const { model, instrument, body } = this;
    const calm = this.calm.matches;
    this.awake = damp(this.awake, time > 1.2 ? 1 : 0, 6, dt);
    this.planBlink(dt);

    this.nextGlance -= dt;
    if (this.nextGlance < 0) {
      this.glance.set((this.rng() - 0.5) * 0.5, (this.rng() - 0.35) * 0.26);
      this.nextGlance = 0.8 + this.rng() * 2.6;
    }

    // ¿A qué mira? A la tecla que suena; si no, a tu cursor; si no, a donde le da la gana.
    const { performer } = instrument;
    let yaw = this.glance.x, pitch = this.glance.y;
    if (performer.busy && performer.lastMidi !== null) {
      yaw = ((performer.lastMidi - 62.5) / 21.5) * 0.62;
      pitch = -0.4;
    } else if (gesture.look) {
      [yaw, pitch] = gesture.look;
    } else if (this.pointerSeen) {
      yaw = this.pointer.x * 0.62 + this.glance.x * 0.12;
      pitch = this.pointer.y * 0.36 + this.glance.y * 0.12;
    }
    // La mirada salta de un sitio a otro; con sueño o aburrido, se arrastra.
    const dart = gesture.look ? 7 : 16;
    this.gaze.set(damp(this.gaze.x, yaw, dart, dt), damp(this.gaze.y, pitch, dart, dt));

    const want = instrument.mood.feeling.body;
    this.lids = damp(this.lids, want.lids * gesture.lids + energy * 0.3 + this.bite * 0.14, 14, dt);
    this.under = damp(this.under, want.under, 7, dt);
    this.slant = damp(this.slant, want.slant, 7, dt);
    model.eyes.forEach((e, i) => {
      // El ojo pequeño va un pelín por libre.
      const drift = i && !calm ? Math.sin(time * 0.9) * 0.05 : 0;
      const shut = Math.max(blinkAt(this.blinks[i]), yawn * 0.88);
      // El párpado de arriba sigue a la mirada: baja cuando mira abajo.
      const upper = this.awake * (this.lids + this.gaze.y * 0.28) * (1 - shut);
      const lower = this.awake * (this.under - Math.max(0, this.gaze.y) * 0.1) * (1 - shut * 0.9);
      e.aim(this.gaze.x + drift, this.gaze.y);
      e.lids(upper, lower, this.slant * (i ? 1 : -1) * (1 - shut));
      e.dilate(body.pupil + energy * 0.55 * (body.pupil > 0.05 ? 1 : 0.2) + this.bite * 0.2);
      e.emerge(awakeAt(body.wake, e.x));
      e.tint(this.iris);
      const squeeze = shut * (this.winking && i ? 1.5 : 0.8) + Math.abs(this.slant) * 0.35;
      model.warp.uEyes.value[i].w = damp(model.warp.uEyes.value[i].w, squeeze * body.wake, 30, dt);
    });
  }

  private moveDie(dt: number) {
    const glow = this.model.halo.material as THREE.MeshBasicMaterial;
    if (this.model.halo.visible) glow.opacity = damp(glow.opacity, 1, 7, dt);
    const roll = this.throwing;
    if (!roll) return;
    roll.t = Math.min(1, roll.t + dt / (this.calm.matches ? 0.2 : 1.15));
    const { object, rest } = this.model.d20;
    const t = roll.t;
    // Un salto alto y dos rebotes que se apagan.
    const hop = t < 0.5 ? Math.sin((t / 0.5) * Math.PI) * 1.9
      : t < 0.78 ? Math.sin(((t - 0.5) / 0.28) * Math.PI) * 0.45
      : Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.09;
    object.position.set(roll.home.x + Math.sin(t * Math.PI) * 0.35, rest + hop, roll.home.z - Math.sin(t * Math.PI) * 0.5);
    const turn = new THREE.Quaternion().setFromAxisAngle(roll.spin, smoothstep(0, 0.86, t) * Math.PI * 6);
    object.quaternion.slerpQuaternions(roll.from, roll.to, smoothstep(0.1, 0.8, t)).premultiply(turn);
    if (t < 1) return;
    object.position.copy(roll.home);
    this.throwing = null;
    this.model.halo.rotation.y = roll.yaw;
    this.model.halo.visible = true;
    (this.model.halo.material as THREE.MeshBasicMaterial).opacity = 0;
  }
}
