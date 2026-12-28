// Default room bounds fallback (each level now supplies its own custom bounds).
export const ROOM_BOUNDS = {
  innerMinX: -12,
  innerMaxX: 12,
  innerMinZ: -12,
  innerMaxZ: 12,
  exitHalfWidth: 1.65,
  exitTriggerZ: -11.85
};

// Shared explorer slots for 2, 3, or 4 player lobbies.
// Pure data so both browser (Three.js) and server (Node.js) can import it.
export const PARTY_SLOTS = [
  {
    id: 'p1',
    characterId: 'pathfinder',
    archetype: 'Pathfinder',
    gender: 'male',
    accessory: 'lantern_rope',
    label: 'P1 (Teal)',
    tunic: 0x34d399,
    trim: 0x0f766e
  },
  {
    id: 'p2',
    characterId: 'tinkerer',
    archetype: 'Tinkerer',
    gender: 'male',
    accessory: 'scroll_lantern',
    label: 'P2 (Amber)',
    tunic: 0xfbbf24,
    trim: 0xb45309
  },
  {
    id: 'p3',
    characterId: 'scholar',
    archetype: 'Rune Scholar',
    gender: 'female',
    accessory: 'braid_crystal',
    label: 'P3 (Violet)',
    tunic: 0xa78bfa,
    trim: 0x6d28d9
  },
  {
    id: 'p4',
    characterId: 'keykeeper',
    archetype: 'Keykeeper',
    gender: 'female',
    accessory: 'scarf_skeleton_key',
    label: 'P4 (Coral)',
    tunic: 0xfb7185,
    trim: 0xbe123c
  }
];

// Item definitions referenced by level pickups, locked clues, and inner gates.
export const ITEM_DEFS = {
  sun_lantern: {
    id: 'sun_lantern',
    name: 'Sun Lantern',
    color: 0xfbbf24,
    description: 'Reveals hidden sun-etched rune inscriptions in deeper chambers.'
  },
  prism_key: {
    id: 'prism_key',
    name: 'Prism Key',
    color: 0x38bdf8,
    description: 'Unlocks the crystalline Prism Gate inside the Sanctum of Echoes.'
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Iron Pickaxe',
    color: 0xf97316,
    description: 'Smashes cracked masonry walls to reveal secret shortcuts.'
  },
  key_part_1: {
    id: 'key_part_1',
    name: 'Key Shard I (Riddle Half)',
    color: 0x34d399,
    description: 'First half of the Floor Gate Key, won from the West Riddle Chamber.'
  },
  key_part_2: {
    id: 'key_part_2',
    name: 'Key Shard II (Memory Half)',
    color: 0xa78bfa,
    description: 'Second half of the Floor Gate Key, recovered from the East Memory Safe.'
  },
  floor_gate_key: {
    id: 'floor_gate_key',
    name: 'Forged Gate Key',
    color: 0xfbbf24,
    description: 'Forged by the Keeper from both shards. Unlocks the Main Hall Floor Gate!'
  }
};

export const LEVELS = [
  // =========================================================
  // LEVEL 1: Gatekeeper's Hall (30 x 24 — Main Hall + West Riddle + East Memory Safe)
  // Guided tutorial chamber: Talk to NPC -> Solve Riddle Gate -> Key Shard I ->
  // Memory 9-Dot Safe -> Key Shard II -> NPC forges Gate Key -> Open Floor Gate!
  // =========================================================
  {
    id: 1,
    badge: 'LEVEL 1 · TUTORIAL HALL',
    title: "Gatekeeper's Hall",
    hint: 'Speak with the Keeper NPC ahead to learn how to forge the Floor Gate Key.',
    bounds: {
      innerMinX: -15,
      innerMaxX: 15,
      innerMinZ: -12,
      innerMaxZ: 12,
      exitHalfWidth: 1.65,
      exitTriggerZ: -11.85
    },
    players: [
      { id: 'p1', characterId: 'pathfinder', gender: 'male', label: 'P1 (Teal)', tunic: 0x34d399, trim: 0x0f766e, x: -1.6, z: 8.6 },
      { id: 'p2', characterId: 'tinkerer', gender: 'male', label: 'P2 (Amber)', tunic: 0xfbbf24, trim: 0xb45309, x: 1.6, z: 8.6 },
      { id: 'p3', characterId: 'scholar', gender: 'female', label: 'P3 (Violet)', tunic: 0xa78bfa, trim: 0x6d28d9, x: -1.6, z: 10.4 },
      { id: 'p4', characterId: 'keykeeper', gender: 'female', label: 'P4 (Coral)', tunic: 0xfb7185, trim: 0xbe123c, x: 1.6, z: 10.4 }
    ],
    soloPlayerCount: 2,
    walls: [
      // West Chamber divider (wide archway at z: [1.0, 6.2])
      { x: -6.0, z: -5.5, w: 0.9, d: 13.0, h: 3.8 },
      { x: -6.0, z: 9.1, w: 0.9, d: 5.8, h: 3.8 },
      // East Chamber divider (wide archway at z: [1.0, 6.2])
      { x: 6.0, z: -5.5, w: 0.9, d: 13.0, h: 3.8 },
      { x: 6.0, z: 9.1, w: 0.9, d: 5.8, h: 3.8 },
      // West Riddle Gate baffle walls (gate sits at x: -10.5, z: -3.2)
      { x: -13.6, z: -3.2, w: 2.8, d: 0.9, h: 3.6 },
      { x: -7.6, z: -3.2, w: 2.4, d: 0.9, h: 3.6 },
      // East Memory Safe baffle walls (gate sits at x: 10.5, z: -3.2)
      { x: 7.6, z: -3.2, w: 2.4, d: 0.9, h: 3.6 },
      { x: 13.6, z: -3.2, w: 2.8, d: 0.9, h: 3.6 }
    ],
    pillars: [
      { x: -3.2, z: -4.2 },
      { x: 3.2, z: -4.2 },
      { x: -3.2, z: 4.8 },
      { x: 3.2, z: 4.8 }
    ],
    torches: [
      [-14.85, 2.5, -7.2, 'left'],
      [-14.85, 2.5, 4.0, 'left'],
      [14.85, 2.5, -7.2, 'right'],
      [14.85, 2.5, 4.0, 'right'],
      [-5.45, 2.5, -1.6, 'left'],
      [5.45, 2.5, -1.6, 'right']
    ],
    crates: [],
    plates: [],
    clues: [],
    items: [
      {
        id: 'key_part_1',
        x: -10.5,
        z: -7.8,
        color: 0x34d399
      },
      {
        id: 'key_part_2',
        x: 10.5,
        z: -7.8,
        color: 0xa78bfa
      }
    ],
    innerGates: [
      {
        id: 'west_riddle_gate',
        label: 'Riddle Gate',
        x: -10.5,
        z: -3.2,
        w: 3.4,
        d: 0.45,
        h: 3.4,
        color: 0x34d399,
        requiresPuzzle: 'riddle'
      },
      {
        id: 'east_safe_gate',
        label: 'Memory Vault Gate',
        x: 10.5,
        z: -3.2,
        w: 3.4,
        d: 0.45,
        h: 3.4,
        color: 0xa78bfa,
        requiresPuzzle: 'memory'
      }
    ],
    breakableWalls: [],
    traps: [],
    runeSequence: null,
    // Special Level 1 mechanics: NPC Keeper, Riddle Terminal, 9-Dot Memory Safe, & Floor Gate!
    npc: {
      id: 'npc_keeper',
      name: 'The Gatekeeper',
      x: 0,
      z: -1.6
    },
    riddlePuzzle: {
      id: 'l1_riddle',
      gateId: 'west_riddle_gate',
      x: -10.5,
      z: -0.4,
      title: 'Gate of Whispers',
      question: 'I have no voice, yet I answer when you call. The louder you speak, the clearer I return. What am I?',
      options: [
        { id: 'flame', label: 'A Torch Flame' },
        { id: 'echo', label: 'An Echo' },
        { id: 'shadow', label: 'A Shadow' }
      ],
      answerId: 'echo'
    },
    memoryPuzzle: {
      id: 'l1_memory',
      gateId: 'east_safe_gate',
      x: 10.5,
      z: -0.4,
      title: '9-Dot Memory Safe',
      // 3x3 dot indices: 0 1 2 / 3 4 5 / 6 7 8 (drawn in exact order)
      pattern: [0, 1, 4, 7, 8]
    },
    floorGate: {
      id: 'l1_floor_gate',
      x: 0,
      z: -7.6,
      radius: 1.85,
      requiresItem: 'floor_gate_key'
    }
  },

  // =========================================================
  // LEVEL 2: The Sunken Labyrinth (48 x 46 — hard switchback maze w/ roof & swinging axes)
  // Mechanics: Giant ceiling pendulum axes + stealth respawn pressure traps + NO route clues!
  // NPC warns only about traps, axes, and hidden relics (Iron Pickaxe NW, Prism Key NE).
  // =========================================================
  {
    id: 2,
    badge: 'LEVEL 2 · SUNKEN LABYRINTH',
    title: 'The Sunken Labyrinth',
    hint: 'Speak with the Guide for hazard info. Dodge hidden traps and swinging axes to reach the north exit.',
    hasRoof: true,
    roofHeight: 5.4,
    hideGuide: true,
    bounds: {
      innerMinX: -24,
      innerMaxX: 24,
      innerMinZ: -23,
      innerMaxZ: 23,
      exitHalfWidth: 1.65,
      exitTriggerZ: -22.85
    },
    players: [
      { id: 'p1', characterId: 'pathfinder', gender: 'male', label: 'P1 (Teal)', tunic: 0x34d399, trim: 0x0f766e, x: -2.2, z: 20.0 },
      { id: 'p2', characterId: 'tinkerer', gender: 'male', label: 'P2 (Amber)', tunic: 0xfbbf24, trim: 0xb45309, x: 0, z: 20.0 },
      { id: 'p3', characterId: 'scholar', gender: 'female', label: 'P3 (Violet)', tunic: 0xa78bfa, trim: 0x6d28d9, x: 2.2, z: 20.0 },
      { id: 'p4', characterId: 'keykeeper', gender: 'female', label: 'P4 (Coral)', tunic: 0xfb7185, trim: 0xbe123c, x: 0, z: 21.6 }
    ],
    soloPlayerCount: 3,
    walls: [
      // Start Hall divider (z = 16) — single center opening past the Guide NPC
      { x: -13.5, z: 16.0, w: 21.0, d: 0.9, h: 5.2 },
      { x: 13.5, z: 16.0, w: 21.0, d: 0.9, h: 5.2 },

      // Row 1 -> Row 2 (z = 8) — ONLY open far WEST ([-24, -17])
      { x: 3.5, z: 8.0, w: 41.0, d: 0.9, h: 5.2 },

      // Row 2 -> Row 3 (z = 0) — ONLY open far EAST ([16.5, 24])
      { x: -3.75, z: 0.0, w: 40.5, d: 0.9, h: 5.2 },

      // Row 3 -> Row 4 (z = -8) — Gap 1 far WEST (Pickaxe chamber), Gap 2 [-11.5, -4.5] (main path)
      { x: -14.25, z: -8.0, w: 5.5, d: 0.9, h: 5.2 },
      { x: 9.75, z: -8.0, w: 28.5, d: 0.9, h: 5.2 },

      // Row 4 -> Exit Row (z = -16) — opens NW Pickaxe alcove ([-24, -17]), [4.5, 11.5] (to exit) & [16.5, 24] (Prism Key)
      { x: -6.25, z: -16.0, w: 21.5, d: 0.9, h: 5.2 },
      { x: 14.0, z: -16.0, w: 5.0, d: 0.9, h: 5.2 },

      // Vertical baffles & dead-end rooms for authentic hard labyrinth feel
      { x: -17.0, z: -15.5, w: 0.9, d: 15.0, h: 5.2 }, // Seals NW Pickaxe wing from main Row 4/Exit
      { x: 16.5, z: -19.5, w: 0.9, d: 7.0, h: 5.2 },   // Seals NE Prism Key alcove from Exit corridor
      { x: 6.0, z: 12.2, w: 0.9, d: 4.0, h: 5.0 },     // East Row 1 false-branch baffle
      { x: -8.0, z: 3.6, w: 0.9, d: 3.2, h: 5.0 },     // Row 2 zig-zag baffle
      { x: 8.0, z: 4.4, w: 0.9, d: 3.2, h: 5.0 },      // Row 2 zig-zag baffle
      { x: 4.0, z: -4.2, w: 0.9, d: 3.4, h: 5.0 },     // Row 3 zig-zag baffle
      { x: 12.0, z: -3.2, w: 0.9, d: 3.2, h: 5.0 }     // Row 3 zig-zag baffle
    ],
    pillars: [
      { x: 0, z: 4.0 },
      { x: -12.0, z: -4.0 },
      { x: 0, z: -12.0 },
      { x: 12.0, z: 12.0 }
    ],
    torches: [
      [-23.85, 2.6, 12.0, 'left'],
      [-23.85, 2.6, -4.0, 'left'],
      [23.85, 2.6, 4.0, 'right'],
      [23.85, 2.6, -12.0, 'right'],
      [0, 2.6, 15.3, 'left'],
      [0, 2.6, -15.3, 'right']
    ],
    crates: [],
    plates: [],
    clues: [],
    items: [
      {
        id: 'pickaxe',
        x: -20.5,
        z: -19.5,
        color: 0xf97316
      },
      {
        id: 'prism_key',
        x: 20.4,
        z: -19.5,
        color: 0x38bdf8
      }
    ],
    innerGates: [],
    breakableWalls: [],
    traps: [],
    // Giant hanging ceiling axes swinging perpendicular to the corridors!
    // axis: 'z' swings across Z (blocks X corridors), axis: 'x' swings across X (blocks Z corridors)
    pendulumAxes: [
      { id: 'axe_r1_e', x: 14.0, z: 12.0, pivotY: 5.2, length: 4.35, maxAngle: 0.92, speed: 1.85, phase: 0.0, axis: 'z' },
      { id: 'axe_r2_w', x: -11.5, z: 4.0, pivotY: 5.2, length: 4.35, maxAngle: 0.94, speed: 1.75, phase: 0.7, axis: 'z' },
      { id: 'axe_r2_e', x: 4.0, z: 4.0, pivotY: 5.2, length: 4.35, maxAngle: 0.95, speed: 2.05, phase: 2.1, axis: 'z' },
      { id: 'axe_r3_e', x: 10.0, z: -4.0, pivotY: 5.2, length: 4.35, maxAngle: 0.96, speed: 1.9, phase: 1.2, axis: 'z' },
      { id: 'axe_r3_w', x: -4.0, z: -4.0, pivotY: 5.2, length: 4.35, maxAngle: 0.96, speed: 2.15, phase: 3.1, axis: 'z' },
      { id: 'axe_pick', x: -20.5, z: -12.0, pivotY: 5.2, length: 4.35, maxAngle: 0.88, speed: 2.0, phase: 0.4, axis: 'x' },
      { id: 'axe_exit', x: 4.0, z: -19.5, pivotY: 5.2, length: 4.35, maxAngle: 0.92, speed: 2.25, phase: 1.7, axis: 'z' }
    ],
    // Camouflaged hidden pressure traps (blend closely into dark flagstones; NOT shown on mini-map!)
    pressureTraps: [
      { id: 'h2_01', x: -10.5, z: 12.0, half: 0.95, stealth: true },
      { id: 'h2_02', x: 10.0, z: 12.0, half: 1.0, stealth: true },
      { id: 'h2_03', x: 19.5, z: 12.0, half: 1.0, stealth: true },
      { id: 'h2_04', x: -20.5, z: 8.0, half: 0.95, stealth: true },
      { id: 'h2_05', x: -3.5, z: 4.0, half: 0.95, stealth: true },
      { id: 'h2_06', x: 13.0, z: 4.0, half: 0.95, stealth: true },
      { id: 'h2_07', x: 20.0, z: 0.0, half: 0.95, stealth: true },
      { id: 'h2_08', x: 15.5, z: -4.0, half: 0.95, stealth: true },
      { id: 'h2_09', x: -8.0, z: -4.0, half: 0.95, stealth: true },
      { id: 'h2_10', x: -8.0, z: -12.0, half: 0.95, stealth: true },
      { id: 'h2_11', x: 6.5, z: -12.0, half: 0.95, stealth: true },
      { id: 'h2_12', x: 20.4, z: -15.2, half: 0.95, stealth: true }
    ],
    runeSequence: null,
    npc: {
      id: 'npc_maze_guide',
      name: 'Labyrinth Guide',
      x: 0,
      z: 17.6,
      dialogue:
        'You will find no map for the corridors ahead — only danger.\n\n' +
        '• HIDDEN TRAPS: Certain faintly-seamed flagstones are pressure traps. Step on one and you are cast straight back here.\n' +
        '• SWINGING AXES: Massive blades hang from the stone roof above. Study their rhythm — a glancing cut sends you back to the start.\n' +
        '• RELICS: Two treasures lie hidden deep inside the maze: the Iron Pickaxe and the Prism Key. Carry them into the Sanctum below!'
    }
  },

  // =========================================================
  // LEVEL 3: Sanctum of Echoes (30 x 28, grand two-stage finale)
  // Mechanics: Prism Gate (Prism Key OR courtyard crates) + 2 inner crates + 4-rune order
  // =========================================================
  {
    id: 3,
    badge: 'STAGE 4 · LEVEL 3',
    title: 'Sanctum of Echoes',
    hint: 'Unlock the Prism Gate (Key or Courtyard Seals), then seal plates & awaken the 4 runes.',
    bounds: {
      innerMinX: -15,
      innerMaxX: 15,
      innerMinZ: -14,
      innerMaxZ: 14,
      exitHalfWidth: 1.65,
      exitTriggerZ: -13.85
    },
    players: [
      { id: 'p1', characterId: 'pathfinder', gender: 'male', label: 'P1 (Teal)', tunic: 0x34d399, trim: 0x0f766e, x: -3.0, z: 10.4 },
      { id: 'p2', characterId: 'tinkerer', gender: 'male', label: 'P2 (Amber)', tunic: 0xfbbf24, trim: 0xb45309, x: 0, z: 10.4 },
      { id: 'p3', characterId: 'scholar', gender: 'female', label: 'P3 (Violet)', tunic: 0xa78bfa, trim: 0x6d28d9, x: 3.0, z: 10.4 },
      { id: 'p4', characterId: 'keykeeper', gender: 'female', label: 'P4 (Coral)', tunic: 0xfb7185, trim: 0xbe123c, x: 0, z: 12.2 }
    ],
    soloPlayerCount: 3,
    walls: [
      // Grand dividing wall between Outer Courtyard and Inner Sanctum
      // West section leaves a 3.0-unit cracked breakable shortcut wall at x = -11.2
      { x: -13.85, z: 2.0, w: 2.3, d: 1.0, h: 4.0 },
      { x: -5.95, z: 2.0, w: 7.5, d: 1.0, h: 4.0 },
      { x: 8.6, z: 2.0, w: 12.8, d: 1.0, h: 4.0 }
    ],
    pillars: [
      { x: -7.8, z: -6.0 },
      { x: 7.8, z: -6.0 },
      { x: -11.5, z: 9.2 },
      { x: 11.5, z: 9.2 }
    ],
    torches: [
      [-14.9, 2.5, -6.2, 'left'],
      [-14.9, 2.5, 6.8, 'left'],
      [14.9, 2.5, -6.2, 'right'],
      [14.9, 2.5, 6.8, 'right'],
      [-2.8, 2.6, 2.7, 'left'],
      [2.8, 2.6, 2.7, 'right']
    ],
    crates: [
      // Outer Courtyard bypass crates (open Prism Gate if you lack the Prism Key)
      { id: 'l3_out_l', x: -7.6, z: 8.6, half: 0.6 },
      { id: 'l3_out_r', x: 7.6, z: 8.6, half: 0.6 },
      // Inner Sanctum seal crates
      { id: 'l3_in_l', x: -11.2, z: -1.4, half: 0.6 },
      { id: 'l3_in_r', x: 11.2, z: -1.4, half: 0.6 }
    ],
    plates: [
      // Inner Sanctum main exit plates
      {
        id: 'l3_in_pl_l',
        x: -11.2,
        z: -9.6,
        color: 0x34d399,
        conduits: [
          [-11.2, -10.8, 0.22, 2.6],
          [-6.1, -12.0, 10.4, 0.22],
          [-0.95, -13.0, 0.22, 2.1]
        ]
      },
      {
        id: 'l3_in_pl_r',
        x: 11.2,
        z: -9.6,
        color: 0xfbbf24,
        conduits: [
          [11.2, -10.8, 0.22, 2.6],
          [6.1, -12.0, 10.4, 0.22],
          [0.95, -13.0, 0.22, 2.1]
        ]
      },
      // Courtyard bypass plates tied to the Prism Gate
      {
        id: 'l3_out_pl_l',
        x: -5.2,
        z: 5.2,
        color: 0x38bdf8,
        forInnerGate: 'prism_gate',
        conduits: [
          [-3.2, 5.2, 4.1, 0.22],
          [-1.2, 3.6, 0.22, 3.4]
        ]
      },
      {
        id: 'l3_out_pl_r',
        x: 5.2,
        z: 5.2,
        color: 0x38bdf8,
        forInnerGate: 'prism_gate',
        conduits: [
          [3.2, 5.2, 4.1, 0.22],
          [1.2, 3.6, 0.22, 3.4]
        ]
      }
    ],
    clues: [
      {
        id: 'l3_gate_note',
        title: 'Prism Archway Plaque',
        text: 'Use the Prism Key from the Relic Vault to shatter this barrier, OR push both courtyard crates onto the blue seals.',
        x: -3.2,
        z: 4.0,
        color: 0x38bdf8
      },
      {
        id: 'l3_riddle',
        title: 'Sanctum Echo Stone',
        text: 'Four echoes break the final seal: start with Dusk (VIOLET), then Dawn (ROSE), Flame (AMBER), and Tide (TEAL).',
        x: 0,
        z: -5.6,
        color: 0xc4b5fd
      },
      {
        id: 'l3_sun_confirm',
        title: 'Lantern-Revealed Cipher',
        text: 'Your Sun Lantern exposes the exact sequence carved beneath the stone: VIOLET → ROSE → AMBER → TEAL.',
        x: 0,
        z: -2.2,
        color: 0xfbbf24,
        requiresItem: 'sun_lantern'
      }
    ],
    items: [],
    innerGates: [
      {
        id: 'prism_gate',
        label: 'Prism Gate',
        x: 0,
        z: 2.0,
        w: 4.4,
        d: 0.45,
        h: 3.6,
        color: 0x38bdf8,
        requiresItem: 'prism_key',
        bypassPlateIds: ['l3_out_pl_l', 'l3_out_pl_r']
      }
    ],
    breakableWalls: [
      {
        id: 'l3_west_crack',
        label: 'Cracked Wall',
        x: -11.2,
        z: 2.0,
        w: 3.0,
        d: 1.0,
        h: 4.0,
        requiresItem: 'pickaxe'
      }
    ],
    traps: [
      { id: 'l3_spike_l', x: -4.4, z: -5.9, half: 0.95, cycleSec: 3.0, activeSec: 1.05, phaseSec: 0 },
      { id: 'l3_spike_r', x: 4.4, z: -5.9, half: 0.95, cycleSec: 3.0, activeSec: 1.05, phaseSec: 1.5 },
      { id: 'l3_spike_n', x: 0, z: -10.2, half: 0.95, cycleSec: 3.2, activeSec: 1.05, phaseSec: 0.8 }
    ],
    runeSequence: {
      id: 'l3_runes',
      order: ['violet', 'rose', 'amber', 'teal'],
      pillars: [
        { id: 'violet', label: 'Violet Rune', color: 0xa78bfa, x: -4.4, z: -3.2 },
        { id: 'teal', label: 'Teal Rune', color: 0x34d399, x: 4.4, z: -3.2 },
        { id: 'amber', label: 'Amber Rune', color: 0xfbbf24, x: -4.4, z: -8.6 },
        { id: 'rose', label: 'Rose Rune', color: 0xfb7185, x: 4.4, z: -8.6 }
      ]
    }
  }
];
