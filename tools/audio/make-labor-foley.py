"""Render the workshop from short, original impact, friction and droplet models."""
from array import array
from math import cos, exp, pi, sin, sqrt, tau
from pathlib import Path
import json
import random
import sys
import wave

ROOT = Path(__file__).resolve().parents[2]
RATE = 24_000
pcm, clips = array('h'), {}
rng = random.Random('capy-workshop-v1')
samples = [0.] * RATE


def strike(at, level, modes, decay, bend=0):
    """Damped, inharmonic modes. An air bubble rises in pitch as it shrinks."""
    first = round(at * RATE)
    for k, hz in enumerate(modes):
        for i in range(min(RATE - first, round(7 * RATE / decay))):
            t = i / RATE
            env = (1 - exp(-2200 * t)) * exp(-t * decay * (1 + .24 * k))
            cycles = hz * (t + bend * (t - (1 - exp(-95*t)) / 95))
            samples[first+i] += level * env * sin(tau * cycles) / (1 + k * .9)


def brush(at, length, level, low, high, pulse=0):
    """A band of friction noise between two low-pass filters, with optional chatter."""
    first, count = round(at * RATE), round(length * RATE)
    a, b = (1 - exp(-tau * hz / RATE) for hz in (low, high))
    lo = hi = 0.
    for i in range(count):
        grain = rng.uniform(-1, 1)
        lo += a * (grain - lo)
        hi += b * (grain - hi)
        env = sin(pi * i / count) ** .62 * (1 + .56 * sin(tau * pulse * i / RATE))
        samples[first+i] += level * (hi - lo) * env


def water(at, length, drops, level):
    for _ in range(drops):
        hz = rng.uniform(370, 2260)
        strike(at + rng.random()*length, level * rng.uniform(.25, 1),
               [hz, hz*1.9], 75 + hz*.07, .54)


def cut(name, caption, length, rms=.048, loop=False):
    n = round(length * RATE)
    clip = samples[:n]
    if loop:
        # Overlap two equal-level water textures so the loop is continuous.
        for i in range(1200):
            a = pi * i / 2400
            clip[i] = clip[i] * sin(a) + samples[n+i] * cos(a)
    else:
        for i in range(240):
            clip[-1-i] *= i / 240
    gain = min(.43 / max(map(abs, clip)), rms / sqrt(sum(x*x for x in clip)/n))
    clips[name] = dict(startFrame=len(pcm), frames=n, caption=f'[{caption}]')
    pcm.extend(round(x * gain * 32767) for x in clip)
    samples[:] = [0.] * RATE


# Lunch window. A springy bun, then the harder enamel counter and a paper fold.
strike(0, .8, [204, 366, 818], 51, -.34)
brush(.004, .105, .48, 180, 2700)
cut('griddle-catch', 'layer lands on bun', .155)
strike(0, .5, [328, 1192, 2597], 43)
brush(.013, .17, .65, 450, 4900, 14)
cut('griddle-miss', 'layer slips onto counter', .208)
for i in range(9):
    brush(.018*i, .036, rng.uniform(.23, .63), 1150, 6800)
strike(.132, .31, [1590, 1601, 3755, 5912], 10)
cut('griddle-wrap', 'paper folds, counter bell rings', .51, .043)

# Bicycle freewheel, cart impact, a two-striker dome bell, and locked shutters.
for i in range(9):
    strike(.025*i, .2, [910, 2452, 4533], 223)
brush(0, .26, .56, 290, 3050)
cut('bike-clear', 'freewheel whirs past cart', .27)
strike(0, .71, [97, 241, 438], 27)
for t in [.008, .056, .092, .134]:
    strike(t, .23, [605, 1795, 2523], 58)
cut('bike-bump', 'handcart rattles', .23)
for t in [0, .087]:
    strike(t, .24, [2278, 2300, 4151, 6773], 13)
cut('bike-bell', 'bicycle bell rings', .49, .04)
for t in [0, .053, .124]:
    strike(t, .42, [249, 633, 1200], 67)
brush(.02, .08, .57, 115, 1390)
cut('bike-shutter', 'shutters clack shut', .23)

brush(0, .24, .86, 570, 4620)
brush(.03, .19, .43, 95, 620)
water(.13, .09, 12, .14)
cut('mop-swish', 'wet mop swishes', .285)
brush(0, .092, .43, 100, 1320)
strike(.082, .18, [569, 960], 55, .68)
cut('mop-lift', 'mop lifts and drips', .18)

# A muted guide tick, paired shear blades or a dry scrape across the work mat.
strike(0, .16, [1062, 2606], 105)
cut('stem-tick', 'ribbon approaches', .058, .026)
brush(0, .075, .65, 1230, 6700)
strike(.031, .36, [727, 2343, 5521], 82)
strike(.061, .47, [1520, 3847], 62)
cut('stem-snip', 'shears snip stem', .17)
brush(0, .116, .67, 480, 3620, 34)
strike(.049, .41, [432, 1441], 85)
cut('stem-miss', 'shears scrape off the mark', .145)

strike(0, .64, [302, 941, 1608], 60)
brush(.01, .21, .49, 330, 2700)
strike(.17, .46, [411, 1289, 2576], 33)
cut('parcel-chute', 'chute flap clicks', .31)
brush(0, .25, .55, 148, 1480, 24)
strike(.08, .6, [139, 297], 41, -.42)
cut('parcel-return', 'parcel drops into return bag', .27)

brush(0, .082, .38, 390, 3920)
strike(.04, .62, [885, 2040, 4112], 107)
strike(.056, .43, [1186, 2730], 96)
cut('sock-peg', 'wooden peg clicks', .125)
brush(0, .142, .47, 192, 2260)
brush(.057, .156, .29, 126, 960)
cut('sock-drop', 'sock flops into basket', .22, .04)

brush(0, .18, .49, 340, 3040, 27)
strike(.142, .67, [174, 348, 819], 30)
strike(.17, .18, [270, 693], 48)
cut('shelf-slide', 'book slides home with a thump', .32)
for t in [0, .087]:
    strike(t, .33, [282, 803, 1790], 46)
    brush(t, .074, .39, 820, 4900, 49)
cut('shelf-return', 'book rattles on trolley', .224)

# The stream is gated by the actual pour state, independent of fill speed.
brush(0, .88, .18, 540, 4900)
water(0, .86, 340, .14)
cut('seedling-pour', 'water trickles from can', .78, .033, loop=True)
water(0, .048, 7, .17)
brush(.043, .12, .41, 850, 5400, 22)
cut('seedling-stop', 'leaves rustle under droplets', .18)
brush(0, .29, .7, 210, 3100)
water(.012, .29, 73, .31)
cut('seedling-overflow', 'water spills over rim', .365)
strike(0, .29, [415, 809], 49, .52)
strike(.106, .22, [388, 728], 61, .41)
cut('seedling-short', 'last drops patter on dry soil', .22)

target = ROOT / 'public/assets/audio/sfx/labor.wav'
if sys.byteorder != 'little':
    pcm.byteswap()
with wave.open(str(target), 'wb') as out:
    out.setparams((1, 2, RATE, len(pcm), 'NONE', 'PCM'))
    out.writeframes(pcm.tobytes())
manifest = dict(path='audio/sfx/labor.wav', sampleRate=RATE, clips=clips)
(ROOT / 'audio/labor-foley.json').write_text(json.dumps(manifest, indent=2) + '\n')
target.with_suffix('.wav.prov.yaml').write_text(
    'source: Original procedural workshop, kitchen, delivery and garden sounds\n'
    'tool: tools/audio/make-labor-foley.py\ndate: "2026-12-27"\nlicense: original\n'
    'author_role: composer\nnotes: Seeded friction, impact and droplet synthesis in mono 24 kHz PCM.\n'
)
