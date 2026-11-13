import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { playWebAudio, sfx } = require('../dist/index.js');

// Node has no WebAudio: capture its output boundary; browser suite also renders it.
let played;
class CaptureContext {
  state = 'running'; sampleRate = 44100; currentTime = 0; destination = {};
  createBuffer(channels, length, sampleRate) {
    const data = new Float32Array(length);
    return { sampleRate, getChannelData: () => data };
  }
  createBufferSource() {
    const source = { connect() {}, disconnect() {}, start() { played = source.buffer; }, stop() {} };
    return source;
  }
  createGain() { return { connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
  createOscillator() { return { connect() {}, start() { played = undefined; }, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, detune: { setValueAtTime() {} } }; }
  createBiquadFilter() { return { connect() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
}
globalThis.window = { AudioContext: CaptureContext };
function seeded(action) {
  const original = Math.random;
  let seed = 42;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  try { return action(); } finally { Math.random = original; }
}
test('sustain shapes shared render envelope', () => {
  const spec = { waveform: 'sine', frequency: 440, attack: 0.01, decay: 0.04, release: 0.03 };
  assert.notDeepEqual(sfx.generatePCM(spec), sfx.generatePCM({ ...spec, sustain: 0.5 }));
});
test('noise cutoff shapes shared render', () => {
  const spec = { waveform: 'noise', frequency: 440 };
  const low = seeded(() => sfx.generatePCM({ ...spec, noiseFilterCutoff: 100 }));
  const high = seeded(() => sfx.generatePCM({ ...spec, noiseFilterCutoff: 4000 }));
  assert.notDeepEqual(low, high);
});
test('detune affects shared render pitch', () => {
  const spec = { waveform: 'sine', frequency: 440 };
  assert.notDeepEqual(sfx.generatePCM(spec), sfx.generatePCM(spec, { detune: 1200 }));
});
for (const waveform of ['sine', 'triangle', 'square', 'sawtooth', 'noise']) {
  test(`${waveform} preview samples equal decoded WAV for sweep, envelope and options`, () => {
    const spec = { waveform, frequency: 880, frequencyEnd: 110, frequencyJump: { time: 0.04, to: 220 }, attack: 0.01, decay: 0.06, release: 0.03, sustain: 0.4, noiseFilterCutoff: 600, volume: 0.4 };
    const options = { pitch: 1.2, volume: 0.7, detune: 80 };
    seeded(() => playWebAudio(spec, options));
    assert.ok(played, 'preview must schedule shared rendered PCM, not a different oscillator/filter model');
    const wav = seeded(() => sfx.encodeWAV(spec, options, 44100));
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const actual = played.getChannelData(0);
    assert.equal(actual.length, (wav.length - 44) / 2);
    for (let i = 0; i < actual.length; i++) assert.equal(actual[i], view.getInt16(44 + i * 2, true) / 32768, `sample ${i}`);
  });
}
