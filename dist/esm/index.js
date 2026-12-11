import { PRESETS } from './presets/index.js';
import { playWebAudio, generatePCM, getAudioContext } from './core/synth.js';
import { encodeWAV, createWAVBlob } from './core/wav.js';
import { toDataURI, uint8ArrayToBase64 } from './core/base64.js';
export * from './types.js';
export * from './presets/index.js';
export { playWebAudio, generatePCM, getAudioContext, encodeWAV, createWAVBlob, toDataURI, uint8ArrayToBase64 };
function resolveSpec(nameOrSpec) {
    if (typeof nameOrSpec === 'string') {
        const found = PRESETS[nameOrSpec.toLowerCase()];
        if (!found) {
            throw new Error(`[micro-sfx] Preset '${nameOrSpec}' not found. Available: ${Object.keys(PRESETS).join(', ')}`);
        }
        return found;
    }
    return nameOrSpec;
}
export const sfx = {
    play(nameOrSpec, options) {
        const spec = resolveSpec(nameOrSpec);
        playWebAudio(spec, options);
    },
    // Retro & Action
    coin(options) { playWebAudio(PRESETS.coin, options); },
    laser(options) { playWebAudio(PRESETS.laser, options); },
    jump(options) { playWebAudio(PRESETS.jump, options); },
    explosion(options) { playWebAudio(PRESETS.explosion, options); },
    hit(options) { playWebAudio(PRESETS.hit, options); },
    powerup(options) { playWebAudio(PRESETS.powerup, options); },
    // Combat & Sci-Fi Expansions
    shield(options) { playWebAudio(PRESETS.shield, options); },
    missile(options) { playWebAudio(PRESETS.missile, options); },
    zap(options) { playWebAudio(PRESETS.zap, options); },
    phaser(options) { playWebAudio(PRESETS.phaser, options); },
    thruster(options) { playWebAudio(PRESETS.thruster, options); },
    alarm(options) { playWebAudio(PRESETS.alarm, options); },
    // UI & Interaction
    click(options) { playWebAudio(PRESETS.click, options); },
    select(options) { playWebAudio(PRESETS.select, options); },
    blip(options) { playWebAudio(PRESETS.blip, options); },
    tap(options) { playWebAudio(PRESETS.tap, options); },
    toggle(options) { playWebAudio(PRESETS.toggle, options); },
    // System & Feedback
    success(options) { playWebAudio(PRESETS.success, options); },
    error(options) { playWebAudio(PRESETS.error, options); },
    notification(options) { playWebAudio(PRESETS.notification, options); },
    badge(options) { playWebAudio(PRESETS.badge, options); },
    warp(options) { playWebAudio(PRESETS.warp, options); },
    heal(options) { playWebAudio(PRESETS.heal, options); },
    critical(options) { playWebAudio(PRESETS.critical, options); },
    teleport(options) { playWebAudio(PRESETS.teleport, options); },
    // Daily Drop #4
    inventoryOpen(options) { playWebAudio(PRESETS['inventory-open'], options); },
    lowAmmo(options) { playWebAudio(PRESETS['low-ammo'], options); },
    levelup(options) { playWebAudio(PRESETS.levelup, options); },
    // Raw Data Buffers
    generatePCM(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return generatePCM(spec, options, sampleRate);
    },
    encodeWAV(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        const pcm = generatePCM(spec, options, sampleRate);
        return encodeWAV(pcm, sampleRate);
    },
    createWAVBlob(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return createWAVBlob(spec, options, sampleRate);
    },
    toDataURI(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return toDataURI(spec, options, sampleRate);
    }
};
export default sfx;
