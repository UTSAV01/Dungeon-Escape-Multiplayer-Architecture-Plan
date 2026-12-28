// Pure player progression, stats, achievements, daily quest, and wardrobe unlock system.
// Zero Three.js or DOM imports so it is cleanly testable in Node.js as well as browsers.
import {
  HEADWEAR_STYLES,
  OUTFIT_COLORS,
  sanitizeAppearance,
  sanitizeName
} from './character.js';

export const SAVE_KEY = 'dungeon_escape_save_v1';
const LEGACY_PROFILE_KEY = 'dungeon_escape_profile';
const LEGACY_BEST_TIMES_KEY = 'dungeon_escape_best_times';

export const ACHIEVEMENTS = [
  {
    id: 'first_escape',
    title: 'First Escape',
    desc: 'Clear any dungeon chamber.',
    xp: 60,
    gold: 50,
    check: (s) => s.chambersCleared >= 1
  },
  {
    id: 'relic_hunter',
    title: 'Relic Hunter',
    desc: 'Collect all 3 unique relics across the dungeon.',
    xp: 90,
    gold: 80,
    check: (s) => s.discoveredRelicIds.length >= 3
  },
  {
    id: 'lore_keeper',
    title: 'Lore Keeper',
    desc: 'Discover at least 3 clue tablets.',
    xp: 70,
    gold: 60,
    check: (s) => s.discoveredClueIds.length >= 3
  },
  {
    id: 'untouchable',
    title: 'Untouchable',
    desc: 'Clear a chamber with 0 spike trap hits.',
    xp: 100,
    gold: 90,
    check: (s) => s.perfectClears >= 1
  },
  {
    id: 'sanctum_victor',
    title: 'Sanctum Victor',
    desc: 'Conquer Level 3: Sanctum of Echoes.',
    xp: 160,
    gold: 150,
    check: (s) => s.bestTimes['3'] !== undefined
  },
  {
    id: 'wall_breaker',
    title: 'Wall Breaker',
    desc: 'Smash a cracked masonry wall with the Pickaxe.',
    xp: 80,
    gold: 75,
    check: (s) => s.wallsSmashed >= 1
  },
  {
    id: 'sky_hopper',
    title: 'Sky Hopper',
    desc: 'Jump 25 times across your adventures.',
    xp: 45,
    gold: 40,
    check: (s) => s.totalJumps >= 25
  },
  {
    id: 'swift_feet',
    title: 'Swift Feet',
    desc: 'Clear any chamber in under 60 seconds.',
    xp: 120,
    gold: 110,
    check: (s) => Object.values(s.bestTimes).some((t) => typeof t === 'number' && t < 60)
  }
];

export const DAILY_QUESTS = [
  { id: 'daily_clear', label: 'Clear a chamber today', target: 1, metric: 'clears', rewardGold: 60, rewardXp: 60 },
  { id: 'daily_jump', label: 'Jump 12 times in chambers', target: 12, metric: 'jumps', rewardGold: 40, rewardXp: 45 },
  { id: 'daily_clue', label: 'Inspect 2 clue tablets', target: 2, metric: 'clues', rewardGold: 50, rewardXp: 55 }
];

export function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyQuest(dateKey = getTodayKey()) {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  return DAILY_QUESTS[hash % DAILY_QUESTS.length];
}

export function getLevelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xp || 0));
  let needed = 120;
  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = 120 + (level - 1) * 50;
  }
  return { level, currentXp: remaining, nextLevelXp: needed };
}

export function createDefaultSave(todayKey = getTodayKey()) {
  return {
    name: 'Explorer',
    appearance: sanitizeAppearance({}),
    xp: 0,
    gold: 120,
    unlockedOutfits: OUTFIT_COLORS.filter((o) => o.cost === 0).map((o) => o.id),
    unlockedHeadwear: HEADWEAR_STYLES.filter((h) => h.cost === 0).map((h) => h.id),
    unlockedAchievements: [],
    stats: {
      chambersCleared: 0,
      perfectClears: 0,
      totalJumps: 0,
      wallsSmashed: 0,
      discoveredRelicIds: [],
      discoveredClueIds: [],
      bestTimes: {}
    },
    daily: {
      date: todayKey,
      progress: 0,
      claimed: false
    }
  };
}

export function normalizeSave(raw, todayKey = getTodayKey()) {
  const base = createDefaultSave(todayKey);
  if (!raw || typeof raw !== 'object') return base;

  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const freeOutfits = OUTFIT_COLORS.filter((o) => o.cost === 0).map((o) => o.id);
  const freeHeadwear = HEADWEAR_STYLES.filter((h) => h.cost === 0).map((h) => h.id);

  const daily = raw.daily && raw.daily.date === todayKey
    ? {
        date: todayKey,
        progress: Number(raw.daily.progress) || 0,
        claimed: Boolean(raw.daily.claimed)
      }
    : { date: todayKey, progress: 0, claimed: false };

  return {
    name: sanitizeName(raw.name, 'Explorer'),
    appearance: sanitizeAppearance(raw.appearance),
    xp: Math.max(0, Number(raw.xp) || 0),
    gold: Math.max(0, Number(raw.gold) || 0),
    unlockedOutfits: Array.from(new Set([...freeOutfits, ...(Array.isArray(raw.unlockedOutfits) ? raw.unlockedOutfits : [])])),
    unlockedHeadwear: Array.from(new Set([...freeHeadwear, ...(Array.isArray(raw.unlockedHeadwear) ? raw.unlockedHeadwear : [])])),
    unlockedAchievements: Array.from(new Set(Array.isArray(raw.unlockedAchievements) ? raw.unlockedAchievements : [])),
    stats: {
      chambersCleared: Math.max(0, Number(stats.chambersCleared) || 0),
      perfectClears: Math.max(0, Number(stats.perfectClears) || 0),
      totalJumps: Math.max(0, Number(stats.totalJumps) || 0),
      wallsSmashed: Math.max(0, Number(stats.wallsSmashed) || 0),
      discoveredRelicIds: Array.from(new Set(Array.isArray(stats.discoveredRelicIds) ? stats.discoveredRelicIds : [])),
      discoveredClueIds: Array.from(new Set(Array.isArray(stats.discoveredClueIds) ? stats.discoveredClueIds : [])),
      bestTimes: stats.bestTimes && typeof stats.bestTimes === 'object' ? { ...stats.bestTimes } : {}
    },
    daily
  };
}

export function loadSave(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const today = getTodayKey();
  if (!storage) return createDefaultSave(today);

  try {
    const raw = storage.getItem(SAVE_KEY);
    if (raw) return normalizeSave(JSON.parse(raw), today);

    // Smooth one-time migration from earlier profile & best times keys
    const legacyProfile = JSON.parse(storage.getItem(LEGACY_PROFILE_KEY) || '{}');
    const legacyTimes = JSON.parse(storage.getItem(LEGACY_BEST_TIMES_KEY) || '{}');
    const migrated = createDefaultSave(today);
    if (legacyProfile?.name) migrated.name = sanitizeName(legacyProfile.name, 'Explorer');
    if (legacyProfile?.appearance) migrated.appearance = sanitizeAppearance(legacyProfile.appearance);
    if (legacyTimes && typeof legacyTimes === 'object') migrated.stats.bestTimes = legacyTimes;
    return migrated;
  } catch {
    return createDefaultSave(today);
  }
}

export function persistSave(save, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}

export function evaluateAchievements(save) {
  const newlyUnlocked = [];
  ACHIEVEMENTS.forEach((ach) => {
    if (save.unlockedAchievements.includes(ach.id)) return;
    if (ach.check(save.stats)) {
      save.unlockedAchievements.push(ach.id);
      save.xp += ach.xp;
      save.gold += ach.gold;
      newlyUnlocked.push(ach);
    }
  });
  return newlyUnlocked;
}

export function bumpDailyMetric(save, metric, amount = 1) {
  const today = getTodayKey();
  if (save.daily.date !== today) {
    save.daily = { date: today, progress: 0, claimed: false };
  }
  const quest = getDailyQuest(today);
  if (quest.metric !== metric || save.daily.claimed) return null;

  save.daily.progress = Math.min(quest.target, save.daily.progress + amount);
  if (save.daily.progress >= quest.target && !save.daily.claimed) {
    save.daily.claimed = true;
    save.gold += quest.rewardGold;
    save.xp += quest.rewardXp;
    return quest;
  }
  return null;
}

export function purchaseWardrobeItem(save, category, itemId) {
  if (category === 'outfit') {
    const def = OUTFIT_COLORS.find((o) => o.id === itemId);
    if (!def) return { ok: false, error: 'Unknown outfit.' };
    if (save.unlockedOutfits.includes(itemId)) return { ok: true, alreadyUnlocked: true };
    if (save.gold < def.cost) return { ok: false, error: `Need ${def.cost}g (you have ${save.gold}g).` };
    save.gold -= def.cost;
    save.unlockedOutfits.push(itemId);
    return { ok: true, item: def };
  }

  if (category === 'headwear') {
    const def = HEADWEAR_STYLES.find((h) => h.id === itemId);
    if (!def) return { ok: false, error: 'Unknown headwear.' };
    if (save.unlockedHeadwear.includes(itemId)) return { ok: true, alreadyUnlocked: true };
    if (save.gold < def.cost) return { ok: false, error: `Need ${def.cost}g (you have ${save.gold}g).` };
    save.gold -= def.cost;
    save.unlockedHeadwear.push(itemId);
    return { ok: true, item: def };
  }

  return { ok: false, error: 'Invalid category.' };
}
