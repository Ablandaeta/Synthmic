# Synthmic - A D&D Mimic Synthesizer

![Synthmic en 3D](./public/og.jpg)

Un sintetizador web que además es un **Mimic** (imitador) de Dungeons & Dragons, creado para aprender cómo funciona el audio en navegadores. Construido con **React 19**, **three.js**, **Vite 7**, **TypeScript** y **pnpm**.

| Ruta | Qué hay |
| --- | --- |
| `#` | Portada: el mimic en 3D detrás del texto, ya tocable |
| `#play` | El instrumento a pantalla completa |
| `#flat` | El mismo panel en plano, en SVG: para tocar sin WebGL y para probar dónde va cada control |
| `#classic` | El sintetizador 2D original |

## 🎹 Características

- **Modelo 3D tocable**: 44 teclas, 8 faders, 9 perillas, 4 ruedas, palanca de octava, interruptores y botones de hueso, todos conectados al motor
- **Una criatura, no un decorado**: los ojos siguen el cursor y las notas, la mandíbula se abre con el volumen y la lengua se esconde si la tocas
- **Humores**: tocar con calma lo pone contento, aporrearlo lo enfada y dejarlo solo lo aburre hasta que se duerme y parece un mueble. Cada humor cambia el cuerpo y el sonido; la perilla Temper decide cuánto
- **Un solo cuerpo**: madera, cuero, hierro y carne se deforman juntos, como una escultura de cera que respira
- **Osciladores**: sawtooth, sine, square y triangle, hasta 16 voces
- **Control ADSR**, **glissando** monofónico, pitch bend y vibrato
- **Filtros y ecualizador**: 6 bandas con resonancia
- **Eco y cueva**: delay y reverb generada, sin archivos de audio
- **3 presets** y un **d20** que inventa un sonido nuevo en cada tirada
- **Exportar el modelo** como `.glb` desde la portada
- **Controles accesibles**: un cajón con los mismos parámetros como deslizadores nativos

## 🛠 Stack Tecnológico

- **Frontend**: React 19 + TypeScript
- **Build Tool**: Vite 7
- **Package Manager**: pnpm
- **Testing**: Vitest + React Testing Library + jsdom
- **3D**: three.js, con geometría y texturas generadas por código
- **Audio**: Web Audio API
- **Linting**: ESLint + TypeScript ESLint

## 📦 Instalación

```bash
# Clonar o descargar el proyecto
cd Synthmic

# Instalar dependencias con pnpm
pnpm install
```

## 🚀 Scripts Disponibles

```bash
# Desarrollo local con HMR
pnpm dev

# Compilar para producción
pnpm build

# Vista previa de la build
pnpm preview

# Ejecutar tests
pnpm test

# Linting de código
pnpm lint
```

## 📁 Estructura del Proyecto

```
src/
├── components/
│   ├── atoms/          # Componentes reutilizables (Key, Knob, Display)
|   |   └──component/       # Componente genérico para atoms
|   |       ├── index.tsx          # exportar el componente
|   |       ├── style.css          # estilos del componente
|   |       ├── component.tsx      # componente en si
|   |       └── component.test.tsx # test del componente
|   |
│   ├── modules/        # Módulos funcionales (Keyboard, EnvelopeControl, MimicStage, ControlsDrawer...)
│   └── layout/         # Layout principal (SynthChassis, Rack, ModulePanel)
├── audio/
│   ├── AudioEngine.ts  # Motor de síntesis de audio
│   ├── Oscillator.ts   # Generadores de ondas con envolvente ADSR
│   ├── LFO.ts          # Oscilador de baja frecuencia
│   ├── EQ.ts           # Ecualizador de 6 bandas
│   ├── Temperament.ts  # Cómo tiñe el humor al sonido
│   ├── Effects.ts      # Eco y reverb de cueva
│   └── *.test.ts       # Tests unitarios
├── synth/              # El instrumento, sin React ni 3D
│   ├── params.ts       # Tabla única de parámetros (rango, curva, texto, efecto)
│   ├── PatchStore.ts   # Fuente única de verdad del sonido actual
│   ├── Performer.ts    # De teclas a notas: hold y octavas
│   ├── Mood.ts         # El carácter: de cómo tocas a cómo se siente
│   ├── panelLayout.ts  # Dónde va cada control, en 2D y en 3D
│   ├── presets.ts      # Presets y tirada del d20
│   └── song.ts         # La canción de demostración
├── three/              # El mimic en 3D
│   ├── parts/          # Cada pieza del modelo (dientes, ojos, lengua, panel...)
│   ├── warp.ts         # La deformación que mueve todo el cuerpo como una sola masa
│   ├── sdf.ts          # Carne esculpida con campos de distancia
│   ├── textures.ts     # Madera, cuero, hueso y encía pintados en canvas
│   ├── views.ts        # Encuadres de cámara
│   └── MimicScene.ts   # Escena, puntero y animación
├── pages/
│   ├── Home/           # Portada y modo tocar
│   ├── Flat/           # El panel en plano (SVG)
│   └── Classic/        # El sintetizador 2D original
├── context/
│   ├── SynthContext.tsx # Contexto React para el motor de audio
│   └── SynthProvider.tsx# Proveedor del contexto
├── data/
│   └── note.ts         # Frecuencias de notas musicales
├── hooks/
│   ├── useSynth.ts     # Hook para acceder al contexto de audio
│   ├── useKeyboard.ts  # Hook para inputs de teclado
│   ├── useDragControl.ts # Hook para interacciones de arrastre
│   └── useHover.ts     # Hook para detección de hover
├── types/              # Tipos TypeScript compartidos
└── main.tsx            # Punto de entrada
```

## 🎮 Cómo Usar

1. Inicia el servidor de desarrollo: `pnpm dev`
2. Abre http://localhost:5173
3. Toca con el ratón, con el dedo o con el teclado de la computadora:
   - `A` a `;` son las teclas blancas; `W E T Y U O P`, las negras
   - `Z` y `X` bajan y suben una octava; `Esc` sale del modo tocar
4. Arrastra cualquier perilla, fader o rueda arriba y abajo (`Shift` para ajustar fino, o la rueda del ratón)
5. Arrastra la mesa para girar la cámara, y haz clic en el d20 para un sonido nuevo

Para añadir un control hacen falta dos entradas: qué hace, en `src/synth/params.ts`, y dónde va, en `src/synth/panelLayout.ts`. Las vistas 2D y 3D leen las dos tablas, así que mover un control se hace en un solo sitio.

Ideas para seguir: [docs/PITCH.md](./docs/PITCH.md) y, sobre el sonido, [docs/SOUND.md](./docs/SOUND.md).

## 🎵 Características de Audio

### Osciladores Soportados
- Sawtooth (diente de sierra)
- Sine (sinusoide)
- Square (onda cuadrada)
- Triangle (triangular)

### Envolvente ADSR
- **Attack**: Tiempo para alcanzar volumen máximo
- **Decay**: Tiempo para caer al nivel de sustain
- **Sustain**: Nivel de volumen sostenido
- **Release**: Tiempo para silenciar después de soltar la tecla

### Glissando
- Control de velocidad de deslizamiento entre notas
- Gateo monofónico (legato)
- Desactivación por nota (retrigger)

### Ecualizador
- 6 bandas de frecuencia ajustables
- Filtros en cascada para modelado espectral

## 📚 Propósito Educativo

Este proyecto es ideal para aprender:
- ✅ Web Audio API fundamentals
- ✅ Síntesis de audio básica
- ✅ Osciladores y envolventes
- ✅ React hooks y Custom Hooks
- ✅ TypeScript avanzado
- ✅ Gestión de estado en aplicaciones de audio
- ✅ Patrones de composición en React
- ✅ Testing con Vitest y Testing Library

## 🏗️ Principios de Desarrollo

El código sigue principios **SOLID** y buenas prácticas de desarrollo:

- **S**ingle Responsibility: Cada componente tiene una única responsabilidad
- **O**pen/Closed: Abierto a extensión, cerrado a modificación
- **L**iskov Substitution: Componentes intercambiables
- **I**nterface Segregation: Interfaces específicas, no genéricas
- **D**ependency Inversion: Inversión de dependencias con hooks y contexto

Además:
- Estructura de carpetas por feature/tipo
- Separación de lógica (audio, hooks, componentes)
- Tipado fuerte con TypeScript
- Alias de importación para código más limpio
- Nomenclatura consistente
- Tests unitarios para componentes y lógica de audio

## ⚙️ Configuración de Alias

El proyecto usa alias de importación para código más limpio:

```typescript
import { Note } from '@/data/note';
import { Key } from '@/components/atoms/Key';
import { synth } from '@/audio/AudioEngine';
```

Configurado en `tsconfig.app.json` y `vite.config.ts`

## 🐛 Desarrollo

Para añadir nuevas características:

1. Crea componentes en `src/components/`
2. Lógica de audio en `src/audio/`
3. Parámetros del instrumento en `src/synth/params.ts`
4. Añade tests en `*.test.ts` junto al archivo
5. Ejecuta `pnpm lint` y `pnpm test` antes de commitear

## 🔄 Migración

Este proyecto migró de **Bun** a **pnpm** como package manager para mejorar la gestión de dependencias y el rendimiento en CI/CD.

```bash
# Si venías usando Bun, cambia a pnpm:
pnpm install    # Reemplaza bun install
pnpm dev        # Reemplaza bun run dev
```

## 📝 Licencia

Este proyecto es de código abierto para propósitos educativos.

---

**Hecho con 🎵 y 🦁 (Mimic power!)**
