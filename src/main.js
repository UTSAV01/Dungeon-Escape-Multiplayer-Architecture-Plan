import * as THREE from 'three';
import './style.css';
import { LEVELS, ITEM_DEFS } from './game/levels.js';
import { buildLevelWorld, buildHomeShowcaseStage, disposeGroup } from './game/world.js';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  PLAYER_JUMP_VEL,
  INTERACT_RADIUS,
  getLevelBounds,
  getSupportHeight,
  getTrapPhase,
  getPendulumAxeAngle,
  isColliderActive,
  isPlayerHitByTrap,
  isPlayerHitByAxe,
  isPlayerOnPressureTrap,
  isPlayerInExit,
  isPlateTriggered,
  rayHitColliderDist,
  stepPlayerVertical
} from './game/collision.js';
import {
  createAdventurerMesh,
  lerpAngle,
  resolveCircleBox,
  resolvePartnerSeparation,
  pushCrateAndResolve
} from './game/player.js';
import { createSoundEngine } from './game/audio.js';
import { createEffectsManager } from './game/effects.js';
import {
  ARCHETYPES,
  BODY_TYPES,
  EYE_COLORS,
  GENDERS,
  SKIN_TONES,
  HAIR_STYLES,
  HAIR_COLORS,
  HEADWEAR_STYLES,
  OUTFIT_COLORS,
  appearanceKey,
  randomAppearance,
  sanitizeAppearance,
  sanitizeName
} from './game/character.js';
import {
  ACHIEVEMENTS,
  bumpDailyMetric,
  evaluateAchievements,
  getDailyQuest,
  getLevelFromXp,
  loadSave,
  persistSave,
  purchaseWardrobeItem
} from './game/profile.js';
import { loadSettings, persistSettings } from './game/settings.js';
import { renderMinimap } from './ui/minimap.js';
import { createSocketClient } from './network/socketClient.js';
import { createVoiceClient } from './network/voiceClient.js';

// =========================================================
// 1. RENDERER, SCENE, LIGHTING, AUDIO & EFFECTS
// =========================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x141b2d);
scene.fog = new THREE.Fog(0x141b2d, 16, 44);

const camera = new THREE.PerspectiveCamera(
  58,
  window.innerWidth / window.innerHeight,
  0.1,
  95
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x8bb8ff, 0x2c2433, 1.1));

const keyLight = new THREE.DirectionalLight(0xcbe0ff, 1.15);
keyLight.position.set(10, 20, 12);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 52;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

// Dynamic warm aura light following active explorer once party acquires Sun Lantern
const lanternLight = new THREE.PointLight(0xffbe55, 0, 11, 2);
scene.add(lanternLight);

// Soft front fill light + cool teal rim backlight for the Home Screen Hero Pedestal
const previewLight = new THREE.PointLight(0xfff4e0, 0, 12, 1.4);
scene.add(previewLight);
const rimLight = new THREE.PointLight(0x5eead4, 0, 12, 1.5);
scene.add(rimLight);

const sound = createSoundEngine();
const effects = createEffectsManager(scene);

// Floating floor compass arrow guiding active explorer to next objective
const compassGroup = new THREE.Group();
const compassCone = new THREE.Mesh(
  new THREE.ConeGeometry(0.22, 0.56, 4),
  new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.9 })
);
compassCone.rotation.x = Math.PI / 2;
compassGroup.add(compassCone);
compassGroup.visible = false;
scene.add(compassGroup);

// =========================================================
// 2. DOM REFERENCES (GAME HUD + HOME HUB + TOUCH)
// =========================================================
const hudEl = document.getElementById('hud');
const controlsBarEl = document.getElementById('controls-bar');
const stageBadgeEl = document.getElementById('stage-badge');
const levelTitleEl = document.getElementById('level-title');
const levelHintEl = document.getElementById('level-hint');
const activePlayerEl = document.getElementById('active-player');
const roomStatusEl = document.getElementById('room-status');
const timerStatusEl = document.getElementById('timer-status');
const plateStatusEl = document.getElementById('plate-status');
const runeStatusEl = document.getElementById('rune-status');
const exitStatusEl = document.getElementById('exit-status');
const journalBtn = document.getElementById('journal-btn');
const guideBtn = document.getElementById('guide-btn');
const mapBtn = document.getElementById('map-btn');
const camResetBtn = document.getElementById('cam-reset-btn');
const pauseBtn = document.getElementById('pause-btn');
const muteBtn = document.getElementById('mute-btn');
const menuBtn = document.getElementById('menu-btn');
const switchHintEl = document.getElementById('switch-hint');
const levelBtns = document.querySelectorAll('.lvl-btn[data-level]');

const minimapWrapEl = document.getElementById('minimap-wrap');
const minimapCanvas = document.getElementById('minimap');
const signalBarEl = document.getElementById('signal-bar');
const signalBtns = document.querySelectorAll('.sig-btn');

const pauseOverlayEl = document.getElementById('pause-overlay');
const pauseResumeBtn = document.getElementById('pause-resume-btn');
const pauseSettingsBtn = document.getElementById('pause-settings-btn');
const pauseJournalBtn = document.getElementById('pause-journal-btn');
const pauseFullscreenBtn = document.getElementById('pause-fullscreen-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseHomeBtn = document.getElementById('pause-home-btn');

const settingsOverlayEl = document.getElementById('settings-overlay');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const setVolumeInput = document.getElementById('set-volume');
const setVolumeValEl = document.getElementById('set-volume-val');
const setSensInput = document.getElementById('set-sens');
const setSensValEl = document.getElementById('set-sens-val');
const setJoyInput = document.getElementById('set-joy');
const setJoyValEl = document.getElementById('set-joy-val');
const gfxHighBtn = document.getElementById('gfx-high-btn');
const gfxLowBtn = document.getElementById('gfx-low-btn');
const setInvertInput = document.getElementById('set-invert');
const setHapticsInput = document.getElementById('set-haptics');
const homeSettingsBtn = document.getElementById('home-settings-btn');
const copyInviteBtn = document.getElementById('copy-invite-btn');
const optArchetypeEl = document.getElementById('opt-archetype');

const toastBoxEl = document.getElementById('toast-box');
const tutorialBannerEl = document.getElementById('tutorial-banner');
const tutorialStepBadgeEl = document.getElementById('tutorial-step-badge');
const tutorialStepTextEl = document.getElementById('tutorial-step-text');
const interactPromptEl = document.getElementById('interact-prompt');
const interactTextEl = document.getElementById('interact-text');

const npcOverlayEl = document.getElementById('npc-overlay');
const npcTitleEl = document.getElementById('npc-title');
const npcDialogueEl = document.getElementById('npc-dialogue');
const npcShardsEl = document.getElementById('npc-shards');
const npcForgeBtn = document.getElementById('npc-forge-btn');
const npcCloseBtn = document.getElementById('npc-close-btn');

const riddleOverlayEl = document.getElementById('riddle-overlay');
const riddleTitleEl = document.getElementById('riddle-title');
const riddleQuestionEl = document.getElementById('riddle-question');
const riddleOptionsEl = document.getElementById('riddle-options');
const riddleFeedbackEl = document.getElementById('riddle-feedback');
const riddleCloseBtn = document.getElementById('riddle-close-btn');

const memoryOverlayEl = document.getElementById('memory-overlay');
const memoryTitleEl = document.getElementById('memory-title');
const memoryStatusEl = document.getElementById('memory-status');
const memoryFeedbackEl = document.getElementById('memory-feedback');
const patternLinesSvg = document.getElementById('pattern-lines');
const patternGridEl = document.getElementById('pattern-grid');
const memoryReplayBtn = document.getElementById('memory-replay-btn');
const memoryClearBtn = document.getElementById('memory-clear-btn');
const memoryCloseBtn = document.getElementById('memory-close-btn');

const touchControlsEl = document.getElementById('touch-controls');
const joyZoneEl = document.getElementById('joy-zone');
const joyKnobEl = document.getElementById('joy-knob');
const touchJumpBtn = document.getElementById('touch-jump-btn');
const touchInteractBtn = document.getElementById('touch-interact-btn');
const touchPingBtn = document.getElementById('touch-ping-btn');
const touchSignalBtn = document.getElementById('touch-signal-btn');
const touchMicBtn = document.getElementById('touch-mic-btn');
const touchJournalBtn = document.getElementById('touch-journal-btn');
const touchSwitchBtn = document.getElementById('touch-switch-btn');
const touchResetBtn = document.getElementById('touch-reset-btn');
const touchCamBtn = document.getElementById('touch-cam-btn');
const rotateHintEl = document.getElementById('rotate-hint');
const dismissRotateBtn = document.getElementById('dismiss-rotate-btn');

const journalOverlayEl = document.getElementById('journal-overlay');
const journalItemsEl = document.getElementById('journal-items');
const journalCluesEl = document.getElementById('journal-clues');
const closeJournalBtn = document.getElementById('close-journal-btn');
const newRunBtn = document.getElementById('new-run-btn');

const clearOverlayEl = document.getElementById('clear-overlay');
const clearTitleEl = document.getElementById('clear-title');
const clearDescEl = document.getElementById('clear-desc');
const clearStatsEl = document.getElementById('clear-stats');
const nextBtn = document.getElementById('next-btn');
const resetBtn = document.getElementById('reset-btn');
const clearHomeBtn = document.getElementById('clear-home-btn');

// Home Screen Hub
const homeOverlayEl = document.getElementById('home-overlay');
const homeGoldEl = document.getElementById('home-gold');
const homeLevelEl = document.getElementById('home-level');
const homeMuteBtn = document.getElementById('home-mute-btn');
const heroStageNameEl = document.getElementById('hero-stage-name');
const heroStageSubEl = document.getElementById('hero-stage-sub');
const faceFrontBtn = document.getElementById('face-front-btn');
const navTabs = document.querySelectorAll('.nav-tab');
const hubTabs = {
  play: document.getElementById('tab-play'),
  wardrobe: document.getElementById('tab-wardrobe'),
  achievements: document.getElementById('tab-achievements'),
  records: document.getElementById('tab-records')
};

const profileDotEl = document.getElementById('profile-dot');
const profileNameEl = document.getElementById('profile-name');
const homeXpLabelEl = document.getElementById('home-xp-label');
const homeAchLabelEl = document.getElementById('home-ach-label');
const homeXpBarEl = document.getElementById('home-xp-bar');
const dailyRewardEl = document.getElementById('daily-reward');
const dailyTitleEl = document.getElementById('daily-title');
const dailyBarEl = document.getElementById('daily-bar');
const dailyProgressTextEl = document.getElementById('daily-progress-text');
const openWardrobeQuickBtn = document.getElementById('open-wardrobe-quick-btn');

const lobbyEntryEl = document.getElementById('lobby-entry');
const lobbyWaitingEl = document.getElementById('lobby-waiting');
const lobbyCodeEl = document.getElementById('lobby-code');
const lobbyRosterEl = document.getElementById('lobby-roster');
const lobbyVoiceBtn = document.getElementById('lobby-voice-btn');
const lobbyMuteBtn = document.getElementById('lobby-mute-btn');
const lobbyVoiceStatusEl = document.getElementById('lobby-voice-status');
const lobbyVoiceErrorEl = document.getElementById('lobby-voice-error');
const voiceBarEl = document.getElementById('voice-bar');
const voiceJoinBtn = document.getElementById('voice-join-btn');
const voiceMuteBtn = document.getElementById('voice-mute-btn');
const voicePeersEl = document.getElementById('voice-peers');
const voiceHintEl = document.getElementById('voice-hint');
const waitingStatusEl = document.getElementById('waiting-status');
const lobbyErrorEl = document.getElementById('lobby-error');
const joinCodeInput = document.getElementById('join-code-input');
const createRoomBtn = document.getElementById('create-room-btn');
const joinRoomBtn = document.getElementById('join-room-btn');
const copyCodeBtn = document.getElementById('copy-code-btn');
const startGameBtn = document.getElementById('start-game-btn');
const waitingCustomizeBtn = document.getElementById('waiting-customize-btn');
const leaveRoomBtn = document.getElementById('leave-room-btn');
const soloBtn = document.getElementById('solo-btn');
const sizeBtns = document.querySelectorAll('.size-btn');

const customNameInput = document.getElementById('custom-name-input');
const randomLookBtn = document.getElementById('random-look-btn');
const wardrobeMsgEl = document.getElementById('wardrobe-msg');
const optBodyEl = document.getElementById('opt-body');
const optGenderEl = document.getElementById('opt-gender');
const optSkinEl = document.getElementById('opt-skin');
const optEyesEl = document.getElementById('opt-eyes');
const optHairEl = document.getElementById('opt-hair');
const optHairColorEl = document.getElementById('opt-hair-color');
const optHeadwearEl = document.getElementById('opt-headwear');
const optOutfitEl = document.getElementById('opt-outfit');

const achCountPillEl = document.getElementById('ach-count-pill');
const achListEl = document.getElementById('ach-list');
const recordsStatsGridEl = document.getElementById('records-stats-grid');
const recordsTimesEl = document.getElementById('records-times');
const recordsCodexEl = document.getElementById('records-codex');

// =========================================================
// 3. GAME, PROGRESSION, TOUCH & NETWORK STATE
// =========================================================
const save = loadSave();
let mode = 'menu'; // 'menu' | 'solo' | 'multi'
let activeHomeTab = 'play';
let selectedPartySize = 2;
let currentLevelIndex = 0;
let world = null;
let players = {};
let playerOrder = [];
let activePlayerId = 'p1';
let gateOpen = false;
let levelCleared = false;
let openInnerGates = new Set();
let brokenWalls = new Set();
let riddleSolved = false;
let memorySolved = false;
let npcTalked = false;
let keyForged = false;
let npcOpen = false;
let riddleOpen = false;
let memoryOpen = false;
let patternSeq = [];
let patternDragging = false;
let patternPlaying = false;
let patternDotEls = [];
let runeProgress = [];
let runeSolved = false;

function isUiBlocked() {
  return journalOpen || pauseOpen || settingsOpen || npcOpen || riddleOpen || memoryOpen;
}
let levelTime = 0;
let trapHits = 0;
let guideEnabled = true;
let mapEnabled = true;
let pauseOpen = false;
let settingsOpen = false;
let signalBarOpen = false;
const settings = loadSettings();
let lastHudKey = '';
let lastTimerText = '';

function vibrate(pattern = 18) {
  if (!settings.haptics) return;
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    // ignore unsupported browsers
  }
}

function applySettings() {
  sound.setVolume(settings.volume);
  renderer.shadowMap.enabled = settings.graphics === 'high';
  renderer.setPixelRatio(
    settings.graphics === 'low' ? 1.0 : Math.min(window.devicePixelRatio, 1.5)
  );
  keyLight.castShadow = settings.graphics === 'high';
  if (world?.motePoints) world.motePoints.visible = settings.graphics === 'high';
  joyZoneEl.style.transform = `scale(${settings.joystickScale})`;
  joyZoneEl.style.transformOrigin = 'bottom left';

  setVolumeInput.value = String(Math.round(settings.volume * 100));
  setVolumeValEl.textContent = `${Math.round(settings.volume * 100)}%`;
  setSensInput.value = String(settings.sensitivity);
  setSensValEl.textContent = `${settings.sensitivity.toFixed(1)}×`;
  setJoyInput.value = String(settings.joystickScale);
  setJoyValEl.textContent = `${Math.round(settings.joystickScale * 100)}%`;
  setInvertInput.checked = settings.invertDrag;
  setHapticsInput.checked = settings.haptics;
  gfxHighBtn.classList.toggle('active', settings.graphics === 'high');
  gfxLowBtn.classList.toggle('active', settings.graphics === 'low');
}
applySettings();

let inventory = new Set();
let discoveredClues = new Map();
let lastNoticeSeq = 0;
let toastTimer = null;
let journalOpen = false;
let lastPingAt = 0;

let myPlayerId = null;
let roomState = null;

// Dedicated uncluttered Home Screen Hero Pedestal (contains ONLY YOUR explorer!)
const showcase = buildHomeShowcaseStage(scene);
let heroPreviewMesh = null;
let heroPreviewKey = '';

const SLOT_TO_CHARACTER = {
  p1: 'pathfinder',
  p2: 'tinkerer',
  p3: 'scholar',
  p4: 'keykeeper'
};

function resolveCharacterId(slotId, explicit) {
  if (explicit) return explicit;
  return SLOT_TO_CHARACTER[slotId] ?? 'pathfinder';
}

function rebuildShowcaseHero() {
  const key = `${save.name}|${appearanceKey(save.appearance)}`;
  if (heroPreviewMesh && heroPreviewKey === key) return;
  heroPreviewKey = key;
  if (heroPreviewMesh) {
    disposeGroup(showcase.group, heroPreviewMesh.root);
  }
  const previewCharId =
    save.appearance.characterId ||
    (save.appearance.outfitColor === 'amber'
      ? 'tinkerer'
      : save.appearance.outfitColor === 'violet'
        ? 'scholar'
        : save.appearance.outfitColor === 'rose'
          ? 'keykeeper'
          : 'pathfinder');
  heroPreviewMesh = createAdventurerMesh(
    save.appearance.tunic,
    save.appearance.trim,
    null,
    save.appearance,
    previewCharId
  );
  heroPreviewMesh.root.position.set(0, showcase.heroFloorY, 0);
  heroPreviewMesh.root.rotation.y = previewRotY;
  heroPreviewMesh.ring.visible = false;
  heroPreviewMesh.shadowBlob.position.y = 0.02;
  showcase.group.add(heroPreviewMesh.root);
}

// Camera, preview & screen shake
let camYaw = Math.PI;
let camPitch = 0.2;
let camDistance = 3.2;
let shakeIntensity = 0;
let previewRotY = Math.PI;
let previewDragActive = false;
let previewLastX = 0;
let previewUserRotatedAt = 0;

// Multi-touch pointer tracking for orbit + pinch zoom
const activePointers = new Map();
let lastPinchDist = 0;

// Virtual joystick (Android / touch)
let isTouchDevice = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let joyPointerId = null;
let joyX = 0;
let joyY = 0;
let rotateDismissed = false;

function formatTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function getProfilePayload() {
  return { name: save.name, appearance: save.appearance };
}

function isOnHomeScreen() {
  return mode === 'menu' || (mode === 'multi' && !roomState?.started);
}

function updateChromeVisibility() {
  const onHome = isOnHomeScreen();
  const inMultiGame = mode === 'multi' && Boolean(roomState?.started) && !onHome;
  homeOverlayEl.classList.toggle('hidden', !onHome);
  hudEl.classList.toggle('hidden', onHome);
  controlsBarEl.classList.toggle('hidden', onHome || isTouchDevice);
  voiceBarEl.classList.toggle('hidden', !inMultiGame);
  voiceHintEl.classList.toggle('hidden', !inMultiGame);
  showcase.group.visible = onHome;
  if (world?.levelGroup) world.levelGroup.visible = !onHome;
  if (onHome) {
    rebuildShowcaseHero();
    interactPromptEl.classList.add('hidden');
    clearOverlayEl.classList.add('hidden');
  }
  updateTouchVisibility();
}

function updateTouchVisibility() {
  const showTouch =
    isTouchDevice && !isOnHomeScreen() && !journalOpen && !pauseOpen && !settingsOpen && !levelCleared;
  const inMultiGame = mode === 'multi' && Boolean(roomState?.started) && !isOnHomeScreen();
  touchControlsEl.classList.toggle('hidden', !showTouch);
  touchSwitchBtn.classList.toggle('hidden', mode !== 'solo');
  touchMicBtn.classList.toggle('hidden', !inMultiGame);
  minimapWrapEl.classList.toggle('hidden', !mapEnabled || isOnHomeScreen() || pauseOpen || settingsOpen);
  if (isOnHomeScreen() || pauseOpen || settingsOpen) {
    signalBarOpen = false;
    signalBarEl.classList.add('hidden');
  }
}

function updateMuteUi() {
  const muted = sound.isMuted();
  const label = muted ? 'Muted' : 'SFX On';
  muteBtn.textContent = label;
  homeMuteBtn.textContent = label;
  muteBtn.classList.toggle('muted', muted);
  homeMuteBtn.classList.toggle('muted', muted);
}
updateMuteUi();

guideBtn.classList.add('active');

function addShake(amount) {
  shakeIntensity = Math.min(0.45, Math.max(shakeIntensity, amount));
}

function checkRotateHint() {
  const isPortraitPhone =
    isTouchDevice && window.innerHeight > window.innerWidth && window.innerWidth < 700;
  rotateHintEl.classList.toggle('hidden', rotateDismissed || !isPortraitPhone);
}
checkRotateHint();

function showToast(text, tone = 'info') {
  if (!text) return;
  toastBoxEl.textContent = text;
  toastBoxEl.className = `tone-${tone}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBoxEl.classList.add('hidden');
  }, 4200);
}

function showLobbyError(message) {
  if (!message) {
    lobbyErrorEl.classList.add('hidden');
    lobbyErrorEl.textContent = '';
    return;
  }
  lobbyErrorEl.textContent = message;
  lobbyErrorEl.classList.remove('hidden');
}

function showWardrobeMsg(message) {
  if (!message) {
    wardrobeMsgEl.classList.add('hidden');
    wardrobeMsgEl.textContent = '';
    return;
  }
  wardrobeMsgEl.textContent = message;
  wardrobeMsgEl.classList.remove('hidden');
}

function checkAndNotifyRewards() {
  const unlocked = evaluateAchievements(save);
  persistSave(save);
  if (unlocked.length > 0) {
    const first = unlocked[0];
    sound.playPickup();
    showToast(`Achievement Unlocked: ${first.title}! (+${first.gold}g, +${first.xp} XP)`, 'item');
  }
  renderHomeHeader();
}

function recordDaily(metric, amount = 1) {
  const done = bumpDailyMetric(save, metric, amount);
  persistSave(save);
  if (done) {
    sound.playPickup();
    showToast(`Daily Quest Complete! (+${done.rewardGold}g, +${done.rewardXp} XP)`, 'success');
  }
}

// =========================================================
// 4. HOME HUB RENDERING (PLAY / WARDROBE / ACHIEVEMENTS / RECORDS)
// =========================================================
function renderHomeHeader() {
  const lvl = getLevelFromXp(save.xp);
  const pct = Math.min(100, Math.round((lvl.currentXp / lvl.nextLevelXp) * 100));
  homeGoldEl.textContent = `${save.gold}g`;
  homeLevelEl.textContent = `Lv. ${lvl.level}`;

  const hex = `#${save.appearance.tunic.toString(16).padStart(6, '0')}`;
  profileDotEl.style.background = hex;
  profileNameEl.textContent = save.name;
  customNameInput.value = save.name;
  if (heroStageNameEl) {
    heroStageNameEl.textContent = save.name;
    heroStageNameEl.style.borderColor = hex;
  }
  if (heroStageSubEl) {
    heroStageSubEl.textContent = `Level ${lvl.level} · Drag to rotate 360°`;
  }

  homeXpLabelEl.textContent = `Level ${lvl.level} · ${lvl.currentXp} / ${lvl.nextLevelXp} XP`;
  homeAchLabelEl.textContent = `Achievements: ${save.unlockedAchievements.length} / ${ACHIEVEMENTS.length}`;
  homeXpBarEl.style.width = `${pct}%`;

  const quest = getDailyQuest();
  dailyTitleEl.textContent = quest.label;
  dailyRewardEl.textContent = save.daily.claimed
    ? 'Completed!'
    : `+${quest.rewardGold}g · +${quest.rewardXp} XP`;
  const dPct = Math.min(100, Math.round((save.daily.progress / quest.target) * 100));
  dailyBarEl.style.width = `${dPct}%`;
  dailyProgressTextEl.textContent = `${save.daily.progress} / ${quest.target}`;
}

function renderAchievementsTab() {
  achCountPillEl.textContent = `${save.unlockedAchievements.length} / ${ACHIEVEMENTS.length}`;
  achListEl.innerHTML = '';
  ACHIEVEMENTS.forEach((ach) => {
    const unlocked = save.unlockedAchievements.includes(ach.id);
    const card = document.createElement('div');
    card.className = `ach-card${unlocked ? ' unlocked' : ''}`;
    card.innerHTML = `
      <div class="ach-top">
        <span class="ach-title">${unlocked ? '✓ ' : ''}${ach.title}</span>
        <span class="ach-reward">${unlocked ? 'Earned' : `+${ach.gold}g · +${ach.xp} XP`}</span>
      </div>
      <div class="ach-desc">${ach.desc}</div>
    `;
    achListEl.appendChild(card);
  });
}

function renderRecordsTab() {
  const s = save.stats;
  recordsStatsGridEl.innerHTML = `
    <div class="clear-stat-item">
      <div class="clear-stat-label">Chambers Cleared</div>
      <div class="clear-stat-val">${s.chambersCleared}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Flawless Clears</div>
      <div class="clear-stat-val flawless">${s.perfectClears}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Clues Found</div>
      <div class="clear-stat-val">${s.discoveredClueIds.length}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Total Jumps</div>
      <div class="clear-stat-val">${s.totalJumps}</div>
    </div>
  `;

  recordsTimesEl.innerHTML = '';
  LEVELS.forEach((lvl) => {
    const best = s.bestTimes[String(lvl.id)];
    const row = document.createElement('div');
    row.className = 'journal-entry';
    row.innerHTML = `
      <div class="ach-top">
        <span class="ach-title">L${lvl.id} · ${lvl.title}</span>
        <span class="ach-reward">${best !== undefined ? formatTime(best) : '--:--.-'}</span>
      </div>
    `;
    recordsTimesEl.appendChild(row);
  });

  recordsCodexEl.innerHTML = '';
  Object.values(ITEM_DEFS).forEach((def) => {
    const found = s.discoveredRelicIds.includes(def.id);
    const hex = `#${def.color.toString(16).padStart(6, '0')}`;
    const row = document.createElement('div');
    row.className = 'journal-entry';
    row.innerHTML = `
      <div class="journal-entry-title">
        <span class="roster-dot" style="background:${found ? hex : '#475569'}"></span>
        ${found ? def.name : 'Undiscovered Relic'}
      </div>
      <div class="journal-entry-text">${found ? def.description : 'Explore deeper dungeon alcoves to unlock this entry.'}</div>
    `;
    recordsCodexEl.appendChild(row);
  });
}

function renderChipGroup(el, items, selectedId, onPick, unlockedIds = null) {
  el.innerHTML = '';
  items.forEach((item) => {
    const locked = unlockedIds && item.cost > 0 && !unlockedIds.includes(item.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-btn${item.id === selectedId ? ' active' : ''}${locked ? ' locked' : ''}`;
    btn.textContent = locked ? `${item.label} · ${item.cost}g` : item.label;
    btn.addEventListener('click', () => {
      sound.playUiClick();
      onPick(item, locked);
    });
    el.appendChild(btn);
  });
}

function renderSwatchGroup(el, items, selectedId, getHex, onPick, unlockedIds = null) {
  el.innerHTML = '';
  items.forEach((item) => {
    const locked = unlockedIds && item.cost > 0 && !unlockedIds.includes(item.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = locked ? `${item.label} (${item.cost}g)` : item.label;
    btn.className = `swatch-btn${item.id === selectedId ? ' active' : ''}${locked ? ' locked' : ''}`;
    btn.style.background = `#${getHex(item).toString(16).padStart(6, '0')}`;
    btn.addEventListener('click', () => {
      sound.playUiClick();
      onPick(item, locked);
    });
    el.appendChild(btn);
  });
}

function renderWardrobeTab() {
  const a = save.appearance;
  const activeArch =
    a.characterId ||
    (a.outfitColor === 'amber'
      ? 'tinkerer'
      : a.outfitColor === 'violet'
        ? 'scholar'
        : a.outfitColor === 'rose'
          ? 'keykeeper'
          : 'pathfinder');
  renderChipGroup(optArchetypeEl, ARCHETYPES, activeArch, (item) => {
    save.appearance = sanitizeAppearance({ ...a, characterId: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderChipGroup(optBodyEl, BODY_TYPES, a.bodyType, (item) => {
    save.appearance = sanitizeAppearance({ ...a, bodyType: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderChipGroup(optGenderEl, GENDERS, a.gender, (item) => {
    save.appearance = sanitizeAppearance({ ...a, gender: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderSwatchGroup(optSkinEl, SKIN_TONES, a.skinTone, (i) => i.hex, (item) => {
    save.appearance = sanitizeAppearance({ ...a, skinTone: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderSwatchGroup(optEyesEl, EYE_COLORS, a.eyeColor, (i) => i.hex, (item) => {
    save.appearance = sanitizeAppearance({ ...a, eyeColor: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderChipGroup(optHairEl, HAIR_STYLES, a.hairStyle, (item) => {
    save.appearance = sanitizeAppearance({ ...a, hairStyle: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderSwatchGroup(optHairColorEl, HAIR_COLORS, a.hairColor, (i) => i.hex, (item) => {
    save.appearance = sanitizeAppearance({ ...a, hairColor: item.id });
    rebuildPreviewPlayer();
    renderWardrobeTab();
  });
  renderChipGroup(
    optHeadwearEl,
    HEADWEAR_STYLES,
    a.headwear,
    (item, locked) => {
      showWardrobeMsg('');
      if (locked) {
        const res = purchaseWardrobeItem(save, 'headwear', item.id);
        if (!res.ok) {
          sound.playRuneFail();
          showWardrobeMsg(res.error);
          return;
        }
        sound.playPickup();
        showToast(`Unlocked ${item.label}!`, 'item');
      }
      save.appearance = sanitizeAppearance({ ...a, headwear: item.id });
      rebuildPreviewPlayer();
      renderWardrobeTab();
      renderHomeHeader();
    },
    save.unlockedHeadwear
  );
  renderSwatchGroup(
    optOutfitEl,
    OUTFIT_COLORS,
    a.outfitColor,
    (i) => i.tunic,
    (item, locked) => {
      showWardrobeMsg('');
      if (locked) {
        const res = purchaseWardrobeItem(save, 'outfit', item.id);
        if (!res.ok) {
          sound.playRuneFail();
          showWardrobeMsg(res.error);
          return;
        }
        sound.playPickup();
        showToast(`Unlocked ${item.label} Outfit!`, 'item');
      }
      save.appearance = sanitizeAppearance({ ...a, outfitColor: item.id });
      rebuildPreviewPlayer();
      renderWardrobeTab();
      renderHomeHeader();
    },
    save.unlockedOutfits
  );
}

function setHomeTab(tabId) {
  activeHomeTab = tabId;
  navTabs.forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabId));
  Object.entries(hubTabs).forEach(([id, el]) => {
    el.classList.toggle('hidden', id !== tabId);
  });
  showWardrobeMsg('');
  renderHomeHeader();
  if (tabId === 'wardrobe') renderWardrobeTab();
  if (tabId === 'achievements') renderAchievementsTab();
  if (tabId === 'records') renderRecordsTab();
}

function rebuildPreviewPlayer() {
  persistSave(save);
  renderHomeHeader();
  rebuildShowcaseHero();
  if (isOnHomeScreen() && heroPreviewMesh) {
    effects.spawnBurst(0, 1.35, 0, save.appearance.tunic, 8);
  }
  if (mode === 'multi' && roomState) {
    socketClient.customize(getProfilePayload());
  }
}

function snapHomeCameraToHero() {
  previewRotY = Math.PI;
  previewUserRotatedAt = 0;
  if (heroPreviewMesh) heroPreviewMesh.root.rotation.y = previewRotY;
  camYaw = Math.PI;
  camPitch = 0.14;
  camDistance = 3.6;
  const isLandscape = window.innerWidth > 720;
  const tx = isLandscape ? -0.78 : 0;
  const ty = isLandscape ? 1.25 : 0.92;
  camera.position.set(
    tx,
    ty + Math.sin(camPitch) * camDistance,
    -Math.cos(camPitch) * camDistance
  );
  camera.lookAt(tx, ty, 0);
}

// =========================================================
// 5. LEVEL LOADING, JOURNAL & MULTIPLAYER SYNC
// =========================================================
function renderJournal() {
  journalItemsEl.innerHTML = '';
  if (inventory.size === 0) {
    journalItemsEl.innerHTML = '<div class="journal-empty">No relics collected yet. Explore the north alcoves!</div>';
  } else {
    inventory.forEach((id) => {
      const def = ITEM_DEFS[id] ?? { name: id, color: 0xfbbf24, description: '' };
      const hex = `#${def.color.toString(16).padStart(6, '0')}`;
      const el = document.createElement('div');
      el.className = 'journal-entry';
      el.innerHTML = `
        <div class="journal-entry-title">
          <span class="roster-dot" style="background:${hex}"></span>
          ${def.name}
        </div>
        <div class="journal-entry-text">${def.description}</div>
      `;
      journalItemsEl.appendChild(el);
    });
  }

  journalCluesEl.innerHTML = '';
  if (discoveredClues.size === 0) {
    journalCluesEl.innerHTML = '<div class="journal-empty">No tablets inspected yet. Approach a glowing tablet and press Use / F.</div>';
  } else {
    discoveredClues.forEach((cl) => {
      const hex = `#${(cl.color ?? 0x7dd3fc).toString(16).padStart(6, '0')}`;
      const el = document.createElement('div');
      el.className = 'journal-entry';
      el.innerHTML = `
        <div class="journal-entry-title">
          <span class="roster-dot" style="background:${hex}"></span>
          L${cl.levelId} · ${cl.title}
        </div>
        <div class="journal-entry-text">${cl.text}</div>
      `;
      journalCluesEl.appendChild(el);
    });
  }
}

function toggleJournal(forceState = null) {
  journalOpen = forceState !== null ? forceState : !journalOpen;
  journalOverlayEl.classList.toggle('hidden', !journalOpen);
  if (journalOpen) renderJournal();
  updateTouchVisibility();
}

function addPlayerEntity(cfg) {
  const app = sanitizeAppearance(cfg.appearance, cfg.tunic, cfg.trim);
  const displayName = sanitizeName(cfg.label, String(cfg.id || '').toUpperCase());
  const charId = resolveCharacterId(cfg.id, cfg.characterId);
  const mesh = createAdventurerMesh(app.tunic, app.trim, displayName, app, charId);
  world.levelGroup.add(mesh.root);
  const startX = cfg.x ?? 0;
  const startZ = cfg.z ?? 6;
  players[cfg.id] = {
    id: cfg.id,
    characterId: charId,
    label: displayName,
    tunic: app.tunic,
    trim: app.trim,
    appearance: app,
    appKey: appearanceKey(app),
    x: startX,
    y: cfg.y ?? 0,
    z: startZ,
    targetX: startX,
    targetY: cfg.y ?? 0,
    targetZ: startZ,
    vy: 0,
    grounded: cfg.grounded ?? true,
    invulnUntil: 0,
    rotY: cfg.rotY ?? Math.PI,
    targetRotY: cfg.rotY ?? Math.PI,
    radius: PLAYER_RADIUS,
    walkCycle: 0,
    squashY: 1,
    moving: false,
    voiceActive: Boolean(cfg.voiceActive),
    speaking: Boolean(cfg.speaking),
    mesh
  };
  if (!playerOrder.includes(cfg.id)) playerOrder.push(cfg.id);
}

function removePlayerEntity(id) {
  const p = players[id];
  if (!p) return;
  disposeGroup(world.levelGroup, p.mesh.root);
  delete players[id];
  playerOrder = playerOrder.filter((pid) => pid !== id);
}

function fitShadowCamera(bounds) {
  const pad = 3.5;
  const spanX = Math.max(Math.abs(bounds.innerMinX), Math.abs(bounds.innerMaxX)) + pad;
  const spanZ = Math.max(Math.abs(bounds.innerMinZ), Math.abs(bounds.innerMaxZ)) + pad;
  const half = Math.max(spanX, spanZ);
  keyLight.shadow.camera.left = -half;
  keyLight.shadow.camera.right = half;
  keyLight.shadow.camera.top = half;
  keyLight.shadow.camera.bottom = -half;
  keyLight.shadow.camera.updateProjectionMatrix();
}

function loadLevel(index, playerConfigs = null) {
  if (world) disposeGroup(scene, world.levelGroup);
  effects.clear();

  currentLevelIndex = index;
  const levelData = LEVELS[index];
  world = buildLevelWorld(scene, levelData);
  fitShadowCamera(world.bounds);

  players = {};
  playerOrder = [];

  const configs =
    playerConfigs ??
    levelData.players
      .slice(0, levelData.soloPlayerCount ?? levelData.players.length)
      .map((cfg, idx) =>
        idx === 0
          ? {
              ...cfg,
              label: save.name,
              tunic: save.appearance.tunic,
              trim: save.appearance.trim,
              appearance: save.appearance
            }
          : {
              ...cfg,
              appearance: sanitizeAppearance(cfg.appearance, cfg.tunic, cfg.trim)
            }
      );
  configs.forEach((cfg) => addPlayerEntity(cfg));

  if (mode === 'multi' && myPlayerId && players[myPlayerId]) activePlayerId = myPlayerId;
  else activePlayerId = playerOrder[0];

  gateOpen = false;
  levelCleared = false;
  openInnerGates = new Set();
  brokenWalls = new Set();
  riddleSolved = !levelData.riddlePuzzle;
  memorySolved = !levelData.memoryPuzzle;
  npcTalked = false;
  keyForged = false;
  npcOpen = false;
  riddleOpen = false;
  memoryOpen = false;
  npcOverlayEl.classList.add('hidden');
  riddleOverlayEl.classList.add('hidden');
  memoryOverlayEl.classList.add('hidden');
  runeProgress = [];
  runeSolved = !levelData.runeSequence;
  levelTime = 0;
  trapHits = 0;
  lastTimerText = '';
  shakeIntensity = 0;
  activePointers.clear();
  lastPinchDist = 0;
  resetJoystick();
  lastHudKey = '';

  if (isOnHomeScreen()) {
    snapHomeCameraToHero();
  } else {
    camYaw = 0;
    camPitch = 0.44;
    camDistance = 6.2;
  }

  stageBadgeEl.textContent = levelData.badge;
  levelTitleEl.textContent = levelData.title;
  levelHintEl.textContent = levelData.hint;
  clearOverlayEl.classList.add('hidden');
  levelBtns.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.level) === index);
  });

  updateHud(true);
  updateChromeVisibility();
}

function renderLobbyWaiting(state) {
  lobbyCodeEl.textContent = state.code;
  lobbyRosterEl.innerHTML = '';

  for (let i = 0; i < state.partySize; i++) {
    const p = state.players[i];
    const row = document.createElement('div');
    if (p) {
      row.className = 'roster-row';
      const hex = `#${p.tunic.toString(16).padStart(6, '0')}`;
      const tags = [];
      if (p.id === state.hostId) tags.push('Host');
      if (p.id === myPlayerId) tags.push('You');
      const voiceCls = p.speaking ? 'speaking' : p.voiceActive ? 'active' : '';
      const voiceDot = p.voiceActive
        ? `<span class="roster-voice-dot ${voiceCls}" title="${p.speaking ? 'Speaking' : 'In voice chat'}"></span>`
        : '';
      row.innerHTML = `
        <span class="roster-name">
          <span class="roster-dot" style="background:${hex}"></span>
          ${p.label}${voiceDot}
        </span>
        <span class="roster-tag">${tags.join(' · ') || 'Connected'}</span>
      `;
    } else {
      row.className = 'roster-row empty';
      row.innerHTML = `
        <span class="roster-name">Waiting for Explorer...</span>
        <span class="roster-tag">Open Slot</span>
      `;
    }
    lobbyRosterEl.appendChild(row);
  }

  const isHost = myPlayerId === state.hostId;
  startGameBtn.classList.toggle('hidden', !isHost);
  waitingStatusEl.textContent = isHost
    ? `${state.players.length} / ${state.partySize} connected. Start whenever your party is ready!`
    : `${state.players.length} / ${state.partySize} connected. Waiting for host to start...`;
}

function applyServerState(state) {
  const prevCleared = levelCleared;
  const prevGateOpen = gateOpen;
  const prevInnerCount = openInnerGates.size;
  const prevBrokenCount = brokenWalls.size;
  const prevTrapHits = trapHits;
  const prevRuneLen = runeProgress.length;
  const prevRuneSolved = runeSolved;
  const prevInvSize = inventory.size;
  const prevClueSize = discoveredClues.size;
  const prevPlates = world ? new Map(world.plates.map((p) => [p.id, p.active])) : new Map();
  const prevLobbyCount = roomState && !roomState.started ? roomState.players.length : 0;
  const wasStarted = Boolean(roomState?.started);

  roomState = state;

  if (!state.started) {
    if (prevLobbyCount > 0 && state.players.length > prevLobbyCount) {
      sound.playLobbyJoin();
    }
    mode = 'multi';
    lobbyEntryEl.classList.add('hidden');
    lobbyWaitingEl.classList.remove('hidden');
    renderLobbyWaiting(state);
    updateChromeVisibility();
    return;
  }

  const levelChanged = mode !== 'multi' || !wasStarted || state.levelIndex !== currentLevelIndex;
  if (levelChanged) {
    mode = 'multi';
    switchHintEl.classList.add('hidden');
    loadLevel(state.levelIndex, state.players);
  }

  const serverIds = new Set(state.players.map((p) => p.id));
  playerOrder.slice().forEach((id) => {
    if (!serverIds.has(id)) removePlayerEntity(id);
  });

  state.players.forEach((sp) => {
    const incomingApp = sanitizeAppearance(sp.appearance, sp.tunic, sp.trim);
    const incomingKey = appearanceKey(incomingApp);
    const incomingName = sanitizeName(sp.label, sp.id.toUpperCase());

    if (!players[sp.id]) {
      addPlayerEntity(sp);
    } else {
      const p = players[sp.id];
      if (p.appKey !== incomingKey || p.label !== incomingName) {
        const keepX = p.x;
        const keepY = p.y ?? 0;
        const keepZ = p.z;
        const keepRot = p.rotY;
        removePlayerEntity(sp.id);
        addPlayerEntity({ ...sp, x: keepX, y: keepY, z: keepZ, rotY: keepRot });
      }
      const cur = players[sp.id];
      const wasGrounded = cur.grounded;
      cur.targetX = sp.x;
      cur.targetY = sp.y ?? 0;
      cur.targetZ = sp.z;
      cur.targetRotY = sp.rotY;
      cur.moving = sp.moving;
      cur.grounded = Boolean(sp.grounded ?? true);
      cur.voiceActive = Boolean(sp.voiceActive);
      cur.speaking = Boolean(sp.speaking);
      if (!levelChanged && cur.grounded && !wasGrounded) {
        cur.squashY = 0.78;
        effects.spawnBurst(cur.x, (sp.y ?? 0) + 0.1, cur.z, 0x94a3b8, 5);
        if (sp.id === activePlayerId) sound.playFootstep();
      } else if (!levelChanged && !cur.grounded && wasGrounded) {
        cur.squashY = 1.22;
      }
    }
  });

  if (myPlayerId && players[myPlayerId]) activePlayerId = myPlayerId;
  else if (playerOrder.length > 0) activePlayerId = playerOrder[0];

  state.crates.forEach((sc) => {
    const crate = world.crates.find((c) => c.id === sc.id);
    if (!crate) return;
    crate.targetX = sc.x;
    crate.targetZ = sc.z;
  });

  const totalPlates = state.plates.length;
  const activePlateCount = state.plates.filter((p) => p.active).length;
  state.plates.forEach((spl) => {
    const plate = world.plates.find((pl) => pl.id === spl.id);
    if (plate) {
      if (!levelChanged && prevPlates.has(spl.id) && prevPlates.get(spl.id) !== spl.active) {
        const hasCrate = world.crates.some(
          (c) => Math.hypot(c.x - plate.x, c.z - plate.z) <= plate.radius + 0.15
        );
        if (spl.active && hasCrate) sound.playCrateLock();
        else sound.playPlate(spl.active, activePlateCount, totalPlates);
        if (spl.active) effects.spawnBurst(plate.x, 0.35, plate.z, plate.accentHex, 8);
      }
      plate.active = spl.active;
    }
  });

  openInnerGates = new Set(state.openInnerGates ?? []);
  brokenWalls = new Set(state.brokenWalls ?? []);
  riddleSolved = Boolean(state.riddleSolved);
  memorySolved = Boolean(state.memorySolved);
  npcTalked = Boolean(state.npcTalked);
  keyForged = Boolean(state.keyForged);
  levelTime = state.levelTime ?? levelTime;
  trapHits = state.trapHits ?? 0;
  runeProgress = state.runeProgress ?? [];
  runeSolved = Boolean(state.runeSolved);
  inventory = new Set(state.inventory ?? []);
  discoveredClues = new Map((state.discoveredClues ?? []).map((cl) => [cl.id, cl]));
  if (journalOpen) renderJournal();

  if (!levelChanged) {
    if (inventory.size > prevInvSize) {
      sound.playPickup();
      addShake(0.12);
      save.gold += 20;
      save.xp += 25;
      inventory.forEach((id) => {
        if (!save.stats.discoveredRelicIds.includes(id)) save.stats.discoveredRelicIds.push(id);
      });
      checkAndNotifyRewards();
      const active = players[activePlayerId];
      if (active) effects.spawnBurst(active.x, 1.2, active.z, 0xfbbf24, 16);
    }
    if (discoveredClues.size > prevClueSize) {
      sound.playClue();
      save.gold += 10;
      save.xp += 15;
      discoveredClues.forEach((_, id) => {
        if (!save.stats.discoveredClueIds.includes(id)) save.stats.discoveredClueIds.push(id);
      });
      recordDaily('clues', 1);
      checkAndNotifyRewards();
    }
    if (openInnerGates.size > prevInnerCount) {
      sound.playInnerGateOpen();
      addShake(0.22);
      world.innerGates.forEach((g) => {
        if (openInnerGates.has(g.id)) effects.spawnBurst(g.x, 1.6, g.z, 0x38bdf8, 18);
      });
    }
    if (brokenWalls.size > prevBrokenCount) {
      sound.playGateOpen();
      addShake(0.3);
      save.stats.wallsSmashed += 1;
      checkAndNotifyRewards();
      world.breakableWalls.forEach((bw) => {
        if (brokenWalls.has(bw.id)) effects.spawnBurst(bw.x, 1.8, bw.z, 0xf97316, 22);
      });
    }
    if (trapHits > prevTrapHits) {
      sound.playRuneFail();
      addShake(0.28);
      const active = players[activePlayerId];
      if (active) effects.spawnBurst(active.x, 0.5, active.z, 0xef4444, 14);
    }
    if (runeSolved && !prevRuneSolved) {
      const total = LEVELS[currentLevelIndex].runeSequence?.order.length ?? 4;
      sound.playRune(total, total);
      addShake(0.18);
      world.runePillars.forEach((rp) => effects.spawnBurst(rp.x, 2.0, rp.z, rp.color, 10));
    } else if (runeProgress.length > prevRuneLen) {
      const total = LEVELS[currentLevelIndex].runeSequence?.order.length ?? 4;
      sound.playRune(runeProgress.length, total);
    } else if (prevRuneLen > 0 && runeProgress.length === 0 && !runeSolved) {
      sound.playRuneFail();
      addShake(0.16);
    }
    if (state.gateOpen && !prevGateOpen) {
      sound.playGateOpen();
      addShake(0.28);
      effects.spawnBurst(0, 1.6, world.bounds.innerMinZ, 0x38bdf8, 22);
    }
  }

  if (state.lastNotice && state.lastNotice.seq > lastNoticeSeq) {
    lastNoticeSeq = state.lastNotice.seq;
    showToast(state.lastNotice.text, state.lastNotice.tone);
  }

  gateOpen = state.gateOpen;
  levelCleared = state.levelCleared;

  if (levelCleared && !prevCleared) {
    sound.playClear();
    showClearScreen();
  } else if (!levelCleared && prevCleared) {
    clearOverlayEl.classList.add('hidden');
  }

  updateHud();
  updateVoiceUi();
  updateChromeVisibility();
}

let voice = null;

function showVoiceError(msg = '') {
  lobbyVoiceErrorEl.textContent = msg;
  lobbyVoiceErrorEl.classList.toggle('hidden', !msg);
  if (msg && !isOnHomeScreen()) {
    showToast(msg, 'warn');
  }
}

function updateVoiceUi() {
  const joined = Boolean(voice?.isJoined());
  const muted = Boolean(voice?.isMuted());

  lobbyVoiceBtn.textContent = joined ? 'Leave Voice' : 'Join Voice';
  lobbyVoiceBtn.classList.toggle('active', joined);
  lobbyMuteBtn.classList.toggle('hidden', !joined);
  lobbyMuteBtn.textContent = muted ? 'Mic Off' : 'Mic On';
  lobbyMuteBtn.classList.toggle('muted', muted);
  lobbyVoiceStatusEl.textContent = joined ? (muted ? 'Muted' : 'Voice Live') : 'Voice off';
  lobbyVoiceStatusEl.classList.toggle('live', joined && !muted);

  voiceJoinBtn.textContent = joined ? 'Leave Voice' : 'Join Voice';
  voiceJoinBtn.classList.toggle('active', joined);
  voiceMuteBtn.classList.toggle('hidden', !joined);
  voiceMuteBtn.textContent = muted ? 'Mic Off (V)' : 'Mic On (V)';
  voiceMuteBtn.classList.toggle('muted', muted);

  touchMicBtn.textContent = !joined ? 'Mic' : muted ? 'Muted' : 'Live';
  touchMicBtn.classList.toggle('mic-live', joined && !muted);
  touchMicBtn.classList.toggle('mic-muted', joined && muted);

  // Live speaking pills for players currently in voice chat
  voicePeersEl.innerHTML = '';
  if (roomState?.started) {
    const activeVoice = roomState.players.filter((p) => p.voiceActive);
    activeVoice.forEach((p) => {
      const pill = document.createElement('div');
      pill.className = `voice-pill${p.speaking ? ' speaking' : ''}`;
      const isMe = p.id === myPlayerId;
      pill.innerHTML = `<span class="voice-pill-dot"></span><span>${p.label}${isMe ? ' (You)' : ''}</span>`;
      voicePeersEl.appendChild(pill);
    });
  }
}

async function handleVoiceJoinToggle() {
  if (!voice) return;
  sound.unlock();
  sound.playUiClick();
  showVoiceError('');
  if (voice.isJoined()) {
    voice.leaveVoice();
    updateVoiceUi();
    return;
  }
  const res = await voice.joinVoice();
  if (!res.ok) {
    showVoiceError(res.error || 'Could not start voice chat.');
  } else if (!isOnHomeScreen()) {
    showToast('Voice chat connected! Press V (or tap Mic) to mute.', 'info');
  }
  updateVoiceUi();
}

function handleVoiceMuteToggle() {
  if (!voice) return;
  sound.unlock();
  sound.playUiClick();
  if (!voice.isJoined()) {
    handleVoiceJoinToggle();
    return;
  }
  const muted = voice.toggleMute();
  if (!isOnHomeScreen()) {
    showToast(muted ? 'Microphone muted' : 'Microphone live', 'info');
  }
  updateVoiceUi();
}

const socketClient = createSocketClient({
  onRoomState: applyServerState,
  onPing: (ping) => {
    sound.playPing();
    vibrate(15);
    effects.spawnPing(ping.x, ping.z, ping.color ?? 0x5eead4);
  },
  onSignal: (sig) => {
    sound.playPing();
    vibrate(20);
    effects.spawnPing(sig.x, sig.z, sig.color ?? 0x5eead4);
    showToast(`${sig.name}: ${sig.text}`, 'clue');
  },
  onVoicePeers: (peers) => voice?.handlePeers(peers),
  onVoicePeerLeft: (id) => voice?.handlePeerLeft(id),
  onWebRtcOffer: (from, sdp) => voice?.handleOffer(from, sdp),
  onWebRtcAnswer: (from, sdp) => voice?.handleAnswer(from, sdp),
  onWebRtcIce: (from, candidate) => voice?.handleIce(from, candidate),
  onConnectError: () => {
    if (mode !== 'solo') {
      showLobbyError('Could not connect to server. Start it with: npm.cmd start');
    }
  }
});

voice = createVoiceClient({
  socketClient,
  onStatusChange: () => updateVoiceUi()
});

// =========================================================
// 6. INTERACTIONS, JUMP, PING & CLEAR REWARDS
// =========================================================
function getNearestInteractPrompt() {
  if (!world || levelCleared || isOnHomeScreen() || isUiBlocked()) return null;
  const active = players[activePlayerId];
  if (!active) return null;

  const levelData = LEVELS[currentLevelIndex];
  const candidates = [];

  if (levelData.npc) {
    const n = levelData.npc;
    const dist = Math.hypot(active.x - n.x, active.z - n.z);
    if (dist <= INTERACT_RADIUS + 0.65) {
      const canForge = inventory.has('key_part_1') && inventory.has('key_part_2');
      candidates.push({ dist, text: canForge ? `Forge Gate Key with ${n.name}` : `Talk to ${n.name}` });
    }
  }

  if (levelData.riddlePuzzle && !riddleSolved) {
    const rp = levelData.riddlePuzzle;
    const dist = Math.hypot(active.x - rp.x, active.z - rp.z);
    if (dist <= INTERACT_RADIUS + 0.5) {
      candidates.push({ dist, text: `Solve ${rp.title}` });
    }
  }

  if (levelData.memoryPuzzle && !memorySolved) {
    const mp = levelData.memoryPuzzle;
    const dist = Math.hypot(active.x - mp.x, active.z - mp.z);
    if (dist <= INTERACT_RADIUS + 0.5) {
      candidates.push({ dist, text: `Open ${mp.title}` });
    }
  }

  if (levelData.floorGate && !gateOpen) {
    const fg = levelData.floorGate;
    const dist = Math.hypot(active.x - fg.x, active.z - fg.z);
    if (dist <= fg.radius + 1.0) {
      const hasKey = inventory.has(fg.requiresItem);
      candidates.push({
        dist,
        text: hasKey ? 'Unlock Floor Gate (Forged Key)' : 'Floor Gate (Needs Forged Key)'
      });
    }
  }

  world.items.forEach((it) => {
    if (inventory.has(it.id)) return;
    const dist = Math.hypot(active.x - it.x, active.z - it.z);
    if (dist <= INTERACT_RADIUS) {
      const def = ITEM_DEFS[it.id];
      candidates.push({ dist, text: `Pick Up ${def?.name ?? it.id}` });
    }
  });

  world.clues.forEach((cl) => {
    const dist = Math.hypot(active.x - cl.x, active.z - cl.z);
    if (dist <= INTERACT_RADIUS) {
      const locked = cl.requiresItem && !inventory.has(cl.requiresItem);
      const needed = ITEM_DEFS[cl.requiresItem]?.name ?? cl.requiresItem;
      candidates.push({
        dist,
        text: locked ? `Inspect ${cl.title} (Needs ${needed})` : `Inspect ${cl.title}`
      });
    }
  });

  world.innerGates.forEach((g) => {
    if (openInnerGates.has(g.id)) return;
    const dist = Math.hypot(active.x - g.x, active.z - g.z);
    if (dist <= INTERACT_RADIUS + 0.9) {
      const hasKey = g.requiresItem && inventory.has(g.requiresItem);
      const keyName = ITEM_DEFS[g.requiresItem]?.name ?? g.requiresItem;
      candidates.push({
        dist,
        text: hasKey ? `Unlock ${g.label} (${keyName})` : `${g.label} (Locked)`
      });
    }
  });

  world.breakableWalls.forEach((bw) => {
    if (brokenWalls.has(bw.id)) return;
    const dist = Math.hypot(active.x - bw.x, active.z - bw.z);
    if (dist <= INTERACT_RADIUS + 0.9) {
      const hasTool = bw.requiresItem && inventory.has(bw.requiresItem);
      const toolName = ITEM_DEFS[bw.requiresItem]?.name ?? bw.requiresItem;
      candidates.push({
        dist,
        text: hasTool ? `Smash ${bw.label} (${toolName})` : `${bw.label} (Needs ${toolName})`
      });
    }
  });

  if (levelData.runeSequence && !runeSolved) {
    world.runePillars.forEach((rp) => {
      if (runeProgress.includes(rp.id)) return;
      const dist = Math.hypot(active.x - rp.x, active.z - rp.z);
      if (dist <= INTERACT_RADIUS) {
        candidates.push({ dist, text: `Awaken ${rp.label}` });
      }
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0];
}

function triggerInteractSolo() {
  const active = players[activePlayerId];
  if (!active || levelCleared) return;
  const levelData = LEVELS[currentLevelIndex];
  const candidates = [];

  (levelData.items ?? []).forEach((it) => {
    if (inventory.has(it.id)) return;
    const dist = Math.hypot(active.x - it.x, active.z - it.z);
    if (dist <= INTERACT_RADIUS) candidates.push({ type: 'item', dist, data: it });
  });

  (levelData.clues ?? []).forEach((cl) => {
    const dist = Math.hypot(active.x - cl.x, active.z - cl.z);
    if (dist <= INTERACT_RADIUS) candidates.push({ type: 'clue', dist, data: cl });
  });

  (levelData.innerGates ?? []).forEach((g) => {
    if (openInnerGates.has(g.id)) return;
    const dist = Math.hypot(active.x - g.x, active.z - g.z);
    if (dist <= INTERACT_RADIUS + 0.9) candidates.push({ type: 'innerGate', dist, data: g });
  });

  (levelData.breakableWalls ?? []).forEach((bw) => {
    if (brokenWalls.has(bw.id)) return;
    const dist = Math.hypot(active.x - bw.x, active.z - bw.z);
    if (dist <= INTERACT_RADIUS + 0.9) candidates.push({ type: 'breakableWall', dist, data: bw });
  });

  if (levelData.runeSequence && !runeSolved) {
    levelData.runeSequence.pillars.forEach((rp) => {
      const dist = Math.hypot(active.x - rp.x, active.z - rp.z);
      if (dist <= INTERACT_RADIUS) candidates.push({ type: 'rune', dist, data: rp });
    });
  }

  if (candidates.length === 0) return;
  candidates.sort((a, b) => a.dist - b.dist);
  const target = candidates[0];

  if (target.type === 'item') {
    const def = ITEM_DEFS[target.data.id];
    inventory.add(target.data.id);
    sound.playPickup();
    addShake(0.14);
    effects.spawnBurst(target.data.x, 1.3, target.data.z, target.data.color, 18);
    save.gold += 20;
    save.xp += 25;
    if (!save.stats.discoveredRelicIds.includes(target.data.id)) {
      save.stats.discoveredRelicIds.push(target.data.id);
    }
    checkAndNotifyRewards();
    showToast(`Found ${def?.name ?? target.data.id}! (+20g)`, 'item');
  } else if (target.type === 'clue') {
    const cl = target.data;
    if (cl.requiresItem && !inventory.has(cl.requiresItem)) {
      const needed = ITEM_DEFS[cl.requiresItem]?.name ?? cl.requiresItem;
      sound.playRuneFail();
      showToast(`Too faint to read — requires ${needed}.`, 'warn');
    } else {
      const isNew = !discoveredClues.has(cl.id);
      discoveredClues.set(cl.id, {
        id: cl.id,
        title: cl.title,
        text: cl.text,
        color: cl.color,
        levelId: levelData.id
      });
      sound.playClue();
      effects.spawnBurst(cl.x, 1.0, cl.z, cl.color, 10);
      if (isNew) {
        save.gold += 10;
        save.xp += 15;
        if (!save.stats.discoveredClueIds.includes(cl.id)) save.stats.discoveredClueIds.push(cl.id);
        recordDaily('clues', 1);
        checkAndNotifyRewards();
      }
      showToast(`Clue recorded: ${cl.title} (Press Bag / J)`, 'clue');
    }
  } else if (target.type === 'innerGate') {
    const g = target.data;
    if (g.requiresItem && inventory.has(g.requiresItem)) {
      const keyName = ITEM_DEFS[g.requiresItem]?.name ?? g.requiresItem;
      openInnerGates.add(g.id);
      sound.playInnerGateOpen();
      addShake(0.24);
      effects.spawnBurst(g.x, 1.6, g.z, 0x38bdf8, 20);
      showToast(`Unlocked ${g.label} with ${keyName}!`, 'success');
    } else {
      const needed = ITEM_DEFS[g.requiresItem]?.name ?? g.requiresItem;
      sound.playRuneFail();
      showToast(`${g.label} is sealed. Use ${needed} or press both courtyard seals.`, 'warn');
    }
  } else if (target.type === 'breakableWall') {
    const bw = target.data;
    if (bw.requiresItem && inventory.has(bw.requiresItem)) {
      const toolName = ITEM_DEFS[bw.requiresItem]?.name ?? bw.requiresItem;
      brokenWalls.add(bw.id);
      sound.playGateOpen();
      addShake(0.32);
      effects.spawnBurst(bw.x, 1.8, bw.z, 0xf97316, 24);
      save.stats.wallsSmashed += 1;
      checkAndNotifyRewards();
      showToast(`Smashed ${bw.label} with ${toolName}!`, 'success');
    } else {
      const needed = ITEM_DEFS[bw.requiresItem]?.name ?? bw.requiresItem;
      sound.playRuneFail();
      showToast(`${bw.label} looks brittle — find an ${needed} to break it.`, 'warn');
    }
  } else if (target.type === 'rune') {
    const rp = target.data;
    const order = levelData.runeSequence.order;
    const expected = order[runeProgress.length];
    if (runeProgress.includes(rp.id)) return;
    if (rp.id === expected) {
      runeProgress.push(rp.id);
      sound.playRune(runeProgress.length, order.length);
      effects.spawnBurst(rp.x, 2.0, rp.z, rp.color, 14);
      if (runeProgress.length === order.length) {
        runeSolved = true;
        addShake(0.18);
        showToast('All runes awakened in harmony!', 'success');
      } else {
        showToast(`${rp.label} awakened (${runeProgress.length}/${order.length}).`, 'clue');
      }
    } else {
      runeProgress = [];
      sound.playRuneFail();
      addShake(0.16);
      showToast(`Wrong order! ${rp.label} faded — runes reset.`, 'warn');
    }
  }

  if (journalOpen) renderJournal();
  updateHud(true);
}

function openNpcModal() {
  const levelData = LEVELS[currentLevelIndex];
  if (!levelData.npc) return;
  npcTalked = true;
  if (mode === 'multi' && roomState?.started) socketClient.npcAction('talk');

  const has1 = inventory.has('key_part_1');
  const has2 = inventory.has('key_part_2');
  const hasKey = inventory.has('floor_gate_key') || keyForged;

  npcTitleEl.textContent = levelData.npc.name;

  // Directional-clue NPCs (e.g. Level 2's Labyrinth Guide)
  if (levelData.npc.dialogue) {
    npcShardsEl.innerHTML = '';
    npcForgeBtn.classList.add('hidden');
    npcDialogueEl.style.whiteSpace = 'pre-line';
    npcDialogueEl.textContent = levelData.npc.dialogue;
    npcOpen = true;
    npcOverlayEl.classList.remove('hidden');
    updateTouchVisibility();
    return;
  }

  npcDialogueEl.style.whiteSpace = 'normal';
  npcShardsEl.innerHTML = `
    <span class="shard-pill ${has1 || hasKey ? 'owned' : ''}">${has1 || hasKey ? '✓ ' : ''}Key Shard I</span>
    <span class="shard-pill ${has2 || hasKey ? 'owned' : ''}">${has2 || hasKey ? '✓ ' : ''}Key Shard II</span>
  `;

  if (hasKey) {
    npcDialogueEl.textContent =
      'The Gate Key glows bright! Walk behind me to the Floor Gate, press F / Use to unlock it, and step inside to descend to Level 2. Take the Sun Lantern too — it reveals hidden clues below!';
    npcForgeBtn.classList.add('hidden');
  } else if (has1 && has2) {
    npcDialogueEl.textContent =
      'You found both halves! Let me weld them together into the Floor Gate Key — and take my Sun Lantern to aid you in the deeper vault.';
    npcForgeBtn.classList.remove('hidden');
  } else if (has1 && !has2) {
    npcDialogueEl.textContent =
      'Well done solving the Riddle! Now head into the East Chamber (Memory Safe). Watch the glowing 9-dot pattern closely and trace it to claim Key Shard II.';
    npcForgeBtn.classList.add('hidden');
  } else if (!has1 && has2) {
    npcDialogueEl.textContent =
      'Sharp memory! Now enter the West Chamber and answer the Riddle at the Gate of Whispers to claim Key Shard I.';
    npcForgeBtn.classList.add('hidden');
  } else {
    npcDialogueEl.textContent =
      'Welcome, explorers! The Floor Gate behind me is sealed by a split key. First clue: enter the West Chamber and answer the Riddle of Whispers for Key Shard I. Then bring me both shards!';
    npcForgeBtn.classList.add('hidden');
  }

  npcOpen = true;
  npcOverlayEl.classList.remove('hidden');
  updateTouchVisibility();
}

function closeNpcModal() {
  npcOpen = false;
  npcOverlayEl.classList.add('hidden');
  updateTouchVisibility();
}

function openRiddleModal() {
  const rp = LEVELS[currentLevelIndex].riddlePuzzle;
  if (!rp || riddleSolved) return;
  riddleTitleEl.textContent = rp.title;
  riddleQuestionEl.textContent = rp.question;
  riddleFeedbackEl.classList.add('hidden');
  riddleOptionsEl.innerHTML = '';

  rp.options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'secondary-btn full-btn';
    btn.textContent = opt.label;
    btn.addEventListener('click', async () => {
      sound.playUiClick();
      if (mode === 'multi' && roomState?.started) {
        const res = await socketClient.solveRiddle(opt.id);
        if (res.ok) {
          riddleOpen = false;
          riddleOverlayEl.classList.add('hidden');
          updateTouchVisibility();
        } else {
          sound.playRuneFail();
          riddleFeedbackEl.textContent = 'Not quite! Read the riddle carefully and try again.';
          riddleFeedbackEl.classList.remove('hidden');
        }
      } else {
        if (opt.id === rp.answerId) {
          riddleSolved = true;
          openInnerGates.add(rp.gateId);
          riddleOpen = false;
          riddleOverlayEl.classList.add('hidden');
          sound.playInnerGateOpen();
          addShake(0.24);
          effects.spawnBurst(rp.x, 1.5, rp.z - 2.8, 0x34d399, 20);
          showToast('Riddle solved! The Riddle Gate lowered — claim Key Shard I!', 'success');
          updateTouchVisibility();
        } else {
          sound.playRuneFail();
          riddleFeedbackEl.textContent = 'Not quite! Read the riddle carefully and try again.';
          riddleFeedbackEl.classList.remove('hidden');
        }
      }
    });
    riddleOptionsEl.appendChild(btn);
  });

  riddleOpen = true;
  riddleOverlayEl.classList.remove('hidden');
  updateTouchVisibility();
}

function closeRiddleModal() {
  riddleOpen = false;
  riddleOverlayEl.classList.add('hidden');
  updateTouchVisibility();
}

// --- Interactive 9-Dot Pattern Memory Safe (Mouse + Android Touch Drag!) ---
const DOT_CENTERS = Array.from({ length: 9 }, (_, i) => ({
  x: 40 + (i % 3) * 80,
  y: 40 + Math.floor(i / 3) * 80
}));

function buildPatternGrid() {
  if (patternDotEls.length > 0) return;
  patternGridEl.innerHTML = '';
  for (let i = 0; i < 9; i++) {
    const dot = document.createElement('div');
    dot.className = 'p-dot';
    dot.dataset.idx = String(i);
    dot.innerHTML = '<div class="p-dot-core"></div>';
    patternGridEl.appendChild(dot);
    patternDotEls.push(dot);
  }
}

function drawPatternLines(seq, color = '#c4b5fd') {
  patternLinesSvg.innerHTML = '';
  for (let i = 0; i < seq.length - 1; i++) {
    const a = DOT_CENTERS[seq[i]];
    const b = DOT_CENTERS[seq[i + 1]];
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', String(a.x));
    line.setAttribute('y1', String(a.y));
    line.setAttribute('x2', String(b.x));
    line.setAttribute('y2', String(b.y));
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '6');
    line.setAttribute('stroke-linecap', 'round');
    patternLinesSvg.appendChild(line);
  }
}

function clearPatternBoard() {
  patternSeq = [];
  patternDotEls.forEach((d) => d.classList.remove('selected', 'flash', 'error'));
  patternLinesSvg.innerHTML = '';
  memoryFeedbackEl.classList.add('hidden');
}

function playMemorySequence() {
  const mp = LEVELS[currentLevelIndex].memoryPuzzle;
  if (!mp || patternPlaying) return;
  clearPatternBoard();
  patternPlaying = true;
  memoryStatusEl.textContent = 'Memorize the glowing pattern...';
  const target = mp.pattern;
  target.forEach((dotIdx, step) => {
    setTimeout(() => {
      if (!memoryOpen) { patternPlaying = false; return; }
      patternDotEls[dotIdx]?.classList.add('flash');
      drawPatternLines(target.slice(0, step + 1), '#a78bfa');
      sound.playRune(step + 1, target.length);
      if (step === target.length - 1) {
        setTimeout(() => {
          patternDotEls.forEach((d) => d.classList.remove('flash'));
          patternLinesSvg.innerHTML = '';
          patternPlaying = false;
          memoryStatusEl.textContent = 'Now drag across the dots in the same order!';
        }, 700);
      }
    }, 450 + step * 520);
  });
}

function addPatternDot(idx) {
  if (patternPlaying || patternSeq.includes(idx)) return;
  patternSeq.push(idx);
  patternDotEls[idx]?.classList.add('selected');
  drawPatternLines(patternSeq, '#c4b5fd');
  sound.playRune(patternSeq.length, 5);
  vibrate(10);
}

async function submitPattern() {
  const mp = LEVELS[currentLevelIndex].memoryPuzzle;
  if (!mp || patternSeq.length === 0 || patternPlaying) return;
  const target = mp.pattern;
  const isLocalMatch =
    patternSeq.length === target.length && patternSeq.every((v, i) => v === target[i]);

  if (mode === 'multi' && roomState?.started) {
    const res = await socketClient.solveMemory(patternSeq);
    if (res.ok) {
      memoryOpen = false;
      memoryOverlayEl.classList.add('hidden');
      updateTouchVisibility();
      return;
    }
  } else if (isLocalMatch) {
    memorySolved = true;
    openInnerGates.add(mp.gateId);
    memoryOpen = false;
    memoryOverlayEl.classList.add('hidden');
    sound.playInnerGateOpen();
    addShake(0.24);
    effects.spawnBurst(mp.x, 1.5, mp.z - 2.8, 0xa78bfa, 22);
    showToast('Memory Safe unlocked! Claim Key Shard II inside!', 'success');
    updateTouchVisibility();
    return;
  }

  // Wrong pattern feedback
  sound.playRuneFail();
  vibrate([30, 40, 30]);
  patternSeq.forEach((i) => patternDotEls[i]?.classList.add('error'));
  drawPatternLines(patternSeq, '#f87171');
  memoryFeedbackEl.textContent = 'Wrong pattern! Tap Replay Pattern to watch again.';
  memoryFeedbackEl.classList.remove('hidden');
  setTimeout(clearPatternBoard, 650);
}

function openMemoryModal() {
  const mp = LEVELS[currentLevelIndex].memoryPuzzle;
  if (!mp || memorySolved) return;
  buildPatternGrid();
  memoryTitleEl.textContent = mp.title;
  memoryOpen = true;
  memoryOverlayEl.classList.remove('hidden');
  updateTouchVisibility();
  playMemorySequence();
}

function closeMemoryModal() {
  memoryOpen = false;
  patternDragging = false;
  patternPlaying = false;
  memoryOverlayEl.classList.add('hidden');
  updateTouchVisibility();
}

function hitDotAtPoint(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  const dot = el?.closest?.('.p-dot');
  if (dot) addPatternDot(Number(dot.dataset.idx));
}

patternGridEl.addEventListener('pointerdown', (e) => {
  if (patternPlaying) return;
  e.preventDefault();
  clearPatternBoard();
  patternDragging = true;
  hitDotAtPoint(e.clientX, e.clientY);
});
patternGridEl.addEventListener('pointermove', (e) => {
  if (!patternDragging || patternPlaying) return;
  e.preventDefault();
  hitDotAtPoint(e.clientX, e.clientY);
});
window.addEventListener('pointerup', () => {
  if (!patternDragging) return;
  patternDragging = false;
  if (patternSeq.length >= 2) submitPattern();
});

npcForgeBtn.addEventListener('click', () => {
  sound.playPickup();
  if (mode === 'multi' && roomState?.started) {
    socketClient.npcAction('forge');
  } else if (inventory.has('key_part_1') && inventory.has('key_part_2')) {
    inventory.delete('key_part_1');
    inventory.delete('key_part_2');
    inventory.add('floor_gate_key');
    inventory.add('sun_lantern');
    keyForged = true;
    addShake(0.2);
    effects.spawnBurst(0, 1.5, -1.6, 0xfbbf24, 24);
    showToast('Forged Gate Key + Sun Lantern! Unlock the Floor Gate behind the Keeper!', 'item');
  }
  closeNpcModal();
});
npcCloseBtn.addEventListener('click', () => { sound.playUiClick(); closeNpcModal(); });
riddleCloseBtn.addEventListener('click', () => { sound.playUiClick(); closeRiddleModal(); });
memoryReplayBtn.addEventListener('click', () => { sound.playUiClick(); playMemorySequence(); });
memoryClearBtn.addEventListener('click', () => { sound.playUiClick(); clearPatternBoard(); });
memoryCloseBtn.addEventListener('click', () => { sound.playUiClick(); closeMemoryModal(); });

function triggerInteract() {
  sound.unlock();
  const active = players[activePlayerId];
  const levelData = LEVELS[currentLevelIndex];
  if (active && !levelCleared && !isOnHomeScreen()) {
    // Open interactive UI modals directly on both Solo & Multiplayer!
    if (levelData.npc && Math.hypot(active.x - levelData.npc.x, active.z - levelData.npc.z) <= INTERACT_RADIUS + 0.65) {
      sound.playUiClick();
      openNpcModal();
      return;
    }
    if (levelData.riddlePuzzle && !riddleSolved && Math.hypot(active.x - levelData.riddlePuzzle.x, active.z - levelData.riddlePuzzle.z) <= INTERACT_RADIUS + 0.5) {
      sound.playUiClick();
      openRiddleModal();
      return;
    }
    if (levelData.memoryPuzzle && !memorySolved && Math.hypot(active.x - levelData.memoryPuzzle.x, active.z - levelData.memoryPuzzle.z) <= INTERACT_RADIUS + 0.5) {
      sound.playUiClick();
      openMemoryModal();
      return;
    }
    if (levelData.floorGate && !gateOpen && Math.hypot(active.x - levelData.floorGate.x, active.z - levelData.floorGate.z) <= levelData.floorGate.radius + 1.0) {
      if (mode === 'multi' && roomState?.started) {
        socketClient.interact();
      } else if (inventory.has(levelData.floorGate.requiresItem)) {
        gateOpen = true;
        sound.playGateOpen();
        addShake(0.3);
        effects.spawnBurst(levelData.floorGate.x, 0.5, levelData.floorGate.z, 0x38bdf8, 26);
        showToast('Floor Gate unlocked! Step inside to descend to Level 2!', 'success');
      } else {
        sound.playRuneFail();
        showToast('The Floor Gate is sealed. Combine both Key Shards at the Keeper NPC!', 'warn');
      }
      return;
    }
  }
  if (mode === 'multi' && roomState?.started) socketClient.interact();
  else if (mode === 'solo') triggerInteractSolo();
}

function triggerJump() {
  sound.unlock();
  if (isOnHomeScreen() || journalOpen || levelCleared) return;
  const active = players[activePlayerId];
  if (!active) return;

  if (mode === 'multi' && roomState?.started) {
    if (active.grounded) {
      socketClient.sendJump();
      vibrate(14);
      save.stats.totalJumps += 1;
      recordDaily('jumps', 1);
      checkAndNotifyRewards();
    }
  } else if (mode === 'solo') {
    if (active.grounded) {
      active.vy = PLAYER_JUMP_VEL;
      active.grounded = false;
      active.squashY = 1.22;
      vibrate(14);
      effects.spawnBurst(active.x, active.y + 0.08, active.z, 0x94a3b8, 5);
      save.stats.totalJumps += 1;
      recordDaily('jumps', 1);
      checkAndNotifyRewards();
    }
  }
}

function triggerPing() {
  const now = performance.now();
  if (now - lastPingAt < 650 || isOnHomeScreen() || !players[activePlayerId]) return;
  lastPingAt = now;
  sound.unlock();
  if (mode === 'multi' && roomState?.started) {
    socketClient.sendPing();
  } else {
    const active = players[activePlayerId];
    sound.playPing();
    effects.spawnPing(active.x, active.z, active.tunic);
  }
}

function updateHud(force = false) {
  const active = players[activePlayerId];
  if (!active || !world) return;

  const levelData = LEVELS[currentLevelIndex];
  const mainPlates = world.plates.filter((pl) => !pl.forInnerGate);
  const activeMainPlates = mainPlates.filter((pl) => pl.active).length;
  const runeTotal = levelData.runeSequence?.order.length ?? 0;
  const inExit = gateOpen
    ? playerOrder.filter((id) => isPlayerInExit(players[id], levelData)).length
    : 0;
  const roomKey =
    mode === 'multi' && roomState
      ? `${roomState.code}:${roomState.players.length}/${roomState.partySize}`
      : 'solo';
  const hudKey = `${mode}|${roomKey}|${currentLevelIndex}|${activePlayerId}|${activeMainPlates}|${runeProgress.length}|${runeSolved}|${inventory.size}|${discoveredClues.size}|${gateOpen}|${inExit}`;

  if (!force && hudKey === lastHudKey) return;
  lastHudKey = hudKey;

  activePlayerEl.textContent =
    mode === 'multi' ? `You: ${active.label}` : `Controlling: ${active.label}`;
  activePlayerEl.className = `stat ${active.id}`;

  if (mode === 'multi' && roomState) {
    roomStatusEl.textContent = `Room: ${roomState.code} · ${roomState.players.length} / ${roomState.partySize}`;
    roomStatusEl.classList.remove('hidden');
  } else {
    roomStatusEl.classList.add('hidden');
  }

  plateStatusEl.textContent = `Seals: ${activeMainPlates} / ${mainPlates.length}`;
  plateStatusEl.className = activeMainPlates === mainPlates.length ? 'stat open' : 'stat';

  if (runeTotal > 0) {
    runeStatusEl.classList.remove('hidden');
    runeStatusEl.textContent = `Runes: ${runeSolved ? runeTotal : runeProgress.length} / ${runeTotal}`;
    runeStatusEl.className = runeSolved ? 'stat open' : 'stat';
  } else {
    runeStatusEl.classList.add('hidden');
  }

  journalBtn.textContent = `Satchel: ${inventory.size} · Clues: ${discoveredClues.size} (J)`;

  if (gateOpen) {
    exitStatusEl.textContent = `Gate Open · Exit: ${inExit} / ${playerOrder.length}`;
    exitStatusEl.className = 'stat open';
  } else {
    exitStatusEl.textContent = 'Gate: Sealed';
    exitStatusEl.className = 'stat';
  }
}

function switchPlayer() {
  if (mode !== 'solo') return;
  const idx = playerOrder.indexOf(activePlayerId);
  activePlayerId = playerOrder[(idx + 1) % playerOrder.length];
  sound.playSwitchPlayer();
  updateHud();
}

function showClearScreen() {
  const lvl = LEVELS[currentLevelIndex];
  const prevBest = save.stats.bestTimes[String(lvl.id)];
  const isNewBest = prevBest === undefined || levelTime < prevBest;
  if (isNewBest) save.stats.bestTimes[String(lvl.id)] = Number(levelTime.toFixed(2));
  const best = save.stats.bestTimes[String(lvl.id)];

  const goldEarned = 40 + (trapHits === 0 ? 25 : 0);
  const xpEarned = 50 + (trapHits === 0 ? 25 : 0);
  save.gold += goldEarned;
  save.xp += xpEarned;
  save.stats.chambersCleared += 1;
  if (trapHits === 0) save.stats.perfectClears += 1;
  recordDaily('clears', 1);
  checkAndNotifyRewards();

  const lvlClues = lvl.clues ?? [];
  const foundClues = lvlClues.filter((c) => discoveredClues.has(c.id)).length;
  const lvlItems = lvl.items ?? [];
  const foundItems = lvlItems.filter((i) => inventory.has(i.id)).length;

  const hasNext = currentLevelIndex < LEVELS.length - 1;
  if (hasNext) {
    clearTitleEl.textContent = isNewBest ? 'New Best Time!' : 'Chamber Cleared!';
    clearDescEl.textContent = `Reward: +${goldEarned}g & +${xpEarned} XP! Next: ${LEVELS[currentLevelIndex + 1].title}.`;
    nextBtn.textContent = `Enter Level ${currentLevelIndex + 2}`;
  } else {
    clearTitleEl.textContent = isNewBest ? 'Sanctum Record!' : 'Sanctum Conquered!';
    clearDescEl.textContent = `Reward: +${goldEarned}g & +${xpEarned} XP! You cleared all 3 chambers!`;
    nextBtn.textContent = 'Back to Level 1';
  }

  clearStatsEl.innerHTML = `
    <div class="clear-stat-item">
      <div class="clear-stat-label">Time</div>
      <div class="clear-stat-val ${isNewBest ? 'highlight' : ''}">${formatTime(levelTime)}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Best Time</div>
      <div class="clear-stat-val">${formatTime(best)}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Clues</div>
      <div class="clear-stat-val">${foundClues} / ${lvlClues.length}</div>
    </div>
    <div class="clear-stat-item">
      <div class="clear-stat-label">Trap Hits</div>
      <div class="clear-stat-val ${trapHits === 0 ? 'flawless' : ''}">${trapHits === 0 ? '0 (Flawless!)' : trapHits}</div>
    </div>
  `;
  if (lvlItems.length > 0) {
    clearStatsEl.innerHTML += `
      <div class="clear-stat-item" style="grid-column: span 2;">
        <div class="clear-stat-label">Chamber Relics</div>
        <div class="clear-stat-val ${foundItems === lvlItems.length ? 'highlight' : ''}">${foundItems} / ${lvlItems.length}</div>
      </div>
    `;
  }

  clearOverlayEl.classList.remove('hidden');
  updateTouchVisibility();
}

function togglePause(forceState = null) {
  if (isOnHomeScreen()) return;
  pauseOpen = forceState !== null ? forceState : !pauseOpen;
  pauseOverlayEl.classList.toggle('hidden', !pauseOpen);
  if (pauseOpen) {
    signalBarOpen = false;
    signalBarEl.classList.add('hidden');
  }
  updateTouchVisibility();
}

function toggleSettings(forceState = null) {
  settingsOpen = forceState !== null ? forceState : !settingsOpen;
  settingsOverlayEl.classList.toggle('hidden', !settingsOpen);
  if (settingsOpen) applySettings();
  updateTouchVisibility();
}

function recenterCamera() {
  const active = players[activePlayerId];
  if (!active || isOnHomeScreen()) return;
  // Smoothly align camera behind the explorer's current facing direction
  camYaw = active.rotY + Math.PI;
  camPitch = 0.44;
  camDistance = 6.2;
  sound.playUiClick();
}

function sendQuickSignal(text) {
  if (isOnHomeScreen() || !players[activePlayerId]) return;
  signalBarOpen = false;
  signalBarEl.classList.add('hidden');
  sound.unlock();
  vibrate(18);
  if (mode === 'multi' && roomState?.started) {
    socketClient.sendSignal(text);
  } else {
    const active = players[activePlayerId];
    sound.playPing();
    effects.spawnPing(active.x, active.z, active.tunic);
    showToast(`${active.label}: ${text}`, 'clue');
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function openHomeScreen(tab = 'play') {
  voice?.leaveVoice();
  showVoiceError('');
  if (mode === 'multi') {
    socketClient.leaveLobby();
    roomState = null;
    myPlayerId = null;
  }
  updateVoiceUi();
  mode = 'menu';
  pauseOpen = false;
  pauseOverlayEl.classList.add('hidden');
  settingsOpen = false;
  settingsOverlayEl.classList.add('hidden');
  closeNpcModal();
  closeRiddleModal();
  closeMemoryModal();
  tutorialBannerEl.classList.add('hidden');
  toggleJournal(false);
  showLobbyError('');
  lobbyWaitingEl.classList.add('hidden');
  lobbyEntryEl.classList.remove('hidden');
  clearOverlayEl.classList.add('hidden');
  switchHintEl.classList.remove('hidden');
  setHomeTab(tab);
  loadLevel(currentLevelIndex);
  updateChromeVisibility();
}

// =========================================================
// 7. HOME, TOUCH & KEYBOARD LISTENERS
// =========================================================
navTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.playUiClick();
    setHomeTab(btn.dataset.tab);
  });
});

openWardrobeQuickBtn.addEventListener('click', () => {
  sound.playUiClick();
  setHomeTab('wardrobe');
});

waitingCustomizeBtn.addEventListener('click', () => {
  sound.playUiClick();
  setHomeTab('wardrobe');
});

customNameInput.addEventListener('input', () => {
  save.name = sanitizeName(customNameInput.value, 'Explorer');
  persistSave(save);
  profileNameEl.textContent = save.name;
});
customNameInput.addEventListener('change', rebuildPreviewPlayer);

faceFrontBtn.addEventListener('click', () => {
  sound.playUiClick();
  previewRotY = Math.PI;
  previewUserRotatedAt = performance.now();
  if (heroPreviewMesh) heroPreviewMesh.root.rotation.y = previewRotY;
});

randomLookBtn.addEventListener('click', () => {
  sound.playUiClick();
  const rnd = randomAppearance();
  // Only pick items the player actually owns so Random never equips locked clothes
  const pickOwned = (list, current) => list[Math.floor(Math.random() * list.length)] ?? current;
  save.appearance = sanitizeAppearance({
    ...rnd,
    outfitColor: pickOwned(save.unlockedOutfits, save.appearance.outfitColor),
    headwear: pickOwned(save.unlockedHeadwear, save.appearance.headwear)
  });
  rebuildPreviewPlayer();
  renderWardrobeTab();
});

function resetJoystick() {
  joyPointerId = null;
  joyX = 0;
  joyY = 0;
  joyKnobEl.style.transform = 'translate(0px, 0px)';
}

function updateJoystickFromPoint(clientX, clientY) {
  const rect = joyZoneEl.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxR = 44;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joyKnobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  const norm = Math.min(1, dist / maxR);
  if (norm < 0.14) {
    joyX = 0;
    joyY = 0;
  } else {
    joyX = dx / maxR;
    joyY = -dy / maxR;
  }
}

joyZoneEl.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  sound.unlock();
  joyPointerId = e.pointerId;
  joyZoneEl.setPointerCapture(e.pointerId);
  updateJoystickFromPoint(e.clientX, e.clientY);
});
joyZoneEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.stopPropagation();
  updateJoystickFromPoint(e.clientX, e.clientY);
});
joyZoneEl.addEventListener('pointerup', (e) => {
  if (e.pointerId === joyPointerId) resetJoystick();
});
joyZoneEl.addEventListener('pointercancel', (e) => {
  if (e.pointerId === joyPointerId) resetJoystick();
});

touchJumpBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  triggerJump();
});
touchInteractBtn.addEventListener('click', triggerInteract);
touchPingBtn.addEventListener('click', triggerPing);
touchSignalBtn.addEventListener('click', () => {
  sound.playUiClick();
  signalBarOpen = !signalBarOpen;
  signalBarEl.classList.toggle('hidden', !signalBarOpen);
});
touchMicBtn.addEventListener('click', handleVoiceMuteToggle);
lobbyVoiceBtn.addEventListener('click', handleVoiceJoinToggle);
lobbyMuteBtn.addEventListener('click', handleVoiceMuteToggle);
voiceJoinBtn.addEventListener('click', handleVoiceJoinToggle);
voiceMuteBtn.addEventListener('click', handleVoiceMuteToggle);
touchCamBtn.addEventListener('click', recenterCamera);
touchJournalBtn.addEventListener('click', () => toggleJournal());

mapBtn.addEventListener('click', () => {
  sound.playUiClick();
  mapEnabled = !mapEnabled;
  mapBtn.classList.toggle('active', mapEnabled);
  updateTouchVisibility();
});
mapBtn.classList.add('active');

camResetBtn.addEventListener('click', recenterCamera);
pauseBtn.addEventListener('click', () => {
  sound.playUiClick();
  togglePause();
});
pauseResumeBtn.addEventListener('click', () => {
  sound.playUiClick();
  togglePause(false);
});
pauseSettingsBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleSettings(true);
});
pauseJournalBtn.addEventListener('click', () => {
  sound.playUiClick();
  togglePause(false);
  toggleJournal(true);
});
pauseFullscreenBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleFullscreen();
});
pauseRestartBtn.addEventListener('click', () => {
  sound.playReset();
  togglePause(false);
  if (mode === 'multi' && roomState?.started) socketClient.resetLevel();
  else loadLevel(currentLevelIndex);
});
pauseHomeBtn.addEventListener('click', () => {
  sound.playUiClick();
  openHomeScreen('play');
});

homeSettingsBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleSettings(true);
});
closeSettingsBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleSettings(false);
});

setVolumeInput.addEventListener('input', () => {
  settings.volume = Number(setVolumeInput.value) / 100;
  persistSettings(settings);
  applySettings();
});
setSensInput.addEventListener('input', () => {
  settings.sensitivity = Number(setSensInput.value);
  persistSettings(settings);
  applySettings();
});
setJoyInput.addEventListener('input', () => {
  settings.joystickScale = Number(setJoyInput.value);
  persistSettings(settings);
  applySettings();
});
gfxHighBtn.addEventListener('click', () => {
  sound.playUiClick();
  settings.graphics = 'high';
  persistSettings(settings);
  applySettings();
});
gfxLowBtn.addEventListener('click', () => {
  sound.playUiClick();
  settings.graphics = 'low';
  persistSettings(settings);
  applySettings();
});
setInvertInput.addEventListener('change', () => {
  settings.invertDrag = setInvertInput.checked;
  persistSettings(settings);
});
setHapticsInput.addEventListener('change', () => {
  settings.haptics = setHapticsInput.checked;
  persistSettings(settings);
  if (settings.haptics) vibrate(20);
});

signalBtns.forEach((btn) => {
  btn.addEventListener('click', () => sendQuickSignal(btn.dataset.signal));
});

copyInviteBtn.addEventListener('click', async () => {
  const code = lobbyCodeEl.textContent.trim();
  const url = `${window.location.origin}/?room=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(url);
    copyInviteBtn.textContent = 'Link Copied!';
    setTimeout(() => {
      copyInviteBtn.textContent = 'Invite Link';
    }, 1500);
  } catch {
    showToast(url, 'info');
  }
});
touchSwitchBtn.addEventListener('click', switchPlayer);
touchResetBtn.addEventListener('click', () => {
  sound.playReset();
  if (mode === 'multi' && roomState?.started) socketClient.resetLevel();
  else if (mode === 'solo') loadLevel(currentLevelIndex);
});
dismissRotateBtn.addEventListener('click', () => {
  rotateDismissed = true;
  rotateHintEl.classList.add('hidden');
});

window.addEventListener(
  'touchstart',
  () => {
    if (!isTouchDevice) {
      isTouchDevice = true;
      updateChromeVisibility();
      checkRotateHint();
    }
    sound.unlock();
  },
  { passive: true }
);

function handleMuteToggle() {
  const nowMuted = sound.toggleMute();
  updateMuteUi();
  if (!nowMuted) sound.playUiClick();
}
muteBtn.addEventListener('click', handleMuteToggle);
homeMuteBtn.addEventListener('click', handleMuteToggle);

guideBtn.addEventListener('click', () => {
  sound.playUiClick();
  guideEnabled = !guideEnabled;
  guideBtn.classList.toggle('active', guideEnabled);
  guideBtn.textContent = guideEnabled ? 'Guide' : 'Guide Off';
});

sizeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.playUiClick();
    selectedPartySize = Number(btn.dataset.size);
    sizeBtns.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

createRoomBtn.addEventListener('click', async () => {
  sound.unlock();
  sound.playUiClick();
  showLobbyError('');
  createRoomBtn.disabled = true;
  const res = await socketClient.createLobby(selectedPartySize, getProfilePayload());
  createRoomBtn.disabled = false;
  if (!res.ok) {
    showLobbyError(res.error || 'Could not create room.');
    return;
  }
  myPlayerId = res.yourPlayerId;
  lastNoticeSeq = 0;
  applyServerState(res.state);
});

joinRoomBtn.addEventListener('click', async () => {
  sound.unlock();
  sound.playUiClick();
  showLobbyError('');
  const code = joinCodeInput.value.trim().toUpperCase();
  if (code.length < 4) {
    showLobbyError('Please enter a valid room code.');
    return;
  }
  joinRoomBtn.disabled = true;
  const res = await socketClient.joinLobby(code, getProfilePayload());
  joinRoomBtn.disabled = false;
  if (!res.ok) {
    showLobbyError(res.error || 'Could not join room.');
    return;
  }
  myPlayerId = res.yourPlayerId;
  lastNoticeSeq = res.state.lastNotice?.seq ?? 0;
  applyServerState(res.state);
});

joinCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') joinRoomBtn.click();
});

copyCodeBtn.addEventListener('click', async () => {
  const code = lobbyCodeEl.textContent.trim();
  try {
    await navigator.clipboard.writeText(code);
    copyCodeBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyCodeBtn.textContent = 'Copy';
    }, 1200);
  } catch {
    copyCodeBtn.textContent = code;
  }
});

startGameBtn.addEventListener('click', async () => {
  sound.unlock();
  sound.playUiClick();
  showLobbyError('');
  const res = await socketClient.startGame();
  if (!res.ok) showLobbyError(res.error || 'Could not start game.');
});

leaveRoomBtn.addEventListener('click', () => {
  sound.playUiClick();
  openHomeScreen('play');
});
menuBtn.addEventListener('click', () => {
  sound.playUiClick();
  openHomeScreen('play');
});
clearHomeBtn.addEventListener('click', () => {
  sound.playUiClick();
  openHomeScreen('play');
});
journalBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleJournal();
});
closeJournalBtn.addEventListener('click', () => {
  sound.playUiClick();
  toggleJournal(false);
});
interactPromptEl.addEventListener('click', triggerInteract);

newRunBtn.addEventListener('click', () => {
  sound.playReset();
  toggleJournal(false);
  if (mode === 'multi' && roomState?.started) {
    socketClient.newRun();
  } else {
    inventory.clear();
    discoveredClues.clear();
    loadLevel(0);
    showToast('Started a fresh run from Level 1.', 'info');
  }
});

soloBtn.addEventListener('click', () => {
  sound.unlock();
  sound.playUiClick();
  showLobbyError('');
  mode = 'solo';
  myPlayerId = null;
  roomState = null;
  switchHintEl.classList.remove('hidden');
  loadLevel(currentLevelIndex);
  updateChromeVisibility();
});

const keys = {};

window.addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.target && e.target.matches('input, textarea, select')) return;

  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Escape' && !e.repeat) {
    if (npcOpen) { closeNpcModal(); return; }
    if (riddleOpen) { closeRiddleModal(); return; }
    if (memoryOpen) { closeMemoryModal(); return; }
    if (settingsOpen) { toggleSettings(false); return; }
    if (journalOpen) { toggleJournal(false); return; }
    if (!isOnHomeScreen()) { togglePause(); return; }
  }
  if (pauseOpen || settingsOpen || npcOpen || riddleOpen || memoryOpen) return;
  if (e.code === 'KeyM' && !e.repeat && !isOnHomeScreen()) {
    mapEnabled = !mapEnabled;
    mapBtn.classList.toggle('active', mapEnabled);
    updateTouchVisibility();
    return;
  }
  if (e.code === 'KeyC' && !e.repeat && !isOnHomeScreen()) {
    recenterCamera();
    return;
  }
  if (!isOnHomeScreen() && !journalOpen && !e.repeat) {
    const sigMap = {
      Digit1: 'Come here!',
      Digit2: 'Push this!',
      Digit3: 'Found a clue!',
      Digit4: 'Ready!'
    };
    if (sigMap[e.code]) {
      sendQuickSignal(sigMap[e.code]);
      return;
    }
  }
  if (e.code === 'Space' && !e.repeat && !journalOpen && !isOnHomeScreen()) {
    triggerJump();
    return;
  }
  if (e.code === 'KeyJ' && !e.repeat && !isOnHomeScreen()) {
    toggleJournal();
    return;
  }
  if (e.code === 'KeyF' && !e.repeat && !journalOpen && !isOnHomeScreen()) {
    triggerInteract();
    return;
  }
  if (e.code === 'KeyG' && !e.repeat && !journalOpen && !isOnHomeScreen()) {
    triggerPing();
    return;
  }
  if (e.code === 'KeyV' && !e.repeat && !journalOpen && !isOnHomeScreen() && mode === 'multi' && roomState?.started) {
    handleVoiceMuteToggle();
    return;
  }
  if (e.code === 'Tab') {
    e.preventDefault();
    if (!e.repeat && mode === 'solo' && !levelCleared && !journalOpen) switchPlayer();
    return;
  }
  if (e.code === 'KeyR' && !e.repeat && !journalOpen && !isOnHomeScreen()) {
    sound.playReset();
    if (mode === 'multi' && roomState?.started) socketClient.resetLevel();
    else if (mode === 'solo') loadLevel(currentLevelIndex);
    return;
  }
  keys[e.code] = true;
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

window.addEventListener('blur', () => {
  Object.keys(keys).forEach((k) => {
    keys[k] = false;
  });
  activePointers.clear();
  previewDragActive = false;
  resetJoystick();
  if (mode === 'multi') socketClient.sendInput(0, 0);
});

// Multi-touch canvas orbit + pinch zoom (and direct 360° hero spin on the Home Screen!)
renderer.domElement.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (isOnHomeScreen()) {
    previewDragActive = true;
    previewLastX = e.clientX;
    previewUserRotatedAt = performance.now();
    return;
  }
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});

window.addEventListener('pointermove', (e) => {
  if (isOnHomeScreen() && previewDragActive) {
    const dx = e.clientX - previewLastX;
    previewLastX = e.clientX;
    previewRotY += dx * 0.012;
    previewUserRotatedAt = performance.now();
    return;
  }
  if (!activePointers.has(e.pointerId)) return;
  const prev = activePointers.get(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 1) {
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    const sign = settings.invertDrag ? -1 : 1;
    camYaw -= dx * 0.0068 * settings.sensitivity * sign;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0052 * settings.sensitivity, 0.2, 1.15);
  } else if (activePointers.size === 2) {
    const pts = [...activePointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist > 0) {
      camDistance = THREE.MathUtils.clamp(camDistance - (dist - lastPinchDist) * 0.025, 3.6, 15);
    }
    lastPinchDist = dist;
  }
});

function releasePointer(e) {
  previewDragActive = false;
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = 0;
}
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

window.addEventListener(
  'wheel',
  (e) => {
    if (isOnHomeScreen()) return;
    camDistance = THREE.MathUtils.clamp(camDistance + e.deltaY * 0.005, 3.6, 15);
  },
  { passive: true }
);

levelBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.playUiClick();
    const idx = Number(btn.dataset.level);
    if (mode === 'multi' && roomState?.started) socketClient.selectLevel(idx);
    else if (mode === 'solo') loadLevel(idx);
  });
});

resetBtn.addEventListener('click', () => {
  sound.playReset();
  if (mode === 'multi' && roomState?.started) socketClient.resetLevel();
  else loadLevel(currentLevelIndex);
});

nextBtn.addEventListener('click', () => {
  sound.playUiClick();
  if (mode === 'multi' && roomState?.started) socketClient.nextLevel();
  else loadLevel((currentLevelIndex + 1) % LEVELS.length);
});

// =========================================================
// 8. MAIN LOOP
// =========================================================
const camLookTarget = new THREE.Vector3();
const camDesiredPos = new THREE.Vector3();
let lastTime = performance.now();
let elapsed = 0;

renderHomeHeader();
loadLevel(0);
setHomeTab('play');

// 1-Tap Invite Link (?room=CODE) auto-fills & joins automatically on PC or Android
(() => {
  try {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = (params.get('room') || '').trim().toUpperCase();
    if (inviteCode.length >= 4) {
      joinCodeInput.value = inviteCode;
      window.history.replaceState({}, '', window.location.pathname);
      setTimeout(() => joinRoomBtn.click(), 250);
    }
  } catch {
    // ignore URL parse issues
  }
})();

function getMovementInput() {
  let inputForward = joyY;
  let inputRight = joyX;
  if (keys['KeyW'] || keys['ArrowUp']) inputForward += 1;
  if (keys['KeyS'] || keys['ArrowDown']) inputForward -= 1;
  if (keys['KeyD']) inputRight += 1;
  if (keys['KeyA']) inputRight -= 1;

  const len = Math.hypot(inputForward, inputRight);
  if (len < 0.001) return { moveX: 0, moveZ: 0 };

  const scale = len > 1 ? 1 / len : 1;
  const f = inputForward * scale;
  const r = inputRight * scale;

  return {
    moveX: -Math.sin(camYaw) * f + Math.cos(camYaw) * r,
    moveZ: -Math.cos(camYaw) * f - Math.sin(camYaw) * r
  };
}

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  elapsed += dt;

  const active = players[activePlayerId];
  const levelData = LEVELS[currentLevelIndex];
  const onHome = isOnHomeScreen();

  if (onHome) {
    if (!previewDragActive && performance.now() - previewUserRotatedAt > 2000) {
      previewRotY += dt * 0.28;
    }
    if (heroPreviewMesh) {
      heroPreviewMesh.root.rotation.y = previewRotY;
      heroPreviewMesh.cloakPivot.rotation.x = 0.06 + Math.sin(elapsed * 2.2) * 0.035;
      if (heroPreviewMesh.ponytailPivot) {
        heroPreviewMesh.ponytailPivot.rotation.x = 0.08 + Math.sin(elapsed * 2.4) * 0.05;
      }
      if (heroPreviewMesh.scarfPivot) {
        heroPreviewMesh.scarfPivot.rotation.x = 0.1 + Math.sin(elapsed * 2.8) * 0.07;
      }
      if (heroPreviewMesh.crystalMesh) {
        heroPreviewMesh.crystalMesh.position.y = 0.16 + Math.sin(elapsed * 3.0) * 0.045;
        heroPreviewMesh.crystalMesh.rotation.y = elapsed * 1.8;
      }
      heroPreviewMesh.bodyGroup.position.y = Math.sin(elapsed * 2.1) * 0.015;
    }
    showcase.runeRing.rotation.z = elapsed * 0.45;
    showcase.runeRingMat.opacity = 0.58 + Math.sin(elapsed * 2.5) * 0.16;
    showcase.motePoints.rotation.y = elapsed * 0.04;
    previewLight.position.set(-0.9, 2.7, -2.8);
    previewLight.intensity = 22;
    rimLight.position.set(1.2, 2.8, 2.2);
    rimLight.intensity = 16;
  } else {
    previewLight.intensity = 0;
    rimLight.intensity = 0;
    if (!journalOpen) {
      const orbitSpeed = 2.0;
      if (keys['KeyQ'] || keys['ArrowLeft']) camYaw += orbitSpeed * dt;
      if (keys['KeyE'] || keys['ArrowRight']) camYaw -= orbitSpeed * dt;
    }
  }

  if (mode === 'solo') {
    if (!levelCleared && !journalOpen) levelTime += dt;

    playerOrder.forEach((id) => {
      players[id].moving = false;
    });

    if (!levelCleared && !journalOpen && active) {
      const { moveX, moveZ } = getMovementInput();
      if (Math.hypot(moveX, moveZ) > 0.001) {
        active.x += moveX * PLAYER_SPEED * dt;
        active.z += moveZ * PLAYER_SPEED * dt;
        active.moving = true;
        active.rotY = lerpAngle(active.rotY, Math.atan2(moveX, moveZ), Math.min(1, dt * 12));

        resolvePartnerSeparation(active, players);
        world.crates.forEach((crate) => {
          const prevX = crate.x;
          const prevZ = crate.z;
          pushCrateAndResolve(
            active,
            crate,
            world.crates,
            world.colliders,
            gateOpen,
            players,
            openInnerGates,
            brokenWalls
          );
          if (Math.hypot(crate.x - prevX, crate.z - prevZ) > 0.004) {
            sound.playCrateBump();
          }
        });
        world.colliders.forEach((box) => {
          if (!isColliderActive(box, gateOpen, openInnerGates, brokenWalls)) return;
          resolveCircleBox(active, box);
        });
      }
    }

    playerOrder.forEach((id) => {
      const p = players[id];
      const res = stepPlayerVertical(p, world.crates, dt);
      if (res.landed) {
        p.squashY = 0.78;
        effects.spawnBurst(p.x, p.y + 0.08, p.z, 0x94a3b8, 6);
        if (id === activePlayerId) sound.playFootstep();
      }
      if (!levelCleared && levelTime >= (p.invulnUntil ?? 0)) {
        for (const trap of world.traps) {
          if (isPlayerHitByTrap(p, trap, levelTime)) {
            const dx = p.x - trap.x;
            const dz = p.z - trap.z;
            const len = Math.hypot(dx, dz) || 1;
            p.x += (dx / len) * 1.4;
            p.z += (dz / len) * 1.4;
            p.vy = 5.2;
            p.grounded = false;
            p.invulnUntil = levelTime + 1.15;
            trapHits += 1;
            sound.playRuneFail();
            addShake(0.28);
            effects.spawnBurst(p.x, 0.5, p.z, 0xef4444, 14);
            showToast('Ouch! Spike trap — jump over with Space / Jump!', 'warn');
            break;
          }
        }

        // Instant-respawn hidden pressure traps (Level 2 Sunken Labyrinth)
        for (const pt of world.pressureTraps ?? []) {
          if (isPlayerOnPressureTrap(p, pt)) {
            const spawn = levelData.players.find((s) => s.id === p.id) ?? levelData.players[0];
            effects.spawnBurst(p.x, 0.4, p.z, 0xdc2626, 16);
            p.x = spawn.x;
            p.y = 0;
            p.z = spawn.z;
            p.vy = 0;
            p.grounded = true;
            p.invulnUntil = levelTime + 0.9;
            trapHits += 1;
            sound.playRuneFail();
            vibrate([35, 30, 35]);
            addShake(0.32);
            effects.spawnBurst(p.x, 0.5, p.z, 0xfbbf24, 12);
            showToast('Hidden pressure trap triggered! Respawned at maze start.', 'warn');
            break;
          }
        }

        // Giant swinging ceiling pendulum axes
        for (const axe of world.pendulumAxes ?? []) {
          if (isPlayerHitByAxe(p, axe, levelTime)) {
            const spawn = levelData.players.find((s) => s.id === p.id) ?? levelData.players[0];
            effects.spawnBurst(p.x, 1.1, p.z, 0xef4444, 18);
            p.x = spawn.x;
            p.y = 0;
            p.z = spawn.z;
            p.vy = 0;
            p.grounded = true;
            p.invulnUntil = levelTime + 1.0;
            trapHits += 1;
            sound.playRuneFail();
            vibrate([45, 35, 45]);
            addShake(0.36);
            effects.spawnBurst(p.x, 0.5, p.z, 0xfbbf24, 12);
            showToast('Cut by a swinging axe! Respawned at maze start.', 'warn');
            break;
          }
        }
      }
    });

    const totalPlates = world.plates.length;
    const plateChanges = [];
    world.plates.forEach((pl) => {
      const prev = pl.active;
      pl.active = isPlateTriggered(pl, players, world.crates);
      if (pl.active !== prev) plateChanges.push(pl);
    });
    const activePlateCount = world.plates.filter((p) => p.active).length;
    plateChanges.forEach((pl) => {
      const hasCrate = world.crates.some(
        (c) => Math.hypot(c.x - pl.x, c.z - pl.z) <= pl.radius + 0.15
      );
      if (pl.active && hasCrate) sound.playCrateLock();
      else sound.playPlate(pl.active, activePlateCount, totalPlates);
      if (pl.active) effects.spawnBurst(pl.x, 0.35, pl.z, pl.accentHex, 8);
    });

    (levelData.innerGates ?? []).forEach((g) => {
      if (openInnerGates.has(g.id)) return;
      if (g.bypassPlateIds?.length) {
        const allPressed = g.bypassPlateIds.every((pid) =>
          world.plates.some((pl) => pl.id === pid && pl.active)
        );
        if (allPressed) {
          openInnerGates.add(g.id);
          sound.playInnerGateOpen();
          addShake(0.24);
          effects.spawnBurst(g.x, 1.6, g.z, 0x38bdf8, 20);
          showToast(`${g.label} lowered by the courtyard seals!`, 'success');
        }
      }
    });

    const mainPlates = world.plates.filter((pl) => !pl.forInnerGate);
    const hasFloorGate = Boolean(levelData.floorGate);
    const platesSatisfied = !hasFloorGate && (mainPlates.length === 0 || mainPlates.every((pl) => pl.active));
    const runesSatisfied = !levelData.runeSequence || runeSolved;
    if (!hasFloorGate && !gateOpen && platesSatisfied && runesSatisfied) {
      gateOpen = true;
      if (mainPlates.length > 0 || levelData.runeSequence) {
        sound.playGateOpen();
        addShake(0.28);
        effects.spawnBurst(0, 1.6, world.bounds.innerMinZ, 0x38bdf8, 22);
        showToast('The exit gate has unlocked!', 'success');
      }
    }

    if (gateOpen && !levelCleared) {
      if (playerOrder.every((id) => isPlayerInExit(players[id], levelData))) {
        levelCleared = true;
        sound.playClear();
        showClearScreen();
      }
    }
  } else if (mode === 'multi' && roomState?.started) {
    if (!levelCleared && !journalOpen) {
      const { moveX, moveZ } = getMovementInput();
      socketClient.sendInput(moveX, moveZ);
    } else {
      socketClient.sendInput(0, 0);
    }

    const smooth = Math.min(1, dt * 16);
    // Snap immediately when a multiplayer player respawns far away (e.g., Level 2 pressure trap!)
    const snapDist = 4.5;
    playerOrder.forEach((id) => {
      const p = players[id];
      if (p.targetX !== undefined) {
        if (Math.hypot(p.targetX - p.x, p.targetZ - p.z) > snapDist) {
          p.x = p.targetX;
          p.y = p.targetY ?? 0;
          p.z = p.targetZ;
        } else {
          p.x += (p.targetX - p.x) * smooth;
          p.y += ((p.targetY ?? 0) - (p.y ?? 0)) * smooth;
          p.z += (p.targetZ - p.z) * smooth;
        }
        p.rotY = lerpAngle(p.rotY, p.targetRotY, smooth);
      }
    });

    world.crates.forEach((c) => {
      if (c.targetX !== undefined) {
        const prevX = c.x;
        const prevZ = c.z;
        c.x += (c.targetX - c.x) * smooth;
        c.z += (c.targetZ - c.z) * smooth;
        if (Math.hypot(c.x - prevX, c.z - prevZ) > 0.03) {
          sound.playCrateBump();
        }
      }
    });
  }

  // Sync players, jump height, squash-stretch, cloak, shadow blob & pack lantern
  const hasLantern = inventory.has('sun_lantern');
  playerOrder.forEach((id) => {
    const p = players[id];
    const py = p.y ?? 0;
    const isAirborne = !p.grounded || py > 0.08;
    p.mesh.root.position.set(p.x, 0, p.z);
    p.mesh.root.rotation.y = p.rotY;

    p.squashY = (p.squashY ?? 1) + (1 - (p.squashY ?? 1)) * Math.min(1, dt * 12);
    const invXZ = 1 / Math.sqrt(Math.max(0.5, p.squashY));
    p.mesh.bodyGroup.scale.set(invXZ, p.squashY, invXZ);

    const groundY = getSupportHeight(p, world.crates);
    const heightAbove = Math.max(0, py - groundY);
    const shadowScale = THREE.MathUtils.clamp(1 - heightAbove * 0.25, 0.48, 1);
    p.mesh.shadowBlob.position.y = groundY + 0.035;
    p.mesh.shadowBlob.scale.setScalar(shadowScale);
    p.mesh.shadowBlob.material.opacity = 0.42 * shadowScale;

    if (isAirborne) {
      p.mesh.leftLegPivot.rotation.x = 0.4;
      p.mesh.rightLegPivot.rotation.x = -0.35;
      p.mesh.leftArmPivot.rotation.x = -0.65;
      p.mesh.rightArmPivot.rotation.x = -0.65;
      p.mesh.cloakPivot.rotation.x = 0.34;
      if (p.mesh.ponytailPivot) p.mesh.ponytailPivot.rotation.x = 0.42;
      if (p.mesh.scarfPivot) p.mesh.scarfPivot.rotation.x = 0.5;
      p.mesh.bodyGroup.position.y = py;
    } else if (p.moving) {
      if (id === activePlayerId && !levelCleared && !journalOpen && !onHome) {
        sound.playFootstep();
      }
      p.walkCycle += dt * 11;
      const swing = Math.sin(p.walkCycle) * 0.55;
      p.mesh.leftLegPivot.rotation.x = swing;
      p.mesh.rightLegPivot.rotation.x = -swing;
      p.mesh.leftArmPivot.rotation.x = -swing * 0.8;
      p.mesh.rightArmPivot.rotation.x = swing * 0.8;
      p.mesh.cloakPivot.rotation.x = 0.1 + Math.abs(Math.sin(p.walkCycle)) * 0.12;
      if (p.mesh.ponytailPivot) {
        p.mesh.ponytailPivot.rotation.x = 0.16 + Math.abs(Math.sin(p.walkCycle)) * 0.14;
        p.mesh.ponytailPivot.rotation.z = Math.cos(p.walkCycle) * 0.08;
      }
      if (p.mesh.scarfPivot) {
        p.mesh.scarfPivot.rotation.x = 0.22 + Math.abs(Math.sin(p.walkCycle)) * 0.16;
        p.mesh.scarfPivot.rotation.z = Math.sin(p.walkCycle) * 0.1;
      }
      p.mesh.bodyGroup.position.y = py + Math.abs(Math.sin(p.walkCycle)) * 0.06;
    } else {
      p.mesh.leftLegPivot.rotation.x *= 0.8;
      p.mesh.rightLegPivot.rotation.x *= 0.8;
      p.mesh.leftArmPivot.rotation.x *= 0.8;
      p.mesh.rightArmPivot.rotation.x *= 0.8;
      p.mesh.cloakPivot.rotation.x *= 0.82;
      if (p.mesh.ponytailPivot) {
        p.mesh.ponytailPivot.rotation.x = 0.04 + Math.sin(elapsed * 2.2) * 0.03;
        p.mesh.ponytailPivot.rotation.z *= 0.85;
      }
      if (p.mesh.scarfPivot) {
        p.mesh.scarfPivot.rotation.x = 0.05 + Math.sin(elapsed * 2.5) * 0.04;
        p.mesh.scarfPivot.rotation.z *= 0.85;
      }
      p.mesh.bodyGroup.position.y = py;
    }

    // Floating crystal hover & bob (Rune Scholar)
    if (p.mesh.crystalMesh) {
      p.mesh.crystalMesh.position.y = 0.16 + Math.sin(elapsed * 3.2 + (p.id === 'p3' ? 0 : 1)) * 0.05;
      p.mesh.crystalMesh.rotation.y = elapsed * 2.0;
    }

    // Brighten back lantern / crystal when standing on an active pressure plate (or holding Sun Lantern)
    if (p.mesh.lanternMat) {
      const onActivePlate = world.plates.some(
        (pl) => pl.active && py < 0.5 && Math.hypot(p.x - pl.x, p.z - pl.z) <= pl.radius
      );
      const boost = (onActivePlate ? 0.95 : 0) + (hasLantern ? 0.35 : 0);
      const base = p.mesh.baseLanternIntensity ?? 1.6;
      const targetIntensity = base + boost + Math.sin(elapsed * 5.0) * 0.12;
      p.mesh.lanternMat.emissiveIntensity +=
        (targetIntensity - p.mesh.lanternMat.emissiveIntensity) * Math.min(1, dt * 10);
    }

    const isSelected = id === activePlayerId && !levelCleared && !onHome;
    const isSpeaking = Boolean(p.speaking) && mode === 'multi' && !onHome;
    p.mesh.ring.visible = isSelected || isSpeaking;
    if (p.mesh.ring.visible) {
      p.mesh.ring.rotation.z = elapsed * (isSpeaking ? 3.2 : 1.4);
      const pulse = isSpeaking ? 1.12 + Math.sin(elapsed * 14) * 0.1 : 1;
      p.mesh.ring.scale.set(pulse, pulse, 1);
      const ringMat = p.mesh.ring.material;
      if (ringMat?.color) {
        if (ringMat.userData.baseHex === undefined) ringMat.userData.baseHex = ringMat.color.getHex();
        ringMat.color.setHex(isSpeaking ? 0x4ade80 : ringMat.userData.baseHex);
      }
    }
    if (p.mesh.nameplate) p.mesh.nameplate.visible = !onHome;
  });

  if (active && hasLantern && !onHome) {
    lanternLight.position.set(active.x, (active.y ?? 0) + 1.8, active.z);
    lanternLight.intensity = 14 + Math.sin(elapsed * 8) * 1.8;
  } else {
    lanternLight.intensity = 0;
  }

  world.crates.forEach((c) => {
    c.group.position.set(c.x, 0, c.z);
    const onPlate = world.plates.some(
      (pl) => Math.hypot(c.x - pl.x, c.z - pl.z) <= pl.radius + 0.15
    );
    c.rune.rotation.y = elapsed * (onPlate ? 2.8 : 1.0);
    c.runeMat.emissiveIntensity = onPlate ? 1.8 : 0.25;
    c.runeMat.color.setHex(onPlate ? 0x7dd3fc : 0x94a3b8);
  });

  world.plates.forEach((pl) => {
    const targetPadY = pl.active ? 0.06 : 0.105;
    pl.pad.position.y += (targetPadY - pl.pad.position.y) * Math.min(1, dt * 14);
    pl.padMat.emissiveIntensity = pl.active ? 1.55 : 0.22;
    pl.conduitMat.emissiveIntensity = pl.active ? 1.4 : 0.05;
    pl.conduitMat.color.setHex(pl.active ? pl.accentHex : 0x3b485e);
    pl.crystal.visible = pl.active;
    pl.crystal.rotation.y = elapsed * 2.2;
    pl.crystal.position.y = 0.56 + Math.sin(elapsed * 4) * 0.06;
  });

  world.innerGates.forEach((g) => {
    const isOpen = openInnerGates.has(g.id);
    const targetY = isOpen ? -g.h * 0.55 : g.h * 0.5;
    g.mesh.position.y += (targetY - g.mesh.position.y) * Math.min(1, dt * 5);
    g.mat.emissiveIntensity = isOpen ? 0.1 : 0.65 + Math.sin(elapsed * 2.5) * 0.2;
  });

  world.breakableWalls.forEach((bw) => {
    bw.group.visible = !brokenWalls.has(bw.id);
  });

  world.traps.forEach((tr) => {
    const phase = getTrapPhase(tr, levelTime);
    const targetY = phase === 'active' ? 0.02 : phase === 'warning' ? -0.56 : -0.78;
    tr.spikesGroup.position.y += (targetY - tr.spikesGroup.position.y) * Math.min(1, dt * 16);
    tr.frameMat.emissiveIntensity =
      phase === 'active'
        ? 1.25
        : phase === 'warning'
          ? 0.65 + Math.sin(elapsed * 26) * 0.45
          : 0.08;
  });

  // Animate subtle pulse on hidden pressure traps & giant swinging ceiling axes
  (world.pressureTraps ?? []).forEach((pt, idx) => {
    if (pt.stealth) {
      const hasL = inventory.has('sun_lantern');
      pt.padMat.emissiveIntensity = (hasL ? 0.24 : 0.09) + Math.sin(elapsed * 2.6 + idx) * 0.04;
      pt.runeMat.opacity = (hasL ? 0.32 : 0.14) + Math.sin(elapsed * 2.6 + idx) * 0.06;
    } else {
      pt.padMat.emissiveIntensity = 0.42 + Math.sin(elapsed * 3.4 + idx * 0.7) * 0.16;
      pt.runeMat.opacity = 0.55 + Math.sin(elapsed * 3.4 + idx * 0.7) * 0.25;
    }
  });

  (world.pendulumAxes ?? []).forEach((axe) => {
    const angle = getPendulumAxeAngle(axe, levelTime);
    if (axe.axis === 'x') {
      axe.pivot.rotation.z = angle;
      axe.pivot.rotation.x = 0;
    } else {
      axe.pivot.rotation.x = -angle;
      axe.pivot.rotation.z = 0;
    }
  });

  // Animate Keeper NPC, Riddle Console, Memory Safe & Floor Gate Hatch
  if (world.npc) {
    world.npc.staffOrb.rotation.y = elapsed * 1.8;
    world.npc.marker.position.y = 2.86 + Math.sin(elapsed * 3.8) * 0.1;
    world.npc.marker.rotation.y = elapsed * 2.2;
    const showMarker = levelData.npc?.dialogue
      ? !npcTalked
      : !keyForged && !inventory.has('floor_gate_key');
    world.npc.marker.visible = showMarker;
    world.npc.halo.rotation.z = elapsed * 0.8;
  }
  if (world.riddle) {
    world.riddle.screenMat.emissiveIntensity = riddleSolved ? 0.25 : 0.85 + Math.sin(elapsed * 3) * 0.25;
  }
  if (world.memory) {
    world.memory.safeMat.emissiveIntensity = memorySolved ? 0.25 : 0.8 + Math.sin(elapsed * 3.4) * 0.25;
  }
  if (world.floorGate) {
    const fg = world.floorGate;
    const offset = gateOpen ? fg.radius * 1.55 : fg.radius * 0.49;
    fg.doorL.position.x += (-offset - fg.doorL.position.x) * Math.min(1, dt * 4.5);
    fg.doorR.position.x += (offset - fg.doorR.position.x) * Math.min(1, dt * 4.5);
    fg.seal.visible = !gateOpen;
    fg.seal.rotation.y = elapsed * 2.0;
    fg.pitMat.emissiveIntensity = gateOpen ? 2.2 + Math.sin(elapsed * 4) * 0.4 : 0.6;
  }

  // Guided step-by-step Tutorial Banner on Level 1
  if (levelData.floorGate && !onHome && !levelCleared) {
    const has1 = inventory.has('key_part_1');
    const has2 = inventory.has('key_part_2');
    const hasKey = inventory.has('floor_gate_key') || keyForged;
    let step = '1 / 5';
    let text = 'Walk ahead to The Gatekeeper NPC and press F / Use.';
    if (gateOpen) {
      step = '5 / 5';
      text = 'Step onto the open glowing Floor Gate to descend to Level 2!';
    } else if (hasKey) {
      step = '5 / 5';
      text = 'Use your Forged Gate Key on the Floor Gate behind the Keeper!';
    } else if (has1 && has2) {
      step = '4 / 5';
      text = 'Return to The Gatekeeper to forge both Key Shards into the Gate Key!';
    } else if (has1 || memorySolved) {
      step = '3 / 5';
      text = has1
        ? 'East Chamber: Open the 9-Dot Memory Safe to win Key Shard II!'
        : 'Claim Key Shard II inside the open East Memory Vault!';
    } else if (riddleSolved) {
      step = '2 / 5';
      text = 'Claim Key Shard I behind the lowered West Riddle Gate!';
    } else if (npcTalked) {
      step = '2 / 5';
      text = 'West Chamber: Solve the Gate of Whispers riddle to get Key Shard I!';
    }
    tutorialStepBadgeEl.textContent = `TUTORIAL · ${step}`;
    tutorialStepTextEl.textContent = text;
    tutorialBannerEl.classList.remove('hidden');
  } else {
    tutorialBannerEl.classList.add('hidden');
  }

  // Objective compass arrow (hidden on hard maze Level 2 & never spoils exact rune order)
  if (guideEnabled && !levelData.hideGuide && active && !levelCleared && !onHome) {
    let goal = null;
    if (levelData.floorGate) {
      const has1 = inventory.has('key_part_1');
      const has2 = inventory.has('key_part_2');
      const hasKey = inventory.has('floor_gate_key') || keyForged;
      if (gateOpen || hasKey) {
        goal = { x: levelData.floorGate.x, z: levelData.floorGate.z, color: 0x38bdf8 };
      } else if (!npcTalked || (has1 && has2)) {
        goal = { x: levelData.npc.x, z: levelData.npc.z, color: 0xfbbf24 };
      } else if (!has1) {
        goal = riddleSolved
          ? { x: -10.5, z: -7.8, color: 0x34d399 }
          : { x: levelData.riddlePuzzle.x, z: levelData.riddlePuzzle.z, color: 0x34d399 };
      } else {
        goal = memorySolved
          ? { x: 10.5, z: -7.8, color: 0xa78bfa }
          : { x: levelData.memoryPuzzle.x, z: levelData.memoryPuzzle.z, color: 0xa78bfa };
      }
    } else if (gateOpen) {
      goal = { x: 0, z: world.bounds.innerMinZ - 0.6, color: 0x38bdf8 };
    } else {
      const nextPlate = world.plates.find((pl) => !pl.forInnerGate && !pl.active);
      if (nextPlate) {
        goal = { x: nextPlate.x, z: nextPlate.z, color: nextPlate.accentHex };
      } else if (levelData.runeSequence && !runeSolved) {
        const list = world.runePillars;
        const avgX = list.reduce((s, r) => s + r.x, 0) / list.length;
        const avgZ = list.reduce((s, r) => s + r.z, 0) / list.length;
        goal = { x: avgX, z: avgZ, color: 0xc4b5fd };
      } else {
        const nextItem = world.items.find((it) => !inventory.has(it.id));
        if (nextItem) goal = { x: nextItem.x, z: nextItem.z, color: nextItem.color };
      }
    }

    if (goal && Math.hypot(goal.x - active.x, goal.z - active.z) > 2.2) {
      const angle = Math.atan2(goal.x - active.x, goal.z - active.z);
      compassGroup.visible = true;
      compassGroup.position.set(
        active.x + Math.sin(angle) * 1.18,
        0.24 + Math.sin(elapsed * 4.5) * 0.05,
        active.z + Math.cos(angle) * 1.18
      );
      compassGroup.rotation.y = angle;
      compassCone.material.color.setHex(goal.color);
    } else {
      compassGroup.visible = false;
    }
  } else {
    compassGroup.visible = false;
  }

  if (!onHome) {
    const tText = formatTime(levelTime);
    if (tText !== lastTimerText) {
      lastTimerText = tText;
      timerStatusEl.textContent = tText;
    }
  }

  world.clues.forEach((cl) => {
    const locked = cl.requiresItem && !inventory.has(cl.requiresItem);
    const found = discoveredClues.has(cl.id);
    cl.glyphMat.emissiveIntensity = locked
      ? 0.08
      : found
        ? 0.5
        : 1.0 + Math.sin(elapsed * 3.2) * 0.3;
  });

  world.items.forEach((it) => {
    const taken = inventory.has(it.id);
    it.relic.visible = !taken;
    it.halo.visible = !taken;
    if (!taken) {
      it.relic.rotation.y = elapsed * 1.9;
      it.relic.position.y = 1.28 + Math.sin(elapsed * 3.0) * 0.12;
      it.halo.rotation.z = -elapsed * 1.1;
    }
  });

  world.runePillars.forEach((rp) => {
    const lit = runeSolved || runeProgress.includes(rp.id);
    rp.orb.rotation.y = elapsed * (lit ? 2.6 : 0.9);
    rp.orb.position.y = 1.98 + Math.sin(elapsed * (lit ? 4.2 : 1.8)) * 0.08;
    rp.orbMat.emissiveIntensity = lit ? 1.85 : 0.22;
    rp.ring.material.opacity = lit ? 0.95 : 0.32;
  });

  const targetGateY = gateOpen ? -1.65 : 1.6;
  world.gateMesh.position.y += (targetGateY - world.gateMesh.position.y) * Math.min(1, dt * 4.5);
  world.gateStripeMat.emissiveIntensity = gateOpen ? 1.6 : 0.25;
  world.portalMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 3) * 0.35;
  if (world.portalRing) {
    world.portalRing.rotation.z = elapsed * 0.8;
    world.portalRing.scale.setScalar(0.95 + Math.sin(elapsed * 2.4) * 0.06);
  }

  const prompt = getNearestInteractPrompt();
  if (prompt) {
    interactTextEl.textContent = prompt.text;
    interactPromptEl.classList.remove('hidden');
    touchInteractBtn.disabled = false;
  } else {
    interactPromptEl.classList.add('hidden');
    touchInteractBtn.disabled = true;
  }

  effects.update(dt);
  updateHud();

  if (mapEnabled && !onHome && !pauseOpen && !settingsOpen && world) {
    renderMinimap(minimapCanvas, {
      levelData,
      bounds: world.bounds,
      players,
      activePlayerId,
      crates: world.crates,
      plates: world.plates,
      openInnerGates,
      brokenWalls,
      inventory,
      discoveredClues,
      gateOpen
    });
  }

  world.torches.forEach((t) => {
    const flicker =
      Math.sin(elapsed * 9 + t.phase) * 0.1 + Math.sin(elapsed * 17 + t.phase) * 0.06;
    t.light.intensity = 24 + flicker * 26;
    t.flame.scale.set(1 + flicker * 0.5, 1 + flicker * 0.9, 1 + flicker * 0.5);
  });
  world.motePoints.rotation.y = elapsed * 0.025;

  // Camera framing: dedicated Hero Pedestal on Home Screen, interior-wall-aware follow in gameplay
  const b = world.bounds ?? getLevelBounds(levelData);
  const isLandscape = window.innerWidth > 720;
  const targetX = onHome
    ? isLandscape
      ? -0.78
      : 0
    : active
      ? active.x
      : 0;
  const targetY = onHome
    ? isLandscape
      ? 1.25
      : 0.92
    : 1.35 + (active ? (active.y ?? 0) * 0.55 : 0);
  const targetZ = onHome ? 0 : active ? active.z : 0;

  const dirX = Math.sin(camYaw) * Math.cos(camPitch);
  const dirY = Math.sin(camPitch);
  const dirZ = Math.cos(camYaw) * Math.cos(camPitch);

  const camPad = 0.3;
  let safeDist = camDistance;
  if (!onHome) {
    if (dirX > 0.001) safeDist = Math.min(safeDist, (b.innerMaxX - camPad - targetX) / dirX);
    if (dirX < -0.001) safeDist = Math.min(safeDist, (b.innerMinX + camPad - targetX) / dirX);
    if (dirZ > 0.001) safeDist = Math.min(safeDist, (b.innerMaxZ - camPad - targetZ) / dirZ);
    if (dirZ < -0.001) safeDist = Math.min(safeDist, (b.innerMinZ + camPad - targetZ) / dirZ);
    const maxCamY = levelData.hasRoof ? (levelData.roofHeight ?? 5.4) - 0.65 : 5.4;
    if (dirY > 0.001) safeDist = Math.min(safeDist, (maxCamY - targetY) / dirY);

    const horizLen = Math.hypot(dirX, dirZ);
    if (horizLen > 0.001) {
      const hdx = dirX / horizLen;
      const hdz = dirZ / horizLen;
      const maxHoriz = safeDist * horizLen;
      let bestHoriz = maxHoriz;
      world.colliders.forEach((box) => {
        if (!isColliderActive(box, gateOpen, openInnerGates, brokenWalls)) return;
        if (box.maxX - box.minX < 1.2 && box.maxZ - box.minZ < 1.2) return;
        const hit = rayHitColliderDist(targetX, targetZ, hdx, hdz, box, bestHoriz);
        if (hit < bestHoriz) bestHoriz = Math.max(0.8, hit - 0.38);
      });
      safeDist = Math.min(safeDist, bestHoriz / horizLen);
    }
    safeDist = THREE.MathUtils.clamp(safeDist, 1.0, camDistance);
  }

  camDesiredPos.set(
    targetX + dirX * safeDist,
    targetY + dirY * safeDist,
    targetZ + dirZ * safeDist
  );
  camera.position.lerp(camDesiredPos, Math.min(1, dt * (onHome ? 14 : 10)));

  let shakeX = 0;
  let shakeY = 0;
  if (shakeIntensity > 0.001) {
    shakeX = (Math.random() - 0.5) * shakeIntensity;
    shakeY = (Math.random() - 0.5) * shakeIntensity;
    shakeIntensity *= Math.pow(0.04, dt);
  } else {
    shakeIntensity = 0;
  }

  camLookTarget.set(targetX + shakeX, targetY + shakeY, targetZ);
  camera.lookAt(camLookTarget);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  checkRotateHint();
});
