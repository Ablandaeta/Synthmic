# Where Synthmic could go

**The pitch in one line:** a synthesizer you'd keep open in a tab because it's alive, and that teaches you sound while it tries to eat your hands.

There are hundreds of browser synths, and most of them sound better than this one. None of them is a creature. So the test for every feature below is the same: *does it make the monster more alive, or the player more likely to share it?* If it only adds a knob, it can wait.

Effort is relative: **S** is a small change on top of what exists, **M** needs a new module, **L** needs a new subsystem.

## Do these first

### 1. Share a sound with a link · S
Pack the current sound into the URL. Someone opens it and hears exactly your monster. Every sound already lives in one flat table (`src/synth/params.ts`), so this is encoding a few dozen numbers, plus a "Copy link" button. It's the cheapest way for the project to travel.

### 2. Plug in a real keyboard · done, untested on hardware
Open Controls and press the MIDI button: the bone keys go down as you play, and a harder touch sounds louder. The browser asks for permission first. Not every browser supports it (Safari is the usual holdout), so it stays optional. It still needs someone with a real keyboard to try it.

### 3. It has moods · done
Play slowly and it gets sleepy: it nods off, jolts awake and nods off again, and the sound goes dark. Keep a steady rhythm and it's happy. Hammer it, or pull its tongue twice, and it gets angry: red eyes, a rasp over your sound, faster breathing. Ignore it and it slumps to one side, rolls its eyes, taps its tongue and hums to get your attention. Leave, and it turns back into furniture. The Temper knob decides how much of that reaches the sound.

## Make it a better instrument

### 4. A looper that chews · done, one layer
Press EAT, play, press again: it swallows the phrase and chews it in a loop, jaw moving. The next step is layering three or four. That turns "I pressed some keys" into "I made something".

### 5 and 6. Better sound · mostly done
Volume that works, a filter per note, vowels, a mimic that answers you. Three ideas are left. The whole list, with measurements: [SOUND.md](./SOUND.md).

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

- **Automatic checks on every push.** Done: lint, tests and build run on GitHub.
- **Put it online.** Done: whatever reaches `main` is published to GitHub Pages.
- **A license file.** The README says open source, but without a license nobody can legally reuse it.
- **Shrink `public/`.** Two reference images weigh 14 MB and get copied into every build.

## If I had to pick three

Share links, the arpeggiator with scale lock, then a license. The first lets it spread, the second means anyone who opens the link sounds good in ten seconds, and the third lets people build on it.
