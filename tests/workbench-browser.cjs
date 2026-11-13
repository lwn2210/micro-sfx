// Required real-browser gate: build studio first (npm run verify does this).
// Install Playwright + Chromium as documented in WORKBENCH.md; missing tools fail closed.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');

(async () => {
  const root = path.resolve('_site');
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const type = /\.m?js$/.test(file) ? 'text/javascript' : 'text/html';
    fs.readFile(file, (error, data) => {
      res.writeHead(error ? 404 : 200, { 'Content-Type': type, 'Permissions-Policy': 'clipboard-write=()' });
      res.end(error ? 'Not found' : data);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
      headless: true
    });
    console.log(JSON.stringify({ browserVersion: browser.version(), platform: process.platform, architecture: process.arch, node: process.version }));
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Test the real clipboard-denied fallback, not a replacement clipboard API.
    const origin = `http://127.0.0.1:${server.address().port}`;
    // Deferred clipboard spy is isolated from the real policy-denied tests below.
    {
      const clipboardPage = await browser.newPage();
      await clipboardPage.goto(`${origin}/workbench.html`);
      clipboardPage.on('pageerror', error => errors.push(error.message));
      const results = await clipboardPage.evaluate(async () => {
        const pending = [];
        const results = [];
        const status = document.querySelector('#status');
        const click = id => document.querySelector('#' + id).click();
        const settle = async (operation, rejected) => {
          if (rejected) operation.reject(new Error('controlled clipboard denial'));
          else operation.resolve();
          await Promise.resolve();
          await Promise.resolve();
        };
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: text => new Promise((resolve, reject) => pending.push({ text, resolve, reject }))
        } });
        for (const button of ['share', 'copy']) {
          for (const rejected of [false, true]) {
            for (const action of ['reset', 'edit', 'invalid-edit', 'hash', 'preview', 'download', 'copy', 'share']) {
              click('reset');
              click(button);
              const operation = pending.shift();
              const payload = button === 'share' ? location.href : document.querySelector('#code').textContent;
              if (action === 'edit' || action === 'invalid-edit') {
                const input = document.querySelector('[name="frequency"]');
                input.value = action === 'edit' ? '321.5' : '';
                input.dispatchEvent(new Event('input', { bubbles: true }));
              } else if (action === 'hash') {
                const changed = new Promise(resolve => addEventListener('hashchange', resolve, { once: true }));
                location.hash = 'frequency=789';
                await changed;
              } else {
                click(action);
                if (action === 'share' || action === 'copy') await settle(pending.shift(), false);
              }
              const expected = status.textContent;
              await settle(operation, rejected);
              results.push({ button, rejected, action, expected, actual: status.textContent, payloadMatches: operation.text === payload });
            }
            click('reset');
            click(button);
            await settle(pending.shift(), rejected);
            const expected = button === 'share'
              ? (rejected ? 'Copy the patch link from your address bar.' : 'Share link copied.')
              : (rejected ? 'Clipboard unavailable. Select and copy the code above.' : 'Code copied.');
            results.push({ button, rejected, action: 'current', expected, actual: status.textContent, payloadMatches: true });
          }
        }
        // A newer clipboard operation remains pending when the obsolete one settles.
        for (const button of ['share', 'copy']) {
          for (const rejected of [false, true]) {
            click('reset');
            click(button);
            const obsolete = pending.shift();
            const input = document.querySelector('[name="frequency"]');
            input.value = '654.5';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            click(button);
            const latest = pending.shift();
            const expected = status.textContent;
            await settle(obsolete, rejected);
            results.push({ button, rejected, action: 'newer-pending', expected, actual: status.textContent,
              payloadMatches: obsolete.text !== latest.text });
            await settle(latest, rejected);
            const latestExpected = button === 'share'
              ? (rejected ? 'Copy the patch link from your address bar.' : 'Share link copied.')
              : (rejected ? 'Clipboard unavailable. Select and copy the code above.' : 'Code copied.');
            results.push({ button, rejected, action: 'latest-completion', expected: latestExpected,
              actual: status.textContent, payloadMatches: true });
          }
        }
        return results;
      });
      assert.equal(results.length, 44);
      for (const result of results) {
        assert.equal(result.payloadMatches, true, `${result.button} copies the requested snapshot`);
        assert.equal(result.actual, result.expected, `clipboard result must respect latest state: ${JSON.stringify(result)}`);
      }
      await clipboardPage.close();
      console.log(JSON.stringify({ deferredClipboardCases: results.length,
        staleCases: results.filter(result => !['current', 'latest-completion'].includes(result.action)).length,
        currentCases: results.filter(result => ['current', 'latest-completion'].includes(result.action)).length }));
    }
    // Fresh module contexts isolate each public playback entrypoint's AudioContext.
    for (const playback of ['playWebAudio', 'sfx.play']) {
      const numericPage = await browser.newPage();
      numericPage.on('pageerror', error => errors.push(error.message));
      try {
        await numericPage.goto(`${origin}/workbench.html`);
        const result = await numericPage.evaluate(async playback => {
          const api = await import('./engine/index.js');
          const { sfx } = api;
          const spec = { waveform: 'square', frequency: 0.01, attack: 0.3, decay: 0.9, release: 0.1,
            sustain: Number.MAX_VALUE, volume: 1e-309 };
          const expected = 5890, index = 52920;
          const readWav = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getInt16(44 + index * 2, true);
          const readURI = uri => readWav(Uint8Array.from(atob(uri.split(',')[1]), char => char.charCodeAt(0)));
          const samples = {
            generatePCM: api.generatePCM(spec)[index], 'sfx.generatePCM': sfx.generatePCM(spec)[index],
            encodeWAV: readWav(api.encodeWAV(api.generatePCM(spec))), 'sfx.encodeWAV': readWav(sfx.encodeWAV(spec)),
            createWAVBlob: readWav(new Uint8Array(await api.createWAVBlob(spec).arrayBuffer())),
            'sfx.createWAVBlob': readWav(new Uint8Array(await sfx.createWAVBlob(spec).arrayBuffer())),
            toDataURI: readURI(api.toDataURI(spec)), 'sfx.toDataURI': readURI(sfx.toDataURI(spec))
          };
          let context;
          window.AudioContext = class extends OfflineAudioContext {
            constructor() { super(1, 57330, 44100); context = this; }
            resume() { return Promise.resolve(); }
          };
          (playback === 'sfx.play' ? sfx.play : api.playWebAudio)(spec);
          samples[playback] = (await context.startRendering()).getChannelData(0)[index] * 32768;
          return { samples, expected };
        }, playback);
        for (const [name, sample] of Object.entries(result.samples)) {
          assert.equal(sample, result.expected, `${name} finite extreme release boundary`);
        }
        console.log(JSON.stringify({ finiteReleaseBoundary: result, playback }));
      } finally { await numericPage.close(); }
    }
    for (const playback of ['playWebAudio', 'sfx.play']) {
      const numericPage = await browser.newPage();
      numericPage.on('pageerror', error => errors.push(error.message));
      try {
        await numericPage.goto(`${origin}/workbench.html`);
        const result = await numericPage.evaluate(async playback => {
          const api = await import('./engine/index.js');
          const { sfx } = api;
          const spec = { waveform: 'sine', frequency: 1, frequencyEnd: 0, attack: 0, decay: 0, release: 1, volume: 0.25 };
          const rate = 44100;
          let phase = 0;
          const expected = Int16Array.from({ length: rate }, (_, i) => {
            const t = i / rate;
            phase += 2 * Math.PI * (1 - t) / rate;
            return Math.floor(Math.sin(phase) * (1 - t) * 0.25 * 32767);
          });
          const readWav = bytes => {
            const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            return Int16Array.from({ length: (bytes.byteLength - 44) / 2 }, (_, i) => view.getInt16(44 + i * 2, true));
          };
          const readURI = uri => readWav(Uint8Array.from(atob(uri.split(',')[1]), char => char.charCodeAt(0)));
          const outputs = {
            generatePCM: api.generatePCM(spec), 'sfx.generatePCM': sfx.generatePCM(spec),
            encodeWAV: readWav(api.encodeWAV(api.generatePCM(spec))), 'sfx.encodeWAV': readWav(sfx.encodeWAV(spec)),
            createWAVBlob: readWav(new Uint8Array(await api.createWAVBlob(spec).arrayBuffer())),
            'sfx.createWAVBlob': readWav(new Uint8Array(await sfx.createWAVBlob(spec).arrayBuffer())),
            toDataURI: readURI(api.toDataURI(spec)), 'sfx.toDataURI': readURI(sfx.toDataURI(spec))
          };
          let context;
          window.AudioContext = class extends OfflineAudioContext {
            constructor() { super(1, rate, rate); context = this; }
            resume() { return Promise.resolve(); }
          };
          (playback === 'sfx.play' ? sfx.play : api.playWebAudio)(spec);
          outputs[playback] = (await context.startRendering()).getChannelData(0).map(value => value * 32768);
          const comparisons = Object.entries(outputs).map(([name, samples]) => ({ name, length: samples.length,
            mismatches: samples.reduce((count, value, i) => count + (value !== expected[i] ? 1 : 0), 0) }));
          return { comparisons, expectedLength: expected.length };
        }, playback);
        for (const comparison of result.comparisons) {
          assert.equal(comparison.length, result.expectedLength, `${comparison.name} zero-end sweep length`);
          assert.equal(comparison.mismatches, 0, `${comparison.name} honors frequencyEnd zero`);
        }
        console.log(JSON.stringify({ zeroEndSweep: result, playback }));
      } finally { await numericPage.close(); }
    }
    await page.goto(`${origin}/workbench.html#frequency=440.5&frequencyEnd=110.25&release=0.333&volume=0.37`);
    await page.getByRole('heading', { name: 'Sound Workbench', exact: true }).waitFor();
    {
      const value = await page.evaluate(async () => {
        document.querySelector('#share').click();
        document.querySelector('#reset').click();
        const input = document.querySelector('[name="frequencyEnd"]');
        input.value = '2001';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(resolve => setTimeout(resolve, 100));
        return { value: input.value, valid: input.checkValidity() };
      });
      assert.deepEqual(value, { value: '2001', valid: false }, 'pending reset hashchange must not overwrite subsequent edits');
      console.log('PASS reset hashchange regression');
      await page.goto(`${origin}/workbench.html#frequency=440.5&frequencyEnd=110.25&release=0.333&volume=0.37`);
    }
    {
      for (const name of ['frequency', 'frequencyEnd', 'release', 'volume']) {
        const input = page.locator(`[name="${name}"]`);
        const previous = await input.inputValue();
        await input.fill('');
        assert.equal(await input.inputValue(), '', `${name} blank retained`);
        assert.equal(await input.evaluate(field => field.checkValidity()), false, `${name} blank invalid`);
        await input.fill(previous);
      }
      await page.getByLabel('Start frequency').fill('');
      assert.equal(await page.getByLabel('Start frequency').inputValue(), '', 'blank numeric input must remain editable');
      assert.equal(await page.getByLabel('Start frequency').evaluate(input => input.checkValidity()), false);
      const downloads = [];
      page.on('download', event => downloads.push(event));
      await page.getByRole('button', { name: 'Download WAV', exact: true }).click();
      await page.waitForTimeout(100);
      assert.equal(downloads.length, 0, 'blank numeric input must block export');
      await page.getByLabel('Start frequency').fill('321.5');
      assert.equal(await page.getByLabel('Start frequency').inputValue(), '321.5');
      console.log('PASS blank input validation/recovery');
      await page.reload();
    }
    assert.equal(await page.getByLabel('Start frequency').inputValue(), '440.5');
    const invalid = await page.locator('input:invalid').evaluateAll(inputs => inputs.map(input => ({
      name: input.name, value: input.value, stepMismatch: input.validity.stepMismatch
    })));
    assert.deepEqual(invalid, [], 'In-range shared decimal patches must remain editable/playable');
    const apiValidation = await page.evaluate(async () => {
      const { sfx } = await import('./engine/index.js');
      const spec = { waveform: 'sine', frequency: 440, attack: 0, decay: 0, release: 0.01 };
      let rejected = 0;
      for (const render of [sfx.generatePCM, sfx.encodeWAV, sfx.createWAVBlob, sfx.toDataURI, sfx.play]) {
        for (const [patch, options] of [
          [{ ...spec, frequency: NaN }, {}], [{ ...spec, volume: Infinity }, {}],
          [{ ...spec, release: -1 }, {}], [{ ...spec, release: 1e100 }, {}],
          [spec, { detune: Number.MAX_VALUE }], [spec, { pitch: Infinity }]
        ]) {
          try { render(patch, options); throw new Error('invalid public render accepted'); }
          catch (error) { if (!(error instanceof RangeError)) throw error; rejected++; }
        }
      }
      const empty = { ...spec, release: 0 };
      if (sfx.generatePCM(empty).length !== 0 || sfx.encodeWAV(empty).length !== 44) throw new Error('empty render mismatch');
      sfx.play(empty);
      return { rejected, emptyRender: true };
    });
    assert.deepEqual(apiValidation, { rejected: 30, emptyRender: true });
    console.log(JSON.stringify({ browserPublicApiValidation: apiValidation }));
    const synthesis = await page.evaluate(async () => {
      const { sfx } = await import('./engine/index.js');
      const NativeContext = window.AudioContext;
      const nativeRandom = Math.random;
      const results = [];
      function seeded(action) {
        let seed = 42;
        Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
        try { return action(); } finally { Math.random = nativeRandom; }
      }
      try {
        for (const waveform of ['sine', 'triangle', 'square', 'sawtooth', 'noise']) {
          const spec = { waveform, frequency: 880, frequencyEnd: 110, attack: 0.01, decay: 0.06, release: 0.03, sustain: 0.4, noiseFilterCutoff: 600, volume: 0.4 };
          const options = { pitch: 1.2, volume: 0.7, detune: 80 };
          const wav = seeded(() => sfx.encodeWAV(spec, options));
          const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
          const length = (wav.length - 44) / 2;
          let context;
          window.AudioContext = class extends OfflineAudioContext {
            constructor() { super(1, length, 44100); context = this; }
            resume() { return Promise.resolve(); }
          };
          const { playWebAudio } = await import(`./engine/core/synth.js?offline=${waveform}`);
          seeded(() => playWebAudio(spec, options));
          const rendered = (await context.startRendering()).getChannelData(0);
          let maxError = 0;
          for (let i = 0; i < length; i++) maxError = Math.max(maxError, Math.abs(rendered[i] - view.getInt16(44 + i * 2, true) / 32768));
          results.push({ waveform, samples: length, maxError });
        }
      } finally { window.AudioContext = NativeContext; Math.random = nativeRandom; }
      return results;
    });
    assert.equal(synthesis.length, 5);
    for (const result of synthesis) assert.equal(result.maxError, 0, `${result.waveform} actual OfflineAudioContext equals WAV`);
    console.log(JSON.stringify({ offlineAudioWavComparison: synthesis }));
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Playing your patch.' }).waitFor();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download WAV', exact: true }).click();
    const download = await downloaded;
    const wav = fs.readFileSync(await download.path());
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.ok(wav.length > 44);
    await page.getByRole('button', { name: 'Share patch', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Copy the patch link from your address bar.' }).waitFor();
    await page.reload();
    assert.equal(await page.getByLabel('Release (seconds)').inputValue(), '0.333');
    await page.getByRole('button', { name: 'Copy code', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Clipboard unavailable. Select and copy the code above.' }).waitFor();
    for (const [name, value] of [['frequency', '19'], ['frequencyEnd', '2001'], ['release', '0'], ['volume', '1.1']]) {
      await page.locator(`[name="${name}"]`).fill(value);
      assert.equal(await page.locator(`[name="${name}"]`).evaluate(input => input.checkValidity()), false, `${name} bounds retained`);
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ decimalPatchPreview: true, wavBytes: wav.length, decimalShareReload: true,
      clipboardDeniedShare: true, clipboardDeniedCode: true, boundsChecked: 4, mobileOverflow: false, pageErrors: errors }));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
