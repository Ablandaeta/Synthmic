import * as THREE from 'three';
import type { Instrument } from '@/synth/Instrument';
import { FEELINGS, type MoodName } from '@/synth/Mood';
import { PARAMS, fromUnit, toUnit, type ParamId } from '@/synth/params';
import { PRESETS } from '@/synth/presets';
import { noteName } from '@/data/note';
import { createEnvironment, createLights } from './lighting';
import { buildMimic, type MimicModel } from './buildMimic';
import { clamp, lerp, makeRng, smoothstep } from './noise';
import type { Control, PresetButton } from './parts/controls';
import type { KeyRig } from './parts/keyboard';
import { flicker } from './parts/clutter';
import { faceUp } from './parts/props';
import { plainMeshes } from './plainMeshes';
import { VIEWS, type View, type ViewName } from './views';
import { awakeAt } from './warp';

/** Lo que la interfaz muestra junto al cursor. */
export interface Hint { title: string; value: string; note: string; x: number; y: number }

export interface SceneEvents {
  onHint: (hint: Hint | null) => void;
  onPreset: (index: number) => void;
  onRoll: () => number;
}

type Hit =
  | { kind: 'key'; key: KeyRig }
  | { kind: 'control'; control: Control }
  | { kind: 'preset'; preset: PresetButton }
  | { kind: 'die' }
  | { kind: 'tongue' };

/** Aproxima `from` a `to` sin depender de los FPS. */
const damp = (from: number, to: number, speed: number, dt: number) => lerp(from, to, 1 - Math.exp(-speed * dt));

const RATIO_MAX = 2;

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
  private held = new Map<number, number>(); // puntero → nota
  private drag: { id: number; control: Control; x: number; y: number; from: number } | null = null;
  private turning: { id: number; x: number; y: number } | null = null;

  // Criatura
  private position = new Map<ParamId, number>();
  private body = { ...FEELINGS.calm.body, wake: 0 };
  private breath = 0;
  private yawn = 0;
  private lastMood: MoodName = 'calm';
  private iris = new THREE.Color('#ffffff');
  private irisGoal = new THREE.Color();
  private energy = 0;
  private bite = 0;
  private lids = 0;
  private awake = 0;
  private nextBlink = 2.4;
  private blink = 0;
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
    this.targets = [
      ...model.controls.map((c) => c.object), model.keyboard, model.tongue.object,
      ...model.presets.map((p) => p.object), model.d20.object,
    ];
    model.eyes.forEach((e) => e.open(0));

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

  /** El modelo sin piezas invisibles ni estado, listo para exportar. */
  snapshot() {
    // Aunque esté dormido, se exporta despierto. El siguiente fotograma lo devuelve a su sitio.
    this.model.eyes.forEach((e) => { e.emerge(1); e.open(0.94); });
    this.model.tongue.update(0, 1, 0);
    this.model.synth.updateMatrixWorld(true);
    const root = new THREE.Group();
    root.name = 'Synthmic';
    this.model.synth.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const material = o.material as THREE.Material;
      if (!material.colorWrite) return;
      for (const piece of plainMeshes(o.geometry, material)) {
        piece.name = o.name || o.parent?.name || 'part';
        piece.applyMatrix4(o.matrixWorld);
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
    this.raycaster.setFromCamera(ndc, this.camera);
    for (const { object } of this.raycaster.intersectObjects(this.targets, true)) {
      const d = object.userData;
      if (d.key) return { kind: 'key', key: d.key as KeyRig };
      if (d.control) return { kind: 'control', control: d.control as Control };
      if (d.preset) return { kind: 'preset', preset: d.preset as PresetButton };
      if (d.die) return { kind: 'die' };
      if (d.tongue && object.visible) return { kind: 'tongue' };
    }
    return null;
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
        this.instrument.performer.noteOn(next);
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
        performer.noteOn(hit.key.midi);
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
        this.events.onPreset(hit.preset.index);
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
    // Se despierta de un salto y se duerme poco a poco.
    const wake = time > 0.9 ? body.wake : 0;
    now.wake = this.calm.matches ? body.wake : damp(now.wake, wake, wake > now.wake ? 2.6 : 0.9, dt);
    for (const key of ['lids', 'pupil', 'breathRate', 'breathDepth', 'muscle', 'shake', 'gape', 'lash'] as const) {
      now[key] = damp(now[key], body[key], 3, dt);
    }
    this.iris.lerp(this.irisGoal.set(body.iris), 1 - Math.exp(-3 * dt));
    this.breath += dt * now.breathRate;
    return now;
  }

  /** Solo cuando cambia de humor: un sobresalto, un bostezo o un tarareo. */
  private react(name: MoodName) {
    if (name === this.lastMood) return;
    if (this.lastMood === 'asleep' || name === 'angry') {
      this.bite = 1;
      for (const x of [-4, 0, 4]) this.model.warp.ripple(x, name === 'angry' ? 1.6 : 1.2);
    }
    if (name === 'sleepy' || name === 'bored') this.yawn = 1;
    if (name === 'bored' && this.playing) this.instrument.hum();
    this.lastMood = name;
  }

  private moveCreature(time: number, dt: number) {
    const { model, instrument } = this;
    const { patch, performer, mood } = instrument;
    const calm = this.calm.matches;
    instrument.tick(dt);
    this.react(mood.name);
    const body = this.feel(time, dt);

    // El sonido manda: `energy` sube de golpe y baja despacio.
    const level = clamp(instrument.engine.level * 4.2);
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
        this.bite = Math.max(this.bite, 0.35);
        // Cada nota nace en su tecla y recorre el cuerpo como una ola.
        if (!calm) model.warp.ripple(key.object.position.x, 1);
      }
      key.pressed = down;
      key.object.rotation.x = damp(key.object.rotation.x, down ? 0.05 : 0, down ? 45 : 22, dt);
    }

    // Un solo cuerpo: respira, abre los labios y mueve los músculos bajo la madera.
    const u = model.warp.uniforms;
    const yawn = Math.sin(this.yawn * Math.PI);
    model.warp.advance(dt);
    u.uTime.value = calm ? 0 : time;
    u.uWake.value = body.wake;
    u.uBreath.value = calm ? 0 : Math.sin(this.breath) * body.breathDepth;
    u.uGape.value = damp(u.uGape.value, clamp(energy * 0.7 + this.bite * 0.3 + body.gape + yawn * 0.9), 12, dt);
    u.uMuscle.value = calm ? 0 : body.muscle + energy * 0.5;
    u.uShake.value = calm ? 0 : Math.max(this.bite * this.bite * 0.35, body.shake * (0.45 + 0.55 * energy));

    const out = patch.get('tongue') && body.wake > 0.6;
    this.reach = damp(this.reach, out ? 1 : 0, out ? 2.2 : 4.5, dt);
    model.tongue.update(calm ? 0 : time, smoothstep(0, 1, this.reach), clamp(energy + (calm ? 0 : body.lash) + yawn * 0.3));

    for (const b of model.presets) {
      // El sonido cargado se queda hundido, como la tecla de una radio vieja.
      b.press = damp(b.press, instrument.preset === b.index ? 0.6 : 0, 9, dt);
      b.cap.position.z = -0.075 * b.press;
    }

    this.moveClaws(time, energy, mood.name, calm);
    const light = model.flames.map((f) => (calm ? 1 : flicker(f, time)));
    this.candles.forEach((c, i) => { c.intensity = 26 * light[i * 2] + energy * 8; });
    this.moveEyes(time, dt, energy, yawn, calm);
  }

  private moveClaws(time: number, energy: number, mood: MoodName, calm: boolean) {
    this.model.toes.forEach(({ object, index }, i) => {
      let lift = 0;
      if (!calm && mood === 'bored') {
        // Tamborilea con una sola mano, dedo a dedo, y descansa.
        const beat = (time * 1.15) % 2.6 - (index % 3) * 0.13;
        if (index < 3 && beat < 1.5) lift = Math.max(0, Math.sin((beat % 0.5) * Math.PI * 4)) * 0.42;
      } else if (!calm && mood === 'happy') lift = Math.max(0, Math.sin(time * 5 + i * 0.9)) * 0.1 + energy * 0.12;
      else if (mood === 'angry') lift = 0.14 + (calm ? 0 : Math.sin(time * 9 + i) * 0.05);
      else lift = energy * 0.16;
      object.rotation.x = damp(object.rotation.x, -lift, 22, 1 / 60);
    });
  }

  private moveEyes(time: number, dt: number, energy: number, yawn: number, calm: boolean) {
    const { model, instrument, body } = this;
    this.awake = damp(this.awake, time > 1.5 ? 1 : 0, 3.2, dt);

    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blink = 1; this.nextBlink = 2.2 + this.rng() * 4.5; }
    // Con sueño los parpadeos pesan.
    this.blink = Math.max(0, this.blink - dt * (instrument.mood.name === 'sleepy' ? 1.6 : 5.5));
    const shut = Math.max(Math.sin(this.blink * Math.PI), yawn * 0.85);

    const bored = instrument.mood.name === 'bored';
    this.nextGlance -= dt;
    if (this.nextGlance < 0) {
      const far = bored ? 2.3 : 1;
      this.glance.set((this.rng() - 0.5) * 0.5 * far, (this.rng() - 0.35) * 0.26 * far);
      this.nextGlance = 0.8 + this.rng() * 2.6;
    }

    // ¿A qué mira? A la tecla que suena; si no, a tu cursor; si no, a donde le da la gana.
    const { performer } = instrument;
    let yaw = this.glance.x, pitch = this.glance.y;
    if (performer.busy && performer.lastMidi !== null) {
      yaw = ((performer.lastMidi - 62.5) / 21.5) * 0.62;
      pitch = -0.4;
    } else if (this.pointerSeen && !bored) {
      yaw = this.pointer.x * 0.62 + this.glance.x * 0.12;
      pitch = this.pointer.y * 0.36 + this.glance.y * 0.12;
    }
    this.gaze.set(damp(this.gaze.x, yaw, 11, dt), damp(this.gaze.y, pitch, 11, dt));

    this.lids = damp(this.lids, body.lids + energy * 0.35 + this.bite * 0.12, 9, dt);
    model.eyes.forEach((e, i) => {
      // El ojo pequeño va un pelín por libre.
      const drift = i && !calm ? Math.sin(time * 0.9) * 0.07 : 0;
      e.ball.rotation.set(-this.gaze.y, this.gaze.x + drift, 0, 'YXZ');
      e.open(this.awake * this.lids * (1 - shut));
      e.dilate(body.pupil + energy * 0.55 * (body.pupil > 0.05 ? 1 : 0.2) + this.bite * 0.2);
      e.emerge(awakeAt(body.wake, e.x));
      e.tint(this.iris);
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
