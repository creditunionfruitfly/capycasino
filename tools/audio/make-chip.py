"""Record a single original clay-chip clack from two damped contact resonances."""
from array import array
from math import exp, pi, sin
from pathlib import Path
import random
import sys
import wave

rate = 48_000
rng = random.Random(421)
target = Path('public/assets/audio/sfx/chip-clack.wav')
target.parent.mkdir(parents=True,exist_ok=True)
pcm = array('h')
for frame in range(round(.19 * rate)):
    t = frame / rate
    value = 0
    for delay,gain,pitch_scale in [(0,.76,1),(.007,.24,.965),(.038,.13,1.043)]:
        time = t-delay
        if time < 0:
            continue
        tone = sum(amp*exp(-time*damping)*sin(2*pi*freq*pitch_scale*time)
                   for freq,amp,damping in [(790,.32,96),(1830,.77,116),(3670,.33,182),(5010,.17,240)])
        contact = rng.uniform(-.48,.48)*exp(-time*1280)
        value += gain*(1-exp(-time*6200))*(tone+contact)
    pcm.append(round(17300*value))
if sys.byteorder != 'little':
    pcm.byteswap()
with wave.open(str(target),'wb') as output:
    output.setparams((1,2,rate,len(pcm),'NONE','PCM'))
    output.writeframes(pcm.tobytes())
Path(str(target)+'.prov.yaml').write_text("""source: Original recording synthesized from damped clay-disc contact modes
tool: tools/audio/make-chip.py
date: "2026-12-10"
license: original
author_role: composer
notes: Single neutral chip clack for auditioning the effects bus.
""")
