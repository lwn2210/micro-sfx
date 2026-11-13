import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { generatePCM, encodeWAV, createWAVBlob, toDataURI, playWebAudio, sfx } = createRequire(import.meta.url)('../dist/index.js');
const spec = { waveform: 'sine', frequency: 440, attack: 0, decay: 0, release: 1 };
const MAX_SAMPLES = 1_000_000;

// Intercept before allocation: never actually allocate or iterate extreme requests.
function withoutAllocation(type, action) {
  const Native = globalThis[type];
  const attempts = [];
  globalThis[type] = class {
    constructor(length) { attempts.push(length); throw new Error('allocation spy reached'); }
  };
  try { action(); } finally { globalThis[type] = Native; }
  assert.deepEqual(attempts, [], 'invalid requests must fail before allocation');
}
const withoutPCMAllocation = action => withoutAllocation('Int16Array', action);

test('sample rate and envelope durations reject invalid values before allocation', () => {
  for (const rate of [0, -44100, NaN, Infinity, 1.5, 2 ** 31, '44100']) {
    withoutPCMAllocation(() => assert.throws(() => generatePCM(spec, {}, rate), { name: 'RangeError', message: /sampleRate/ }));
  }
  for (const field of ['attack', 'decay', 'release']) {
    for (const value of [-1, NaN, Infinity, '0.1']) {
      withoutPCMAllocation(() => assert.throws(() => generatePCM({ ...spec, [field]: value }), { name: 'RangeError', message: new RegExp(field) }));
    }
  }
});

test('public render entrypoints reject extreme sample counts before allocation', () => {
  for (const render of [generatePCM, createWAVBlob, toDataURI, sfx.generatePCM, sfx.encodeWAV, sfx.createWAVBlob, sfx.toDataURI]) {
    for (const [patch, rate] of [[{ ...spec, release: 1e100 }, 44100], [spec, MAX_SAMPLES + 1]]) {
      withoutPCMAllocation(() => assert.throws(() => render(patch, {}, rate), {
        name: 'RangeError', message: /1,000,000 samples/
      }));
    }
  }
});

test('raw WAV export rejects extreme counts before container allocation', () => {
  for (const length of [MAX_SAMPLES + 1, 2 ** 32, Infinity, NaN, -1, 1.5]) {
    // Real tiny typed array behind a length-only proxy; no large input exists.
    const samples = new Proxy(new Int16Array(0), { get: (target, key) => key === 'length' ? length : Reflect.get(target, key) });
    withoutAllocation('ArrayBuffer', () => assert.throws(() => encodeWAV(samples), {
      name: 'RangeError', message: /1,000,000 samples/
    }));
  }
});

test('raw WAV export rejects invalid sample rates before container allocation', () => {
  const samples = new Int16Array(0);
  for (const rate of [0, -44100, NaN, Infinity, 1.5, 2 ** 31, '44100']) {
    withoutAllocation('ArrayBuffer', () => assert.throws(() => encodeWAV(samples, rate), {
      name: 'RangeError', message: /sampleRate/
    }));
  }
});

test('exact render and raw WAV budgets reach only the expected allocation boundary', () => {
  for (const [type, action, expected] of [
    ['Int16Array', () => generatePCM(spec, {}, MAX_SAMPLES), MAX_SAMPLES],
    ['ArrayBuffer', () => encodeWAV(new Proxy(new Int16Array(0), { get: (_, key) => key === 'length' ? MAX_SAMPLES : undefined })), 44 + MAX_SAMPLES * 2]
  ]) {
    const Native = globalThis[type];
    const attempts = [];
    const sentinel = new Error('safe allocation boundary');
    globalThis[type] = class { constructor(length) { attempts.push(length); throw sentinel; } };
    try { assert.throws(action, error => error === sentinel); }
    finally { globalThis[type] = Native; }
    assert.deepEqual(attempts, [expected]);
  }
});

test('browser playback entrypoints reject extreme counts without audio or PCM allocations', () => {
  const previous = globalThis.window;
  const audioAttempts = [];
  globalThis.window = { AudioContext: class {
    state = 'running';
    createBuffer() { audioAttempts.push('buffer'); throw new Error('unexpected audio allocation'); }
    createBufferSource() { audioAttempts.push('source'); throw new Error('unexpected audio source'); }
  } };
  try {
    for (const play of [playWebAudio, sfx.play]) {
      withoutPCMAllocation(() => assert.throws(() => play({ ...spec, release: 1e100 }), {
        name: 'RangeError', message: /1,000,000 samples/
      }));
    }
    assert.deepEqual(audioAttempts, []);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
