// Web Audio engine powered by the game's real .wav files in src/audio/,
// with lightweight procedural fallback (and Ping chime) when needed.
// Vite bundles imported .wav URLs cleanly for both dev and production builds.

import crateSealLockUrl from '../audio/dungeon_crate_seal_lock.wav';
import crateSlideUrl from '../audio/dungeon_crate_slide.wav';
import exitGateOpenUrl from '../audio/dungeon_exit_gate_open.wav';
import keyPickupUrl from '../audio/dungeon_key_pickup.wav';
import levelClearUrl from '../audio/dungeon_level_clear_fanfare.wav';
import lobbyJoinedUrl from '../audio/dungeon_lobby_player_joined.wav';
import platePressUrl from '../audio/dungeon_plate_press_1of4.wav';
import plateReleaseUrl from '../audio/dungeon_plate_release.wav';
import resetChamberUrl from '../audio/dungeon_reset_chamber.wav';
import stoneFootstepUrl from '../audio/dungeon_stone_footstep.wav';
import switchPlayerUrl from '../audio/dungeon_switch_p1.wav';
import symbolCorrectUrl from '../audio/dungeon_symbol_correct.wav';
import trapTriggerUrl from '../audio/dungeon_trap_trigger.wav';
import uiClickUrl from '../audio/dungeon_ui_click.wav';

const SOUND_URLS = {
  crateSealLock: crateSealLockUrl,
  crateSlide: crateSlideUrl,
  exitGateOpen: exitGateOpenUrl,
  keyPickup: keyPickupUrl,
  levelClear: levelClearUrl,
  lobbyJoined: lobbyJoinedUrl,
  platePress: platePressUrl,
  plateRelease: plateReleaseUrl,
  resetChamber: resetChamberUrl,
  stoneFootstep: stoneFootstepUrl,
  switchPlayer: switchPlayerUrl,
  symbolCorrect: symbolCorrectUrl,
  trapTrigger: trapTriggerUrl,
  uiClick: uiClickUrl
};

const STORAGE_KEY = 'dungeon_escape_muted';

export function createSoundEngine() {
  let ctx = null;
  let masterGain = null;
  let volume = 0.85;
  let muted = false;
  let loadingStarted = false;
  const buffers = new Map();
  const lastPlayedAt = new Map();

  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : volume;
      masterGain.connect(ctx.destination);
    }
    if (!muted && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!loadingStarted) {
      loadingStarted = true;
      preloadAll();
    }
    return ctx;
  }

  function syncMasterGain() {
    if (masterGain) {
      masterGain.gain.value = muted ? 0 : volume;
    }
  }

  function setVolume(next) {
    volume = Math.max(0, Math.min(1, Number(next) || 0));
    syncMasterGain();
    return volume;
  }

  function getVolume() {
    return volume;
  }

  async function loadSound(name, url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const arrayBuf = await res.arrayBuffer();
      if (!ctx) return;
      const decoded = await ctx.decodeAudioData(arrayBuf);
      buffers.set(name, decoded);
    } catch {
      // Keep running silently if a single audio file fails to decode
    }
  }

  function preloadAll() {
    Object.entries(SOUND_URLS).forEach(([name, url]) => {
      loadSound(name, url);
    });
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(next) {
    muted = Boolean(next);
    syncMasterGain();
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function canPlay(key, cooldownMs) {
    if (cooldownMs <= 0) return true;
    const now = performance.now();
    const prev = lastPlayedAt.get(key) ?? 0;
    if (now - prev < cooldownMs) return false;
    lastPlayedAt.set(key, now);
    return true;
  }

  function playBuffer(name, { gain = 0.7, rate = 1.0, jitterRate = 0, cooldownMs = 0 } = {}) {
    if (muted) return false;
    if (!canPlay(name, cooldownMs)) return false;

    const c = ensureContext();
    if (!c) return false;
    const buffer = buffers.get(name);
    if (!buffer) return false;

    const src = c.createBufferSource();
    src.buffer = buffer;
    const finalRate = jitterRate > 0 ? rate + (Math.random() - 0.5) * 2 * jitterRate : rate;
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, finalRate));

    const amp = c.createGain();
    amp.gain.value = gain;

    src.connect(amp);
    amp.connect(masterGain ?? c.destination);
    src.start(0);
    return true;
  }

  // Tiny synth tone used only for Ping (no ping .wav) or before a .wav finishes decoding
  function playTone({ freq, endFreq = null, type = 'triangle', duration = 0.16, gain = 0.1, delay = 0 }) {
    if (muted) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;

    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(masterGain ?? c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // --- Game Sound Triggers ---

  function playPlate(active, activeCount = 1, totalCount = 2) {
    if (active) {
      const progress = totalCount > 1 ? (Math.max(1, activeCount) - 1) / (totalCount - 1) : 0;
      const rate = 0.96 + progress * 0.24;
      if (!playBuffer('platePress', { gain: 0.65, rate, cooldownMs: 70 })) {
        playTone({ freq: 260 + progress * 110, endFreq: 390 + progress * 130, duration: 0.14 });
      }
    } else {
      if (!playBuffer('plateRelease', { gain: 0.55, cooldownMs: 70 })) {
        playTone({ freq: 230, endFreq: 155, duration: 0.1 });
      }
    }
  }

  function playCrateLock() {
    if (!playBuffer('crateSealLock', { gain: 0.72, cooldownMs: 120 })) {
      playTone({ freq: 340, endFreq: 480, duration: 0.18 });
    }
  }

  function playCrateBump() {
    playBuffer('crateSlide', { gain: 0.34, rate: 1.0, jitterRate: 0.08, cooldownMs: 420 });
  }

  function playFootstep() {
    playBuffer('stoneFootstep', { gain: 0.18, rate: 1.0, jitterRate: 0.1, cooldownMs: 290 });
  }

  function playSwitchPlayer() {
    if (!playBuffer('switchPlayer', { gain: 0.52, cooldownMs: 90 })) {
      playTone({ freq: 440, endFreq: 540, duration: 0.1, gain: 0.08 });
    }
  }

  function playReset() {
    if (!playBuffer('resetChamber', { gain: 0.58, cooldownMs: 200 })) {
      playTone({ freq: 280, endFreq: 160, duration: 0.2 });
    }
  }

  function playLobbyJoin() {
    if (!playBuffer('lobbyJoined', { gain: 0.62, cooldownMs: 120 })) {
      playTone({ freq: 440, type: 'sine', duration: 0.18, gain: 0.09 });
      playTone({ freq: 587.33, type: 'sine', duration: 0.22, gain: 0.09, delay: 0.08 });
    }
  }

  function playUiClick() {
    playBuffer('uiClick', { gain: 0.42, cooldownMs: 45 });
  }

  function playRune(step, total = 4) {
    const progress = total > 1 ? (Math.max(1, step) - 1) / (total - 1) : 0;
    const rate = 0.94 + progress * 0.28;
    if (!playBuffer('symbolCorrect', { gain: 0.68, rate, cooldownMs: 80 })) {
      playTone({ freq: 330 + progress * 240, type: 'sine', duration: 0.25 });
    }
  }

  function playRuneFail() {
    if (!playBuffer('trapTrigger', { gain: 0.62, cooldownMs: 140 })) {
      playTone({ freq: 185, endFreq: 115, type: 'sawtooth', duration: 0.24 });
    }
  }

  function playGateOpen() {
    if (!playBuffer('exitGateOpen', { gain: 0.82, cooldownMs: 250 })) {
      playTone({ freq: 92, endFreq: 64, type: 'sawtooth', duration: 0.5 });
    }
  }

  function playInnerGateOpen() {
    if (!playBuffer('exitGateOpen', { gain: 0.62, rate: 1.24, cooldownMs: 200 })) {
      playTone({ freq: 523.25, type: 'sine', duration: 0.26 });
    }
  }

  function playPickup() {
    if (!playBuffer('keyPickup', { gain: 0.76, cooldownMs: 140 })) {
      playTone({ freq: 523.25, duration: 0.18 });
      playTone({ freq: 783.99, duration: 0.28, delay: 0.1 });
    }
  }

  function playClue() {
    if (!playBuffer('symbolCorrect', { gain: 0.52, rate: 1.08, cooldownMs: 120 })) {
      playTone({ freq: 392.0, type: 'sine', duration: 0.24 });
    }
  }

  function playPing() {
    playTone({ freq: 880, endFreq: 1174, type: 'sine', duration: 0.15, gain: 0.085 });
    playTone({ freq: 1174, type: 'sine', duration: 0.22, gain: 0.055, delay: 0.09 });
  }

  function playClear() {
    if (!playBuffer('levelClear', { gain: 0.84, cooldownMs: 400 })) {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        playTone({ freq, duration: 0.4, delay: i * 0.1 });
      });
    }
  }

  return {
    unlock,
    isMuted,
    setMuted,
    toggleMute,
    setVolume,
    getVolume,
    playPlate,
    playCrateLock,
    playCrateBump,
    playFootstep,
    playSwitchPlayer,
    playReset,
    playLobbyJoin,
    playUiClick,
    playRune,
    playRuneFail,
    playGateOpen,
    playInnerGateOpen,
    playPickup,
    playClue,
    playPing,
    playClear
  };
}
