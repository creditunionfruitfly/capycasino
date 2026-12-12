"""Build the casino table and cabinet contact library from original acoustic models."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import json
import random
import sys
import wave

RATE = 24000
ROOT = Path(__file__).resolve().parents[2]
pcm = array("h")
clips = {}
parts = []


def impact(at, gain, frequencies, damping):
    """A hard transient excites a small set of inharmonic material modes."""
    for i, hz in enumerate(frequencies):
        parts.append((at, gain / (1 + i * .8), hz, damping * (1 + i * .24), 0))


def rub(at, gain, hz, damping, vibrato=0):
    """A filtered noise stroke with an optional flutter from intermittent friction."""
    parts.append((at, gain, -hz, damping, vibrato))


def motor(at, gain, hz, damping, teeth):
    parts.append((at, gain, hz, damping, teeth))


def record(name, caption, duration):
    rng = random.Random(name)
    start = len(pcm)
    frames = round(RATE * duration)
    samples = [0.] * frames
    for at, gain, hz, damping, pulse in parts:
        origin = round(RATE * at)
        noise = 0.
        phase = 0.
        for i in range(origin, frames):
            t = (i - origin) / RATE
            amp = gain * (1 - exp(-t * (1700 if hz > 0 else 180))) * exp(-t * damping)
            if hz < 0:
                noise += (rng.uniform(-1, 1) - noise) * (1 - exp(2 * pi * hz / RATE))
                value = noise * (1 + .63 * sin(2 * pi * pulse * t))
            else:
                # Motors wind up before reaching their rated frequency.
                phase += (2 * pi * hz / RATE) * (1 - .36 * exp(-t * 16) if pulse else 1)
                value = sin(phase + (.6 * sin(2 * pi * pulse * t) if pulse else 0))
            samples[i] += amp * value
    for i, value in enumerate(samples):
        fade = min(1, (frames - 1 - i) / (RATE * .012))
        if abs(value) >= .98:
            raise ValueError(f"{name} clips")
        pcm.append(round(32767 * value * fade))
    clips[name] = {"startFrame": start, "frames": frames, "caption": "[" + caption + "]"}
    parts.clear()


chip = [720, 1710, 3350, 4970]
for name, caption, delays in [
    ("chip-stack", "chips stack", [0, .046, .083]),
    ("chip-cut", "chips click apart", [0, .013, .14]),
    ("chip-riffle", "chips riffle", [0, .056, .1, .14, .175, .205, .23]),
]:
    for n, at in enumerate(delays):
        impact(at, .23 / (1 + .12 * n), [f * (1 + n * .014) for f in chip], 100)
    record(name, caption, delays[-1] + .09)

rub(0, .35, 3400, 21)
rub(.06, .24, 1600, 32)
impact(.13, .10, [330, 940], 130)
record("card-slide", "card slides from the shoe", .20)
rub(0, .40, 2500, 23)
rub(.10, .25, 2100, 31)
impact(.14, .14, [280, 615], 112)
record("card-pitch", "card skims the felt", .23)
impact(0, .14, [420, 1160], 85)
rub(.04, .28, 4700, 50)
impact(.077, .13, [370, 920], 110)
record("card-flip", "card flips", .15)
rub(0, .27, 2300, 10, 35)
rub(.145, .20, 3500, 24, 28)
record("card-squeeze", "card corners brush", .32)

for at, gain in [(0, .24), (.064, .19), (.114, .16), (.153, .10), (.182, .06)]:
    impact(at, gain, [990, 2520, 3910], 92)
record("dice-wall", "dice knock against the rail", .27)
rub(0, .25, 1100, 9)
impact(.15, .17, [370, 1280], 76)
record("dice-stick", "dice stick taps the table", .26)
rub(0, .32, 2800, 22)
impact(.022, .12, [1280, 2830], 74)
record("ball-launch", "roulette ball leaves the rail", .17)
rub(0, .26, 1950, 2, 27)
record("ball-orbit", "ball rolls around the track", .38)
for i, at in enumerate([0, .05, .091, .125, .151, .172]):
    impact(at, .18 - i * .017, [1650, 3720, 4870], 104)
record("ball-fret", "ball rattles through frets", .245)
impact(0, .15, [1020, 2210, 3940], 74)
impact(.035, .12, [680, 1400], 95)
record("ball-drop", "ball drops into a pocket", .16)
impact(0, .16, [460, 1160, 2540], 122)
rub(.004, .17, 2100, 130)
record("wheel-clapper", "wheel clapper ticks", .075)
motor(0, .08, 165, 2, 83)
rub(0, .25, 2900, 1.5, 16)
impact(.25, .12, [900, 1840], 96)
record("keno-blower", "blower lifts a keno ball", .37)

impact(0, .17, [330, 1020, 2950], 100)
rub(.022, .23, 1100, 14, 31)
impact(.104, .22, [220, 603, 1108], 48)
record("lever-pull", "lever latch clicks", .25)
motor(0, .085, 109, 1.4, 63)
motor(.048, .055, 207, 1.5, 48)
rub(.022, .21, 2350, 1.8, 52)
record("reel-spin", "reel motor turns", .51)
impact(0, .24, [127, 314, 703, 1871], 68)
impact(.018, .145, [243, 1300, 2860], 109)
record("reel-stop", "reel brake clunks", .145)
motor(0, .11, 286, 3, 73)
rub(.016, .26, 1900, 4, 49)
record("bill-accept", "bill rollers whir", .39)
motor(0, .10, 367, 3, 93)
rub(.018, .26, 3220, 5, 102)
impact(.286, .13, [388, 1120], 95)
record("ticket-print", "ticket printer cuts the paper", .38)

# Paper paddles unfolding, brass detent, then a single clay chip meeting felt.
rub(0, .31, 1800, 26, 28)
rub(.027, .17, 3550, 37)
impact(.070, .105, [530, 1570, 2740], 88)
record("pie-open", "menu unfolds with a soft rustle", .156)
impact(0, .145, [688, 1420, 2780], 108)
impact(.026, .083, [478, 1290], 132)
record("pie-choose", "menu choice clicks into place", .094)
rub(0, .13, 2100, 80)
impact(.017, .21, [640, 1385, 3210], 105)
impact(.039, .083, [510, 1610], 135)
record("chip", "chip taps the betting spot", .130)

target = ROOT / "public/assets/audio/sfx/station-contacts.wav"
if sys.byteorder != "little":
    pcm.byteswap()
with wave.open(str(target), "wb") as wav:
    wav.setparams((1, 2, RATE, len(pcm), "NONE", "PCM"))
    wav.writeframes(pcm.tobytes())
manifest = {"path": "audio/sfx/station-contacts.wav", "sampleRate": RATE, "clips": clips}
(ROOT / "audio/station-contacts.json").write_text(json.dumps(manifest, indent=2) + "\n")
target.with_suffix(".wav.prov.yaml").write_text(
    'source: Original synthesized card, chip, dice, wheel, blower, menu and cabinet contacts\n'
    'tool: tools/audio/make-station-foley.py\ndate: "2026-12-11"\nlicense: original\n'
    'author_role: composer\nnotes: Friction, resonant impacts and geared motors rendered as mono 24 kHz PCM.\n'
)
