# M0 authored fallback verification

The fallback is the actual eight-bar MIDI played through the recorded CC0 placeholder SF3, using SpessaSynth offline processing at 48 kHz. No notes are reconstructed and no capybara samples are generated. The result is 15 seconds; output is mono 48 kbps, Opus and AAC at 48 kHz. Integrated normalization targets -20 LUFS and -1 dBTP, with a 20 ms end fade for the loop seam. Owner-voice maximum-momentary loudness targets apply separately to future owner imports.

Reproduce from repository root without changing project dependencies:

```sh
npm install --prefix /tmp/capy-audio-render --no-package-lock spessasynth_core@4.4.16 ffmpeg-static@5.3.0
node tools/audio/render-lounge.mjs file:///tmp/capy-audio-render/node_modules/spessasynth_core/dist/index.js /tmp/capy-audio-render/node_modules/ffmpeg-static/ffmpeg
npm run audio:check
```

The renderer writes `audio/lounge-render.json` with SHA-256 hashes for the exact MIDI, SF3, Opus and AAC artifacts. `audio:check` verifies all four hashes plus container signatures and provenance; a changed source requires rerendering and a reviewed manifest update. Encoder output can vary across platforms; the committed hashes record the reviewed artifacts rather than asserting binary reproducibility across encoders.

`tests/e2e/listen.spec.ts` verifies Desktop and Phone playback under the configured base URL. It checks 15-second duration, advancing playback time, and actual browser-decoded PCM RMS above 0.01, proving the render contains audible signal. It saves a screenshot of the playing caption and controls. Both Opus and AAC remain available through native source selection. CI fetches every canonical binary through `public/assets/**`; no duplicate binary source paths remain.

## Production score

The source material is `audio/lead-sheets.txt`, `tools/audio/make-score.py` and `tools/audio/make-bank.mjs`. The custom SF3 uses original synthesized samples with recorded roots, ranges and articulation. Python 3 uses only its standard library. Rendering uses SpessaSynth core 4.4.16, Node and FFmpeg with libvorbis, libopus and AAC encoders.

From the project root after installing dependencies, a release render runs as follows. On the score-only branch the core can also be installed under a tooling prefix as in the M0 example above, substituting its absolute module path in both Node invocations.

```sh
node tools/audio/make-bank.mjs node_modules/spessasynth_core/dist/index.js ffmpeg
python3 tools/audio/make-score.py
python3 tools/audio/make-chip.py
node tools/audio/render-score.mjs node_modules/spessasynth_core/dist/index.js ffmpeg
npm run audio:check
```

CI checks the committed score and regenerates both encodings into a temporary directory, then decodes both the new renders and the shipped fallbacks.

```sh
node tools/audio/render-score.mjs node_modules/spessasynth_core/dist/index.js ffmpeg --verify
```

The runtime bank and MIDI supply all musical audio in both formats. The renderer respects authored leading rests, note lengths and free-time tempo changes. It applies a fixed gain per performance after measuring integrated loudness and true peak, and a short endpoint ramp. This preserves the original dynamics. The renderer logs the peak number of active synth voices, including note releases. The committed ledger records hashes for each MIDI and both encodings, plus measured duration and decoded RMS. The validator checks the worst-case voice sum of the minor theme plus all three simultaneous overlays. Asset verification compares each build to its committed ledger; FFmpeg mux metadata can differ between releases.

Each new production MIDI, bank, render and standalone effect has a provenance sidecar. The production music and all bank samples originate in the sources above. The M0 placeholder bank has a separate CC0 sidecar. All capybara recordings remain owner supplied.
