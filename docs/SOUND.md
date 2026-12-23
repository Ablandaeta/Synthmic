# What to do with the sound

**In one line:** fix two things that hold back everything else, give each note its own throat, then spend the rest on sounds only a mimic could make.

Effort is relative: **S** is a small change on top of what exists, **M** needs a new module.

## How it sounds today

Each note is one oscillator with one of four waves and an envelope. All the notes then share one equalizer, the mood stage, an echo, a reverb and a limiter. That's enough for organs, bells and simple leads. It can't do a pluck, a brass stab, a breath or a talking growl, because nothing in a note changes except how loud it is.

## Fix first

### 1. Volume and chords · S
The limiter is doing the volume knob's job. Measured at the output, with echo, cave and mood off:

| Volume | One note | Six notes |
| --- | --- | --- |
| 25% | −11.3 dB | −10.0 dB |
| 50% | −8.6 dB | −9.3 dB |
| 100% | −7.9 dB | −8.3 dB |

Going from 25% to 100% should add 12 dB and adds about 3. Six notes should be clearly louder than one and aren't. Every note is squashed from the start, so playing big sounds the same as playing small. The fix is to give each voice less level and move Volume after the limiter. Everything below gets better once this is done.

### 2. A cave with a size · S
The Cave wheel says "size of the dungeon around you", but it only turns up one fixed 3.2-second room. Make it travel: cupboard, cellar, crypt, cavern.

## Give each note a throat

### 3. A filter that moves with every note · M
The biggest jump in quality on this list. Today High cut and Bite act on the whole mix. Give each note its own filter and envelope and you get plucks, wahs, brass and basses that open and close like a jaw. It also fits: the mouth already opens with the sound.

### 4. Two oscillators, a sub and some breath · M
A second oscillator slightly out of tune for width, one an octave down for weight, and noise for air. Presets go from "test tone" to "instrument".

### 5. It feels how hard you press · S
Every note has the same strength today. Clicking near the front edge of a key could play it louder, and a MIDI keyboard would send the real thing. The mimic would bite harder to match, and gentle playing would finally mean something to its mood.

## What only a mimic can do

### 6. It says vowels · M
A throat filter that moves between *ooh*, *aah* and *eeh* with the Mod wheel, while its lips make the same shape. A choir on the crypt organ, a talking growl on the bass. If only one of these ends up in a demo video, it should be this one.

### 7. It makes its own noises · S
It drums its claws in silence and sleeps without snoring. Add claw ticks, a snore, a gulp when you pull its tongue, dice on wood. All generated in code, no audio files, and all quiet when Temper is at zero.

### 8. It answers you · M
Play a phrase and stop. It plays one back in your key, changed by its mood: brighter when happy, slow and low when sleepy, wrong on purpose when angry. This is the natural next step for moods.

### 9. It eats what you play · M
A looper with a stomach. Hold a button and it swallows your phrase, then chews it in a loop: reversed, chopped, an octave down. Click again and it burps it out.

## Make it more fun to play

### 10. Arpeggiator and scale lock · S
Hold a chord and it runs by itself. Lock a scale and there are no wrong notes. Best gift for people who don't play.

### 11. Width · S
Notes and echo sit dead center; only the cave is stereo. A chorus and an echo that bounces from side to side would open it up, especially on headphones.

### 12. Take it with you · S
A record button that saves a WAV, and a link that carries your sound.

## The panel is full

There are 22 controls on it already, and the new layout works because it's readable. New features should replace something, not squeeze in. The obvious trade is the four EQ faders: they're the least musical controls there, and the exact space a per-note filter needs (cutoff, bite, amount, speed). The EQ would still live in the Controls drawer.

## My order

1. **Volume and chords**, because it makes everything else audible.
2. **The filter per note**, because it changes what kind of instrument this is.
3. **Its own noises**, because it's cheap and finishes the moods.
4. **Vowels**, because nobody else has a synth that does it with its actual mouth.
