import { SoundSpec, PlayOptions } from '../types';
export declare function getAudioContext(): AudioContext;
/**
 * Play a procedural sound specification using WebAudio API
 */
export declare function playWebAudio(spec: SoundSpec, options?: PlayOptions): void;
/**
 * Generate raw PCM 16-bit Mono Buffer (Universal for React Native, Node.js, File export)
 */
export declare function generatePCM(spec: SoundSpec, options?: PlayOptions, sampleRate?: number): Int16Array;
