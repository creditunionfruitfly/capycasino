# Engine Engineer conventions

Builds the engine and every system in README's architecture.

- Loop, play-time clock, RNG forks, tiers, input, the follow and seat cameras.
- Rules engines, `tools/math/` (exact enumeration and Monte Carlo), Rules & Odds cards generated from data.
- `GouraudMaterial`, light ranking, lightmaps, probes, material terms, crowd vertex animation textures.
- NPC gamblers and staff AI; Heat, the surround and time out; the debt ledger and enforcers; the poker battle and its AI; the labor framework; saves.
- The audio runtime (spessasynth_lib, effects, voices); test pages (`?lookdev=`, `?listen=`, `?table=`, `?heat=`, `?owe=`); data validators.
- Pages plumbing per README: base path, hashed URLs, `version.json`, flags, channel storage, migrations, the feedback link, software-WebGL smoke tests.
- Done when tests and math pass, the Phone tier holds, the console shows no WebGL errors, and the pull request has screenshots.
- Never adds a dependency over 50 KB gzipped without Master approval, or ships GLSL untested on the Low phone tier.
