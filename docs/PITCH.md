# Where Synthmic could go

**The pitch in one line:** a synthesizer you'd keep open in a tab because it's alive, and that teaches you sound while it tries to eat your hands.

There are hundreds of browser synths, and most of them sound better than this one. None of them is a creature. So the test for every feature below is the same: *does it make the monster more alive, or the player more likely to share it?* If it only adds a knob, it can wait.

Effort is relative: **S** is a small change on top of what exists, **M** needs a new module, **L** needs a new subsystem.

## Do these first

### 1. Share a sound with a link · S
Pack the current sound into the URL. Someone opens it and hears exactly your monster. Every sound already lives in one flat table (`src/synth/params.ts`), so this is encoding 23 numbers, plus a "Copy link" button. It's the cheapest way for the project to travel.

### 2. Plug in a real keyboard · S
Web MIDI: connect any USB keyboard and the bone keys go down as you play, with velocity making it bite harder. `Performer` already speaks MIDI note numbers. Not every browser supports it (Safari is the usual holdout), so it has to stay optional.

### 3. It has moods · M
Feed it and it changes. Play softly for a while and it gets sleepy: half-closed eyes, darker filter. Hammer it and it gets angry: detune, distortion, faster breathing. Ignore it and it starts humming on its own to get your attention. This is the feature nobody else can copy, because it needs the creature.

## Make it a better instrument

### 4. A looper that chews · M
Record a phrase; the mimic swallows it and loops it with its jaw moving in time. Layer three or four. It turns "I pressed some keys" into "I made something".

### 5. Voices with more meat · M
Two oscillators per voice with detune, a sub, noise for breath, and a filter envelope. White noise was already on your list in the classic version. Biggest improvement in raw sound quality.

### 6. A growl made of vowels · M
A formant filter, so the monster says *aah*, *ooh*, *eeh* as you move the mod wheel, with its mouth shaped to match. It fits the character better than any other effect.

### 7. Arpeggiator and scale lock · S
Hold a chord and it runs by itself; lock to a scale so nobody plays a wrong note. This is what makes it fun for people who don't play.

## Make it a product

### 8. Teach me, monster · M
Your original goal was learning how audio works. Turn that into short lessons where the creature explains by doing: "hold a key and drag Attack: hear how slowly I open my mouth?" Show the live waveform as you go. Teachers share things like this.

### 9. A bestiary · L
More creatures on the same engine: a gelatinous cube that is all reverb, a beholder with one oscillator per eye, a skeleton drum machine. The engine, the parameters and the mouse handling don't change; only the body does.

### 10. For the game table · M
Dungeon masters need atmosphere. A "table mode": big buttons for tavern, crypt, boss fight, and a d20 that changes the mood when it lands. It's a clear audience that already pays for tools and already loves mimics.

### 11. Print it · S
The 3D model already exports as `.glb`. A cleaned-up, watertight STL would let people print a mimic for their desk.

## Before any of that

- **Automatic checks on every push.** The tests passed while the build was broken, and nothing said so.
- **Put it online.** GitHub Pages or similar. A link beats a repository.
- **A license file.** The README says open source, but without a license nobody can legally reuse it.
- **Shrink `public/`.** Two reference images weigh 14 MB and get copied into every build.

## If I had to pick three

Share links, MIDI, then moods. The first makes it spread, the second makes musicians take it seriously, and the third makes it the only one of its kind.
