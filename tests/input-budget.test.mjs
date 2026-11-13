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

test('public renders reject non-finite inputs and derived overflow before allocation', () => {
  const invalid = [];
  for (const value of [NaN, Infinity, -Infinity]) {
    for (const field of ['frequency', 'frequencyEnd', 'sustain', 'volume', 'noiseFilterCutoff']) {
      invalid.push([{ ...spec, [field]: value }, {}]);
    }
    for (const field of ['time', 'to']) {
      invalid.push([{ ...spec, frequencyJump: { time: 0, to: 220, [field]: value } }, {}]);
    }
    for (const field of ['volume', 'pitch', 'detune']) invalid.push([spec, { [field]: value }]);
  }
  invalid.push(
    [{ ...spec, volume: Number.MAX_VALUE }, { volume: 2 }],
    [spec, { pitch: Number.MAX_VALUE }],
    [spec, { detune: Number.MAX_VALUE }],
    [{ ...spec, frequencyEnd: Number.MAX_VALUE }, { pitch: 2 }],
    [{ ...spec, frequencyJump: { time: 0, to: Number.MAX_VALUE } }, { pitch: 2 }],
    [{ ...spec, frequency: Number.MAX_VALUE }, {}],
    [{ ...spec, volume: Number.MAX_VALUE }, {}]
  );
  const previous = globalThis.window;
  const audioAttempts = [];
  globalThis.window = { AudioContext: class {
    state = 'running';
    createBuffer() { audioAttempts.push('buffer'); throw new Error('unexpected audio allocation'); }
  } };
  try {
    for (const render of [generatePCM, createWAVBlob, toDataURI, sfx.generatePCM, sfx.encodeWAV, sfx.createWAVBlob, sfx.toDataURI, playWebAudio, sfx.play]) {
      for (const [patch, options] of invalid) {
        withoutPCMAllocation(() => assert.throws(() => render(patch, options), { name: 'RangeError' }));
      }
    }
    assert.deepEqual(audioAttempts, []);
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('finite extreme sustain stays finite during decay interpolation', () => {
  const pcm = generatePCM({ waveform: 'square', frequency: 0.25, attack: 0, decay: 4, release: 1,
    sustain: Number.MAX_VALUE, volume: 1e-309 }, {}, 1);
  assert.equal(pcm[3], Math.floor(-Number.MAX_VALUE * 0.75 * 1e-309 * 32767));
});

test('finite extreme sustain stays finite at the release boundary across exports', async t => {
  const patch = { waveform: 'square', frequency: 0.01, attack: 0.3, decay: 0.9, release: 0.1,
    sustain: Number.MAX_VALUE, volume: 1e-309 };
  const sample = 52920;
  const readWav = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getInt16(44 + sample * 2, true);
  const renders = {
    generatePCM: () => generatePCM(patch)[sample],
    'sfx.generatePCM': () => sfx.generatePCM(patch)[sample],
    encodeWAV: () => readWav(encodeWAV(generatePCM(patch))),
    'sfx.encodeWAV': () => readWav(sfx.encodeWAV(patch)),
    createWAVBlob: async () => readWav(new Uint8Array(await createWAVBlob(patch).arrayBuffer())),
    'sfx.createWAVBlob': async () => readWav(new Uint8Array(await sfx.createWAVBlob(patch).arrayBuffer())),
    toDataURI: () => readWav(Buffer.from(toDataURI(patch).split(',')[1], 'base64')),
    'sfx.toDataURI': () => readWav(Buffer.from(sfx.toDataURI(patch).split(',')[1], 'base64'))
  };
  for (const [name, render] of Object.entries(renders)) {
    await t.test(name, async () => assert.equal(await render(), 5890, 'release begins at finite sustain, not silent overflow'));
  }
});

test('frequencyEnd zero sweeps to zero across public exports', async t => {
  const patch = { waveform: 'sine', frequency: 1, frequencyEnd: 0, attack: 0, decay: 0, release: 1, volume: 0.25 };
  const expected = [4814, 6854, 6501, 4841, 2888, 1265, 205, -309, -408, -254];
  const readWav = bytes => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: (bytes.byteLength - 44) / 2 }, (_, i) => view.getInt16(44 + i * 2, true));
  };
  const renders = {
    generatePCM: () => [...generatePCM(patch, {}, 10)],
    'sfx.generatePCM': () => [...sfx.generatePCM(patch, {}, 10)],
    encodeWAV: () => readWav(encodeWAV(generatePCM(patch, {}, 10), 10)),
    'sfx.encodeWAV': () => readWav(sfx.encodeWAV(patch, {}, 10)),
    createWAVBlob: async () => readWav(new Uint8Array(await createWAVBlob(patch, {}, 10).arrayBuffer())),
    'sfx.createWAVBlob': async () => readWav(new Uint8Array(await sfx.createWAVBlob(patch, {}, 10).arrayBuffer())),
    toDataURI: () => readWav(Buffer.from(toDataURI(patch, {}, 10).split(',')[1], 'base64')),
    'sfx.toDataURI': () => readWav(Buffer.from(sfx.toDataURI(patch, {}, 10).split(',')[1], 'base64'))
  };
  for (const [name, render] of Object.entries(renders)) {
    await t.test(name, async () => assert.deepEqual(await render(), expected, 'numeric zero is an endpoint, not an omitted sweep'));
  }
});

test('zero-duration envelopes export an empty WAV and schedule no preview buffers', async () => {
  const empty = { ...spec, attack: 0, decay: 0, release: 0, sustain: 0.5 };
  for (const render of [generatePCM, sfx.generatePCM]) assert.equal(render(empty).length, 0);
  const wav = sfx.encodeWAV(empty);
  assert.equal(wav.length, 44);
  const header = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  assert.equal(header.getUint32(4, true), 36);
  assert.equal(header.getUint32(40, true), 0);
  for (const create of [createWAVBlob, sfx.createWAVBlob]) {
    const blob = create(empty);
    assert.equal(blob.type, 'audio/wav');
    assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), wav);
  }
  for (const encode of [toDataURI, sfx.toDataURI]) {
    assert.deepEqual(new Uint8Array(Buffer.from(encode(empty).split(',')[1], 'base64')), wav);
  }
  const previous = globalThis.window;
  globalThis.window = { AudioContext: class {
    state = 'running';
    createBuffer() { throw new Error('empty preview must not allocate audio'); }
  } };
  try {
    for (const play of [playWebAudio, sfx.play]) assert.doesNotThrow(() => play(empty));
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('all export entrypoints retain duration and sample-rate guards', () => {
  for (const render of [generatePCM, createWAVBlob, toDataURI, sfx.generatePCM, sfx.encodeWAV, sfx.createWAVBlob, sfx.toDataURI]) {
    for (const rate of [0, -1, NaN, Infinity, -Infinity, 1.5, 2 ** 31, '44100']) {
      withoutPCMAllocation(() => assert.throws(() => render(spec, {}, rate), { name: 'RangeError', message: /sampleRate/ }));
    }
    for (const field of ['attack', 'decay', 'release']) {
      for (const value of [-1, NaN, Infinity, -Infinity, '0.1']) {
        withoutPCMAllocation(() => assert.throws(() => render({ ...spec, [field]: value }), { name: 'RangeError', message: new RegExp(field) }));
      }
    }
    withoutPCMAllocation(() => assert.throws(() => render({ ...spec, attack: Number.MAX_VALUE, decay: Number.MAX_VALUE }), { name: 'RangeError', message: /1,000,000 samples/ }));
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
