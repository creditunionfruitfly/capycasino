"""Render the original cast's articulations with a voiced pulse and moving vowel resonators."""
from array import array
from hashlib import sha256
from math import cos, exp, pi, sin, sqrt
from pathlib import Path
from random import Random
import json
import sys
import wave

ROOT = Path(__file__).resolve().parents[2]
RATE = 22050
# Fundamental, vocal tract scale, aspiration, vibrato in semitones, phrase speed.
CAST = {
    "mrs-tusk": ("Mrs. Tusk", "measured, rounded murmurs", 152, .92, .025, .50, .95),
    "mr-marlowe": ("Mr. Marlowe", "smooth, gently slipping syllables", 113, .94, .050, .88, .91),
    "the-big-cheese": ("The Big Cheese", "resonant, unhurried rumbles", 90, .78, .024, .34, .78),
    "mudslide": ("Mudslide", "low, breathy burbles", 105, .84, .17, 1.05, .86),
    "pinstripe": ("Pinstripe", "neat, clipped trills", 186, 1.10, .025, .28, 1.15),
    "knuckles": ("Knuckles", "grainy, emphatic grunts", 124, .81, .10, .30, .93),
    "lefty": ("Lefty", "lilting, quick chirrs", 203, 1.16, .055, 1.30, 1.13),
    "accountant": ("Accountant", "soft, precisely spaced notes", 165, 1.04, .085, .22, 1.02),
}
# Each syllable has an onset, a vowel target, an independent glide and a recorded envelope.
VOWELS = [(760, 1250, 2580), (370, 2030, 2870), (440, 890, 2350),
          (535, 1710, 2550), (325, 1090, 2150), (490, 1440, 2700)]
UNITS = [("m", 0, 1.3, .171), ("l", 2, -.6, .179), ("k", 1, 1.8, .142),
         ("r", 4, -2.7, .191), ("b", 3, .7, .158), ("s", 5, -.9, .168),
         ("w", 4, 2.2, .186), ("d", 0, -1.4, .157), ("h", 1, 1.5, .169),
         ("n", 2, -1.1, .175), ("p", 5, 2.7, .147), ("y", 3, -2.0, .174)]


def syllable(speaker, unit, settings, index):
    onset, vowel, glide, seconds = unit
    _, _, f0, tract, breath, vibrato, _ = settings
    rng = Random(speaker + "/" + str(index))
    frames = round(seconds * RATE)
    phase = last_noise = 0.
    formant1, formant2, formant3 = VOWELS[vowel]
    nasal = onset in "mn"
    plosive = onset in "bkdp"
    y1, y2 = [0.] * 3, [0.] * 3
    poles = [exp(-pi * width / RATE) for width in (80, 115, 180)]
    gains = [1.15, .72, .40]
    coeff = [0.] * 3
    samples = []
    for i in range(frames):
        t = i / RATE
        u = i / (frames - 1)
        openness = min(1., t / (.070 if nasal or onset in "lwry" else .040))
        bend = glide * (u - .40) + vibrato * sin(2 * pi * 5.5 * t)
        pitch = f0 * 2 ** ((bend + (index % 3 - 1) * .75) / 12)
        phase = (phase + pitch / RATE) % 1
        # Band-limited opening/closure with aspiration and an optional consonant burst.
        pulse = sin(pi * phase / .62) ** 2 if phase < .62 else 0.
        noise = rng.uniform(-1., 1.)
        hiss = (noise - last_noise) * .55
        last_noise = noise
        excitation = (pulse - .31) * (.23 + .77 * openness) + breath * noise
        if speaker == "knuckles":
            excitation *= .88 + .12 * sin(pi * pitch * t)
        attack = min(1., t / (.008 if plosive else .022))
        release = min(1., (1. - u) * seconds / .039)
        envelope = attack * release * (.85 + .15 * sin(pi * u))
        if i % 16 == 0:
            targets = [(280 if nasal else 415) + (formant1 - (280 if nasal else 415)) * openness,
                       (980 if onset != "y" else 2280) * (1. - openness) + formant2 * openness,
                       formant3 * (.9 + .1 * openness)]
            coeff = [2 * pole * cos(2 * pi * tract * f / RATE) for f, pole in zip(targets, poles)]
        value = 0.
        for j, pole in enumerate(poles):
            resonated = excitation * (1 - pole) + coeff[j] * y1[j] - pole * pole * y2[j]
            y2[j], y1[j] = y1[j], resonated
            value += gains[j] * resonated
        noise_gain = (.55 if onset == "s" else .29 if plosive else .18 if onset == "h" else .02)
        value += hiss * noise_gain * exp(-t * (48 if plosive else 28))
        samples.append(envelope * value)
    rms = sqrt(sum(x*x for x in samples) / frames)
    gain = min(.095 / rms, .62 / max(map(abs, samples)))
    return [round(x * gain * 32767) for x in samples]


voices = {}
out = ROOT / "public/assets/audio/voices"
out.mkdir(exist_ok=True)
for speaker, settings in CAST.items():
    pcm, frames = array("h"), []
    for i, unit in enumerate(UNITS):
        take = syllable(speaker, unit, settings, i)
        pcm.extend(take)
        frames.append(len(take))
    path = out / (speaker + ".wav")
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, RATE, len(pcm), "NONE", "PCM"))
        wav.writeframes(pcm.tobytes())
    name, caption, *_, speed = settings
    path.with_suffix(".wav.prov.yaml").write_text(
        f"source: Original glottal pulse and moving formant models for {name}\n"
        'tool: tools/audio/make-dialogue.py\ndate: "2026-12-11"\nlicense: original\nauthor_role: composer\n'
        "notes: Twelve synthesized mono syllables with original consonant envelopes and seeded breaths.\n")
    voices[speaker] = dict(name=name, caption=f"[{name}: {caption}]", speed=speed,
                           path="audio/voices/" + path.name, sha256=sha256(path.read_bytes()).hexdigest())
manifest = dict(sampleRate=RATE, frames=frames, speakers=voices)
(ROOT / "audio/dialogue.json").write_text(json.dumps(manifest, indent=2) + "\n")
