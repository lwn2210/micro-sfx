import { SoundSpec, PlayOptions } from '../types.js';
/**
 * Converts a Uint8Array into a Base64 string.
 * Works seamlessly across Node.js, Modern Browsers, and React Native (Hermes/JSC).
 */
export declare function uint8ArrayToBase64(bytes: Uint8Array): string;
/**
 * Returns a data:audio/wav;base64,... URI.
 * Enables zero-asset, instant sound playback in React Native (expo-av, react-native-sound).
 */
export declare function toDataURI(spec: SoundSpec, options?: PlayOptions, sampleRate?: number): string;
