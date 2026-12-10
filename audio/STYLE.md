# Audio style, M0

The score is an original small casino band: warm piano, upright bass, brushes, vibraphone and restrained brass. Bossa rhythm and tropical percussion add color without borrowed melodies, chants or caricature. Slot motifs stay in C major pentatonic; zone harmony favors C, F, G, A minor and D minor so the room stays coherent.

## M0 listening sketch

`public/assets/audio/music/lounge-eight-bars.mid` is an eight-bar 3/4 lounge waltz at 96 BPM. The upper line rises through a short, original two-bar question, answers by falling, then varies the shape over Cmaj7, Am7, Dm7 and G7. Bass roots land on beat one; spare offbeat chords leave room for future brushes. Loop markers span exactly eight bars. Two MIDI tracks share the temporary CC0 piano bank, so the timbre is a sketch rather than the intended final instrumentation.

The temporary `public/assets/audio/banks/placeholder-piano.sf3` has one piano preset and is 3.14 MB. Its CC0 source and conversion are recorded beside it. The final custom bank must remain at most 12 MB and supply the named instruments before other zone cues are authored.

## Adaptive score and mix

Zone themes crossfade on the next bar. Heat 25 adds muted trumpet and tighter hi-hat; Heat 50 changes harmony to parallel minor; Heat 75 adds a tense walking bass and raises tempo by 6%. A surround hits with brass on a downbeat, then yields to fluorescent hum. Debt in the red adds a baritone sax motif, louder as an enforcer approaches. `cues.json` records these as planned layers; the M0 MIDI contains only the base lounge loop.

Stingers are beat-quantized. A net loss, including a payout below the stake, gets only a soft tick; break-even gets one bell. Higher net-win tiers receive progressively fuller music. Never use a win sound for a loss.

Music, effects, voices, ambience and UI use separate buses with sliders and mono support. Duck music under voices and stingers. Target imported owner sounds at no more than -20 LUFS maximum momentary and -1 dBTP true peak; the mix controls their final level. Caption important events. M0 fallback renders are mono at 48 kHz and 48 kbps, Opus plus AAC for older Safari. The final 20 ms fades to avoid a loop-seam click. See `RENDER.md` for reproducible commands and verified artifact hashes.

## Owner recordings

`sfx/capy/manifest.json` is the recording inventory from the README tables. All 77 expected files are pending until the owner supplies them in `sfx/capy/src/`. Only owner recordings may become capybara audio. Import preserves prompt, settings, date, paid-plan license and chosen take in a provenance sidecar. Missing sounds remain silent.
