import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPatch, defaults } from '../examples/web/studio-core.mjs';

test('blank URL fields preserve defaults rather than silently becoming zero', () => {
  assert.deepEqual(readPatch('#frequency=&frequencyEnd=%20&release=&volume='), defaults);
});

test('untrusted fields are bounded and unknown fields discarded', () => {
  assert.deepEqual(readPatch('#waveform=invalid&frequency=Infinity&frequencyEnd=-1&release=999&volume=-5&token=secret'), {
    waveform: 'sine', frequency: 440, frequencyEnd: 20, release: 2, volume: 0
  });
});

test('restored patches do not mutate shared defaults', () => {
  const patch = readPatch('');
  patch.frequency = 999;
  assert.equal(readPatch('').frequency, 440);
});
test('shared patch restores a bounded, engine-compatible custom sound', () => {
  assert.deepEqual(readPatch('#waveform=sine&frequency=440&frequencyEnd=110&release=0.3&volume=0.4'), {waveform:'sine',frequency:440,frequencyEnd:110,release:0.3,volume:0.4});
});
