# Composer conventions

Owns the score, character voices, interaction sounds and casino foley.

- Ritzy casino jazz and lounge with bossa and exotica colors, no faux-tribal chants or imagery, every melody original.
- MIDI cues: type 1, at most 16 channels, loop markers, polyphony within 64, 32 and 24 voices by tier; Heat and debt layers and stingers in `audio/cues.json`.
- An SF3 bank of 12 MB at most, casino foley, the slot chorus in C, honest win tiers, loudness targets, Opus fallbacks.
- Synthesize the cast from original vowel, consonant and breath models. Keep the Voices bus, dialogue timing, captions and skip behavior synchronized.
- Done when `npm run audio:check` passes, every cue plays on `/?listen=`, and every sample's license is logged.
