// Persistent user settings for PC & Android comfort.
// Pure ES Module (no Three.js or DOM imports).

export const SETTINGS_KEY = 'dungeon_escape_settings_v1';

export const DEFAULT_SETTINGS = {
  volume: 0.85,
  sensitivity: 1.0,
  invertDrag: false,
  graphics: 'high', // 'high' | 'low'
  joystickScale: 1.0,
  haptics: true
};

export function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeSettings(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    volume: clampNum(r.volume, 0, 1, DEFAULT_SETTINGS.volume),
    sensitivity: clampNum(r.sensitivity, 0.4, 2.0, DEFAULT_SETTINGS.sensitivity),
    invertDrag: Boolean(r.invertDrag),
    graphics: r.graphics === 'low' ? 'low' : 'high',
    joystickScale: clampNum(r.joystickScale, 0.75, 1.35, DEFAULT_SETTINGS.joystickScale),
    haptics: r.haptics === undefined ? DEFAULT_SETTINGS.haptics : Boolean(r.haptics)
  };
}

export function loadSettings(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    return raw ? normalizeSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function persistSettings(settings, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {
    // ignore storage errors
  }
}
