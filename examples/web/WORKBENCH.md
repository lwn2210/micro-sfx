# Sound Workbench

A browser-only custom sound editor using the actual micro-sfx engine for both preview and WAV export. No additional runtime dependencies or paid services.

## Run locally

```sh
npm ci
npm install --no-save --package-lock=false --ignore-scripts playwright@1.65.0
npx --no-install playwright install chromium
npm run verify
python3 -m http.server 8786 --directory _site --bind 127.0.0.1
```

Open http://127.0.0.1:8786/workbench.html. Serve the built `_site`, not `examples/web`: the build places the browser-compatible engine at `_site/engine`.

## Workflow

1. Choose the waveform and start/end frequency in Hz.
2. Set release in seconds and volume from 0 (silent) to 1.
3. Preview at a comfortable listening level.
4. Download a 44.1 kHz, 16-bit mono WAV or copy the library snippet.
5. Share patch writes the settings into the URL fragment. Reloading that URL restores the settings. If clipboard permission is denied, copy the address manually.

URL parameters are bounded to editor ranges; blank, invalid and non-finite URL values use defaults. In the editor, all numeric fields are required: a cleared field stays blank while editing and blocks preview/export/share until valid. In-range decimals are accepted without step rounding. Unknown URL fields are discarded. Share/reset use synchronous history replacement, so their own queued hashchange events cannot overwrite edits; external hash navigation still restores patches. Pending clipboard completions only update status if no newer action, edit (including invalid input), reset or hash navigation has superseded them. This prevents stale success/fallback messages; it cannot cancel a clipboard write already submitted to the browser. Noise sounds contain random samples, so sharing restores parameters, not an identical waveform.

## Privacy and limits

Synthesis and WAV generation occur locally. Patch state is in the fragment, not a database. The hosting service still receives normal requests for HTML/JS. A shared URL reveals the patch to its recipient. No microphone or audio upload is used.

Public synthesis and raw PCM-to-WAV export reject renders exceeding 1,000,000 mono samples before allocating output (at most 2 MB PCM16, plus bounded WAV/WebAudio copies). Sample rates must be positive integers no greater than 2,147,483,647 to fit the WAV byte-rate field; envelope durations must be finite and non-negative. This per-render budget does not limit concurrent calls or pre-existing caller-owned buffers.

The existing preset Studio remains separate and still has a manually maintained catalog/synth implementation. Do not claim all 28 library presets are represented by its cards. Native runtimes, Android packaging and npm distribution entrypoints are outside this increment.

## Verification

`npm run verify` builds the library, runs engine/Studio/gate tests, builds the static site, then runs the required browser gate. It fails (does not skip) if automation or Chromium is missing. Use Node 20+ and the pinned Playwright install above; Linux CI additionally uses `playwright install --with-deps chromium`. Playwright is test-only and does not change runtime dependencies or the package lock. Both CI and Pages workflows install it and run verify.

By default Playwright uses its managed Chromium. `CHROME_PATH` may explicitly select a compatible installed browser; `PLAYWRIGHT_MODULE` may select an existing Playwright installation. No machine-specific executable or home path is embedded in the gate.

The test serves `_site` on an ephemeral loopback port, checks reset/share race and blank-edit recovery, decimal preview/share/reload, downloaded WAV, numeric bounds and mobile overflow. Clipboard fallback tests use a real `Permissions-Policy: clipboard-write=()` header. Five seeded waveforms are rendered through actual OfflineAudioContext and compared sample-for-sample against decoded WAV. It closes its own browser/server. Headless success does not replace listening or Safari/iPhone testing.

Preview now plays the same 44.1 kHz PCM16 render as default WAV export (the audio device may resample). Both use linear pitch sweeps and envelopes, detune/pitch scaling, optional sustain level, and a shared one-pole noise low-pass sweep. This deliberately changes the old WebAudio oscillator/exponential envelope timbre; noise is still randomized per render. The filter is not the old WebAudio biquad. Custom-rate WAVs may differ through sample-rate/quantization. No claim of hardware output capture or identical independent random noise takes.
