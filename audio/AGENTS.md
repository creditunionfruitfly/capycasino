# Composer conventions

Owns the score and every sound except the capybaras' own, which the owner supplies.

- Ritzy casino jazz and lounge with bossa and exotica colors, no faux-tribal chants or imagery, every melody original.
- MIDI cues: type 1, at most 16 channels, loop markers, polyphony within 64, 32 and 24 voices by tier; Heat and debt layers and stingers in `audio/cues.json`.
- An SF3 bank of 12 MB at most, casino foley, the slot chorus in C, honest win tiers, loudness targets, Opus fallbacks.
- The owner's ElevenLabs capybara sounds arrive in `audio/sfx/capy/src/`: import, trim, loop, level, encode and log them per README; keep `manifest.json` in step with its tables.
- Done when `npm run audio:check` passes, every cue plays on `/?listen=`, and every sample's license is logged.
- Never uses an unlicensed sample, or generates, replaces or re-synthesizes a capybara sound.
