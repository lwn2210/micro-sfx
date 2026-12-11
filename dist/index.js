"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sfx = exports.uint8ArrayToBase64 = exports.toDataURI = exports.createWAVBlob = exports.encodeWAV = exports.getAudioContext = exports.generatePCM = exports.playWebAudio = void 0;
const index_js_1 = require("./presets/index.js");
const synth_js_1 = require("./core/synth.js");
Object.defineProperty(exports, "playWebAudio", { enumerable: true, get: function () { return synth_js_1.playWebAudio; } });
Object.defineProperty(exports, "generatePCM", { enumerable: true, get: function () { return synth_js_1.generatePCM; } });
Object.defineProperty(exports, "getAudioContext", { enumerable: true, get: function () { return synth_js_1.getAudioContext; } });
const wav_js_1 = require("./core/wav.js");
Object.defineProperty(exports, "encodeWAV", { enumerable: true, get: function () { return wav_js_1.encodeWAV; } });
Object.defineProperty(exports, "createWAVBlob", { enumerable: true, get: function () { return wav_js_1.createWAVBlob; } });
const base64_js_1 = require("./core/base64.js");
Object.defineProperty(exports, "toDataURI", { enumerable: true, get: function () { return base64_js_1.toDataURI; } });
Object.defineProperty(exports, "uint8ArrayToBase64", { enumerable: true, get: function () { return base64_js_1.uint8ArrayToBase64; } });
__exportStar(require("./types.js"), exports);
__exportStar(require("./presets/index.js"), exports);
function resolveSpec(nameOrSpec) {
    if (typeof nameOrSpec === 'string') {
        const found = index_js_1.PRESETS[nameOrSpec.toLowerCase()];
        if (!found) {
            throw new Error(`[micro-sfx] Preset '${nameOrSpec}' not found. Available: ${Object.keys(index_js_1.PRESETS).join(', ')}`);
        }
        return found;
    }
    return nameOrSpec;
}
exports.sfx = {
    play(nameOrSpec, options) {
        const spec = resolveSpec(nameOrSpec);
        (0, synth_js_1.playWebAudio)(spec, options);
    },
    // Retro & Action
    coin(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.coin, options); },
    laser(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.laser, options); },
    jump(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.jump, options); },
    explosion(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.explosion, options); },
    hit(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.hit, options); },
    powerup(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.powerup, options); },
    // Combat & Sci-Fi Expansions
    shield(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.shield, options); },
    missile(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.missile, options); },
    zap(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.zap, options); },
    phaser(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.phaser, options); },
    thruster(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.thruster, options); },
    alarm(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.alarm, options); },
    // UI & Interaction
    click(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.click, options); },
    select(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.select, options); },
    blip(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.blip, options); },
    tap(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.tap, options); },
    toggle(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.toggle, options); },
    // System & Feedback
    success(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.success, options); },
    error(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.error, options); },
    notification(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.notification, options); },
    badge(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.badge, options); },
    warp(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.warp, options); },
    heal(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.heal, options); },
    critical(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.critical, options); },
    teleport(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.teleport, options); },
    // Daily Drop #4
    inventoryOpen(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS['inventory-open'], options); },
    lowAmmo(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS['low-ammo'], options); },
    levelup(options) { (0, synth_js_1.playWebAudio)(index_js_1.PRESETS.levelup, options); },
    // Raw Data Buffers
    generatePCM(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return (0, synth_js_1.generatePCM)(spec, options, sampleRate);
    },
    encodeWAV(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        const pcm = (0, synth_js_1.generatePCM)(spec, options, sampleRate);
        return (0, wav_js_1.encodeWAV)(pcm, sampleRate);
    },
    createWAVBlob(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return (0, wav_js_1.createWAVBlob)(spec, options, sampleRate);
    },
    toDataURI(nameOrSpec, options, sampleRate = 44100) {
        const spec = resolveSpec(nameOrSpec);
        return (0, base64_js_1.toDataURI)(spec, options, sampleRate);
    }
};
exports.default = exports.sfx;
