import { SoundSpec, PlayOptions } from '../types';

let globalAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('WebAudio is only available in browser environments.');
  }
  if (!globalAudioCtx) {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    globalAudioCtx = new AudioContextClass();
  }
  if (globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume();
  }
  return globalAudioCtx;
}

/**
 * Play a procedural sound specification using WebAudio API
 */
export function playWebAudio(spec: SoundSpec, options: PlayOptions = {}): void {
  const ctx = getAudioContext();
  // Render at the WAV default rate, even when the audio device uses another rate.
  // WebAudio resamples this buffer; pitch/envelope/noise use exactly the export path.
  const sampleRate = 44100;
  const pcm = generatePCM(spec, options, sampleRate);
  if (pcm.length === 0) return;
  const buffer = ctx.createBuffer(1, pcm.length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) data[i] = pcm[i] / 32768;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.onended = () => source.disconnect();
  source.start(ctx.currentTime);
}

/**
 * Generate raw PCM 16-bit Mono Buffer (Universal for React Native, Node.js, File export)
 */
export function generatePCM(spec: SoundSpec, options: PlayOptions = {}, sampleRate = 44100): Int16Array {
  const baseVolume = (spec.volume ?? 0.25) * (options.volume ?? 1.0);
  const pitch = (options.pitch ?? 1.0) * Math.pow(2, (options.detune ?? 0) / 1200);
  const baseFreq = spec.frequency * pitch;
  const attack = spec.attack ?? 0.005;
  const decay = spec.decay ?? 0.15;
  const release = spec.release ?? 0.05;
  if (!Number.isInteger(sampleRate) || sampleRate <= 0 || sampleRate > 0x7fffffff) {
    throw new RangeError('sampleRate must be a positive integer fitting the PCM16 WAV byte rate.');
  }
  for (const [name, value] of Object.entries({ attack, decay, release })) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`${name} must be a finite non-negative duration.`);
    }
  }
  const duration = attack + decay + release;

  const totalSamples = Math.floor(sampleRate * duration);
  // Practical per-render SFX budget: <= 2 MB PCM16 (about 22.7 s at 44.1 kHz).
  // Also bounds synchronous synthesis work and the subsequent WAV/WebAudio copies.
  if (!Number.isSafeInteger(totalSamples) || totalSamples < 0 || totalSamples > 1_000_000) {
    throw new RangeError('Sound render must fit within 1,000,000 samples.');
  }
  // Validate even inactive fields: NaN/Infinity must not silently become PCM silence.
  const inputs = {
    frequency: spec.frequency, frequencyEnd: spec.frequencyEnd ?? spec.frequency,
    sustain: spec.sustain ?? 0, volume: spec.volume ?? 0.25,
    noiseFilterCutoff: spec.noiseFilterCutoff ?? baseFreq,
    jumpTime: spec.frequencyJump?.time ?? 0, jumpFrequency: spec.frequencyJump?.to ?? spec.frequency,
    optionVolume: options.volume ?? 1, optionPitch: options.pitch ?? 1, detune: options.detune ?? 0
  };
  for (const [name, value] of Object.entries(inputs)) {
    if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
  }
  const endFreq = inputs.frequencyEnd * pitch;
  const jumpFreq = inputs.jumpFrequency * pitch;
  const maxFreq = Math.max(Math.abs(baseFreq), Math.abs(endFreq), Math.abs(jumpFreq));
  // Bound intermediate arithmetic, not just the inputs (including accumulated phase).
  const derived = [baseVolume, pitch, baseFreq, endFreq, jumpFreq, endFreq - baseFreq,
    2 * Math.PI * maxFreq * Math.max(1, totalSamples),
    baseVolume * 32767 * Math.max(1, Math.abs(inputs.sustain))];
  if (!derived.every(Number.isFinite)) {
    throw new RangeError('Sound render arithmetic must remain finite.');
  }
  const buffer = new Int16Array(totalSamples);

  let currentFreq = baseFreq;
  let phase = 0;
  let filteredNoise = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;

    // Pitch handling
    if (spec.frequencyJump && t >= spec.frequencyJump.time) {
      currentFreq = spec.frequencyJump.to * pitch;
    } else if (spec.frequencyEnd != null) {
      const progress = t / duration;
      currentFreq = baseFreq + (spec.frequencyEnd * pitch - baseFreq) * progress;
    }

    // Envelope
    let env = 0;
    if (t < attack) {
      env = t / attack;
    } else if ((spec.sustain ?? 0) > 0) {
      const sustain = spec.sustain!;
      env = t < attack + decay
        ? 1 - (1 - sustain) * ((t - attack) / decay)
        : sustain * Math.max(0, Math.min(1, 1 - (t - attack - decay) / release));
    } else {
      env = Math.max(0, 1.0 - (t - attack) / (decay + release));
    }

    // Sample synthesis
    phase += (2 * Math.PI * currentFreq) / sampleRate;
    let sample = 0;

    switch (spec.waveform) {
      case 'sine':
        sample = Math.sin(phase);
        break;
      case 'square':
        sample = Math.sin(phase) >= 0 ? 1 : -1;
        break;
      case 'sawtooth':
        sample = 2 * (phase / (2 * Math.PI) - Math.floor(phase / (2 * Math.PI) + 0.5));
        break;
      case 'triangle':
        sample = 2 * Math.abs(2 * (phase / (2 * Math.PI) - Math.floor(phase / (2 * Math.PI) + 0.5))) - 1;
        break;
      case 'noise': {
        // Shared one-pole low-pass, exponentially sweeping to 10% cutoff.
        const cutoff = Math.min(sampleRate / 2, Math.max(20, (spec.noiseFilterCutoff ?? baseFreq) * Math.pow(0.1, t / duration)));
        const alpha = 1 - Math.exp(-2 * Math.PI * cutoff / sampleRate);
        filteredNoise += alpha * (Math.random() * 2 - 1 - filteredNoise);
        sample = filteredNoise;
        break;
      }
    }

    buffer[i] = Math.floor(sample * env * baseVolume * 32767);
  }

  return buffer;
}
