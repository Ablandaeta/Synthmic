# What to do with the sound

**In one line:** the first version of this list had twelve ideas. Nine are built, three are left.

Effort is relative: **S** is a small change on top of what exists, **M** needs a new module.

## How a note travels

```
key ─► voice ─► equalizer ─► mood ─► vowels ─► stomach ─► chorus, echo, cave ─► limiter ─► Volume
```

A voice is two oscillators, a sub and some breath, through its own filter with its own envelope. Everything after it is shared by all the notes.

## Built

### 1. Volume and chords
The limiter used to do the volume knob's job. Volume now sits after it, and each voice is quieter, so there is room for a chord. Measured at the output, with echo, cave and mood off:

| | Before | Now |
| --- | --- | --- |
| Volume from 25% to 100%, one note | 3.4 dB louder | 12.6 dB louder |
| Volume from 25% to 100%, six notes | 1.7 dB louder | 12.2 dB louder |
| Six notes against one | 1.3 dB louder at most | 5.5 dB louder |

Four times the volume should be 12 dB.

### 2. A cave with a size
The Cave wheel travels through four rooms: cupboard, cellar, crypt, cavern. Each one is generated in code the first time it's needed.

### 3. A filter that moves with every note
Four faders under *Throat*. **Open** is where the filter rests, **Bite** is its edge, **Gulp** is how far it jumps on each note and **Snap** is how fast it falls back. They took the place of the EQ on the panel; the EQ is in the Controls drawer.

### 4. Two oscillators, a sub and some breath
Three knobs under *Voice*: **Fat**, **Sub** and **Breath**.

### 5. It feels how hard you press
Closer to the front edge of a key is louder and brighter. `Shift` does the same from a computer keyboard, and a MIDI keyboard sends the real thing. From the softest touch to the hardest there are 6.6 dB.

### 6. It says vowels
Turn up **Talk** and the Mod wheel goes *ooh*, *aah*, *eeh*. The lips make the same shape.

### 8. It answers you
Play a phrase and stop. After about a second it works out your key and plays something back: brighter when happy, slow and low when sleepy, wrong on purpose when angry. The **Answer** switch turns it off.

### 9. It eats what you play
Press **EAT** (or `Space`), play, press again. It chews your phrase in a loop: reversed, chopped, an octave down. Press once more and it burps it out. It holds up to 12 seconds.

### 11. Width
A chorus with its own knob, and an echo that bounces from side to side.

## Still on the list

### 7. It makes its own noises · S
It sleeps without snoring. Add a snore, a gulp when you pull its tongue, teeth clicking, dice on wood. All generated in code, no audio files, and all quiet when Temper is at zero.

### 10. Arpeggiator and scale lock · S
Hold a chord and it runs by itself. Lock a scale and there are no wrong notes. Best gift for people who don't play. The part that guesses your key for the answers already exists, so the lock is half done.

### 12. Take it with you · S
A record button that saves a WAV, and a link that carries your sound.

## What nobody has checked yet

The numbers above come from rendering the engine offline. They say nothing about taste, so the presets need a pair of ears. A real MIDI keyboard, Safari and Firefox haven't been tried either.
