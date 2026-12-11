export type WaveformType = 'sine' | 'square' | 'sawtooth' | 'triangle' | 'noise';
export interface SoundSpec {
    name?: string;
    waveform: WaveformType;
    frequency: number;
    frequencyEnd?: number;
    frequencyJump?: {
        time: number;
        to: number;
    };
    attack?: number;
    decay?: number;
    sustain?: number;
    release?: number;
    volume?: number;
    noiseFilterCutoff?: number;
}
export interface PlayOptions {
    volume?: number;
    pitch?: number;
    detune?: number;
}
