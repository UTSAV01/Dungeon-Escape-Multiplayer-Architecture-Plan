// Pure character customization schema shared by browser client AND Node.js server.
// Zero Three.js or DOM imports.

export const ARCHETYPES = [
  { id: 'pathfinder', label: 'Pathfinder' },
  { id: 'tinkerer', label: 'Tinkerer' },
  { id: 'scholar', label: 'Scholar' },
  { id: 'keykeeper', label: 'Keykeeper' }
];

export const BODY_TYPES = [
  { id: 'slim', label: 'Slim', shoulderScale: 0.88, torsoScale: 0.88, hipScale: 0.92, heightScale: 1.0 },
  { id: 'balanced', label: 'Balanced', shoulderScale: 1.0, torsoScale: 1.0, hipScale: 1.0, heightScale: 1.0 },
  { id: 'broad', label: 'Broad', shoulderScale: 1.18, torsoScale: 1.15, hipScale: 1.06, heightScale: 1.04 }
];

export const GENDERS = [
  { id: 'neutral', label: 'Adventurer' },
  { id: 'masculine', label: 'Masculine' },
  { id: 'feminine', label: 'Feminine' }
];

export const SKIN_TONES = [
  { id: 'porcelain', label: 'Porcelain', hex: 0xfad7c0 },
  { id: 'warm', label: 'Warm', hex: 0xf2c58a },
  { id: 'honey', label: 'Honey', hex: 0xdca46e },
  { id: 'bronze', label: 'Bronze', hex: 0xb57c4b },
  { id: 'umber', label: 'Umber', hex: 0x8d5524 },
  { id: 'espresso', label: 'Espresso', hex: 0x5c3821 }
];

export const EYE_COLORS = [
  { id: 'hazel', label: 'Hazel', hex: 0x7c5a32 },
  { id: 'emerald', label: 'Emerald', hex: 0x10b981 },
  { id: 'sapphire', label: 'Sapphire', hex: 0x2563eb },
  { id: 'amber', label: 'Amber', hex: 0xd97706 },
  { id: 'steel', label: 'Steel', hex: 0x64748b },
  { id: 'violet', label: 'Violet', hex: 0x7c3aed }
];

export const HAIR_STYLES = [
  { id: 'short', label: 'Short' },
  { id: 'bob', label: 'Bob' },
  { id: 'long', label: 'Long' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'curly', label: 'Curly' },
  { id: 'braid', label: 'Braid' },
  { id: 'none', label: 'None' }
];

export const HAIR_COLORS = [
  { id: 'espresso', label: 'Dark Brown', hex: 0x3b261b },
  { id: 'chestnut', label: 'Chestnut', hex: 0x6f432a },
  { id: 'blonde', label: 'Golden', hex: 0xd8a84e },
  { id: 'auburn', label: 'Auburn', hex: 0x9b3b24 },
  { id: 'raven', label: 'Raven', hex: 0x1e2430 },
  { id: 'silver', label: 'Silver', hex: 0xcbd5e1 }
];

export const HEADWEAR_STYLES = [
  { id: 'hood', label: 'Hood', cost: 0 },
  { id: 'wizard_hat', label: 'Hat', cost: 0 },
  { id: 'goggles', label: 'Goggles', cost: 0 },
  { id: 'circlet', label: 'Circlet', cost: 90 },
  { id: 'none', label: 'None', cost: 0 }
];

export const OUTFIT_COLORS = [
  { id: 'teal', label: 'Teal', tunic: 0x34d399, trim: 0x0f766e, cost: 0 },
  { id: 'amber', label: 'Amber', tunic: 0xfbbf24, trim: 0xb45309, cost: 0 },
  { id: 'violet', label: 'Violet', tunic: 0xa78bfa, trim: 0x6d28d9, cost: 0 },
  { id: 'rose', label: 'Rose', tunic: 0xfb7185, trim: 0xbe123c, cost: 0 },
  { id: 'cobalt', label: 'Cobalt', tunic: 0x60a5fa, trim: 0x1d4ed8, cost: 75 },
  { id: 'crimson', label: 'Crimson', tunic: 0xf87171, trim: 0x991b1b, cost: 110 }
];

export function findById(list, id, fallback = list[0]) {
  return list.find((item) => item.id === id) ?? fallback;
}

export function sanitizeName(raw, fallback = 'Explorer') {
  const cleaned = String(raw ?? '')
    .replace(/[^\w\s\-']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  return cleaned || fallback;
}

export function sanitizeAppearance(raw = {}, fallbackTunic = null, fallbackTrim = null) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const outfitByTunic =
    fallbackTunic !== null ? OUTFIT_COLORS.find((o) => o.tunic === fallbackTunic) : null;

  const defaultOutfit = outfitByTunic ?? OUTFIT_COLORS[0];
  const outfit = findById(OUTFIT_COLORS, r.outfitColor, defaultOutfit);

  const validChar = ARCHETYPES.find((a) => a.id === r.characterId)?.id ?? null;

  return {
    characterId: validChar,
    bodyType: findById(BODY_TYPES, r.bodyType, BODY_TYPES[1]).id,
    gender: findById(GENDERS, r.gender, GENDERS[0]).id,
    skinTone: findById(SKIN_TONES, r.skinTone, SKIN_TONES[1]).id,
    eyeColor: findById(EYE_COLORS, r.eyeColor, EYE_COLORS[0]).id,
    hairStyle: findById(HAIR_STYLES, r.hairStyle, HAIR_STYLES[0]).id,
    hairColor: findById(HAIR_COLORS, r.hairColor, HAIR_COLORS[0]).id,
    headwear: findById(HEADWEAR_STYLES, r.headwear, HEADWEAR_STYLES[0]).id,
    outfitColor: outfit.id,
    tunic: typeof outfit.tunic === 'number' ? outfit.tunic : (fallbackTunic ?? OUTFIT_COLORS[0].tunic),
    trim: typeof outfit.trim === 'number' ? outfit.trim : (fallbackTrim ?? OUTFIT_COLORS[0].trim)
  };
}

export function appearanceKey(appearance) {
  if (!appearance) return '';
  return [
    appearance.characterId || '',
    appearance.bodyType,
    appearance.gender,
    appearance.skinTone,
    appearance.eyeColor || '',
    appearance.hairStyle,
    appearance.hairColor,
    appearance.headwear,
    appearance.outfitColor
  ].join('|');
}

export function randomAppearance() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)].id;
  return sanitizeAppearance({
    bodyType: pick(BODY_TYPES),
    gender: pick(GENDERS),
    skinTone: pick(SKIN_TONES),
    eyeColor: pick(EYE_COLORS),
    hairStyle: pick(HAIR_STYLES),
    hairColor: pick(HAIR_COLORS),
    headwear: pick(HEADWEAR_STYLES),
    outfitColor: pick(OUTFIT_COLORS)
  });
}
