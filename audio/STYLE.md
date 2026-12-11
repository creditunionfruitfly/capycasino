# The Yuzu House Band

The band's main pit tune, *Brass Rail Bounce*, starts with a pickup from the muted trumpet. Its pianist leaves beats free around the horn while the upright walks toward each change. Two doors away, *A Jack in Shadow* puts a breath between low tenor phrases. In the VIP room, the flugelhorn stretches across the beat over sustained strings. The loan booth pares the band down to a baritone, bass, dark guide tones and dry finger snaps.

The slot floor's *Citrine Cascade* is in C. The motor vibraphone, dry nylon-guitar offbeats and bell-tree turnarounds leave space for C-pentatonic machine chimes. The garden bossa slows down, with light water texture and a small bird answering the flute. The kit's bird and water colors are original instrumental effects. Owner capybara voices and body sounds have their own inventory in `sfx/capy/manifest.json`.

`lead-sheets.txt` holds the original changes and melodies. A row of chord symbols and a row of eighth-note phrases correspond bar for bar. The compiler voices each chord close to the last one and phrases swing eighths behind the beat. Most location choruses run sixteen bars. The eight labor pieces have individual melodies, keys, tempos and orchestration. *Strip, Riffle, Box* places a named MIDI marker and distinct percussion stroke on every beat. *The House Pianist Goes Home* has eight written tempo changes and a final trombone answer.

## Adaptive arrangements

Every scored location has four aligned performances. Heat 25 interjects a sparse muted-trumpet dyad and closed hats. Heat 50 replaces the theme with its parallel minor arrangement. Cues already in minor gain harmonic-minor leading tones, minor-major sevenths and minor-sixth voicings. Heat 75 adds a walking semitone approach to each downbeat, rendered at 106 percent of the base tempo. At that threshold the other playing parts must also run at 106 percent. The debt part states a three-note baritone figure and leaves space between answers. The surround begins with one clipped brass chord followed by a separate looping fluorescent hum.

The catalogue separates authored readiness from trigger availability. The menu and location themes follow the guest through the resort. Five settlement stingers follow the guest’s net return. Labor loops, adaptive performances and the remaining event stingers have playable files and deferred triggers. `zoneCues` names every floor destination.

A loss gets one subdued wooden tick. A push gets one bell. Positive results build from a brief mallet line to coins, vibes and bell tree, then a full brass tag with crowd applause. The jackpot crowd uses handclaps. Event integrations quantize stingers to the beat and choose wins by net result. The cash-out score is a two-bar closing button.

## Assets and mix

The custom SF3 contains 86 original, procedurally recorded samples across 17 pitched presets and one 20-sound percussion kit. Each melodic preset uses multiple root notes. Pianos use detuned partials, mallets use inharmonic bending modes, and horns and reeds use separate spectra, attacks and vibrato. The sample designs and key maps live in `tools/audio/make-bank.mjs`. The neutral effects-slider preview is a separate 190 ms mono PCM recording of modeled clay-chip contact.

Fallbacks are mono, 48 kHz Opus/WebM and AAC/M4A. Base music targets −21 LUFS integrated with true-peak headroom. Overlays sit below the theme, with additional attenuation for the tick and fluorescent hum. Master, music, effects, ambience, voices and UI retain independent gain control. Music ducks under voices and stingers. Owner imports retain the README's separate maximum-momentary loudness target.

The floor's piece contacts come from a 24 kHz mono PCM sheet. Rebuild the sheet and its sample-accurate cue index with `python3 tools/audio/make-station-foley.py`. Audition a contact at `?listen=reel-stop&flags=listen` using any name in `station-contacts.json`. Each reel brake has its own contact event. The renderer supplies listener-relative positions for nearby stations. Four simultaneous contact voices are available on Phone and Low, eight on Desktop. The guest's settlement has a separate voice on the effects bus. Its caption and score cue use the same net calculation, including the single-bell push and soft tick for a return below the stake.

The M0 waltz, CC0 placeholder piano and original renders remain the `lounge_m0` audition. Its provenance and expected hashes are recorded separately from the production bank.
