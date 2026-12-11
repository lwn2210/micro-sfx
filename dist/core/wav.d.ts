import { SoundSpec, PlayOptions } from '../types.js';
/**
 * Encodes a 16-bit Mono PCM buffer into a standard RIFF WAV container.
 * Works seamlessly in both Node.js (Buffer/Uint8Array) and Browser (Blob / Uint8Array).
 */
export declare function encodeWAV(samples: Int16Array, sampleRate?: number): Uint8Array;
/**
 * Creates a downloadable WAV Blob for browser environments
 */
export declare function createWAVBlob(spec: SoundSpec, options?: PlayOptions, sampleRate?: number): Blob;
