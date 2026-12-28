import { LEVELS, PARTY_SLOTS, ITEM_DEFS } from '../src/game/levels.js';
import { sanitizeAppearance, sanitizeName } from '../src/game/character.js';
import {
  PLAYER_RADIUS,
  PLAYER_SPEED,
  PLAYER_JUMP_VEL,
  PLATE_RADIUS,
  INTERACT_RADIUS,
  clamp,
  getLevelColliders,
  isColliderActive,
  isPlayerHitByTrap,
  isPlayerHitByAxe,
  isPlayerOnPressureTrap,
  isPlayerInExit,
  isPlateTriggered,
  pushCrateAndResolve,
  resolveCircleBox,
  resolvePartnerSeparation,
  stepPlayerVertical
} from '../src/game/collision.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.socketToRoom = new Map();
  }

  generateCode() {
    let code = '';
    do {
      code = '';
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  getRoomBySocket(socketId) {
    const code = this.socketToRoom.get(socketId);
    return code ? this.rooms.get(code) ?? null : null;
  }

  pushNotice(room, text, tone = 'info') {
    room.noticeSeq += 1;
    room.lastNotice = { seq: room.noticeSeq, text, tone };
  }

  createRoom(hostSocketId, requestedSize, profile = null) {
    this.leaveRoom(hostSocketId);

    const partySize = clamp(Math.round(Number(requestedSize) || 2), 2, 4);
    const code = this.generateCode();

    const room = {
      code,
      partySize,
      hostSocketId,
      started: false,
      levelIndex: 0,
      colliders: [],
      crates: [],
      plates: [],
      openInnerGates: new Set(),
      brokenWalls: new Set(),
      riddleSolved: false,
      memorySolved: false,
      npcTalked: false,
      keyForged: false,
      runeProgress: [],
      runeSolved: false,
      levelTime: 0,
      trapHits: 0,
      // Party-wide carry-over state that persists across levels!
      inventory: new Set(),
      discoveredClues: new Map(),
      noticeSeq: 0,
      lastNotice: null,
      gateOpen: false,
      levelCleared: false,
      players: new Map()
    };

    this.rooms.set(code, room);
    this.initLevelState(room, 0);
    this.addPlayerToRoom(room, hostSocketId, profile);
    return room;
  }

  joinRoom(socketId, rawCode, profile = null) {
    const code = String(rawCode || '').trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { error: `No lobby found with code "${code}".` };
    if (room.players.size >= room.partySize) {
      return { error: `Lobby ${code} is already full (${room.partySize} / ${room.partySize}).` };
    }

    this.leaveRoom(socketId);
    const player = this.addPlayerToRoom(room, socketId, profile);
    return { room, player };
  }

  addPlayerToRoom(room, socketId, profile = null) {
    const usedIds = new Set([...room.players.values()].map((p) => p.id));
    const slot = PARTY_SLOTS.find((s) => !usedIds.has(s.id)) ?? PARTY_SLOTS[0];
    const levelData = LEVELS[room.levelIndex];
    const spawn = levelData.players.find((p) => p.id === slot.id) ?? levelData.players[0];

    const customName = sanitizeName(profile?.name, slot.label);
    const appearance = sanitizeAppearance(profile?.appearance, slot.tunic, slot.trim);

    const player = {
      socketId,
      id: slot.id,
      characterId: appearance.characterId ?? slot.characterId,
      voiceActive: false,
      speaking: false,
      label: customName,
      tunic: appearance.tunic,
      trim: appearance.trim,
      appearance,
      x: spawn.x,
      y: 0,
      z: spawn.z,
      vy: 0,
      grounded: true,
      invulnUntil: 0,
      rotY: Math.PI,
      radius: PLAYER_RADIUS,
      moving: false,
      inputX: 0,
      inputZ: 0
    };

    room.players.set(socketId, player);
    this.socketToRoom.set(socketId, room.code);
    return player;
  }

  leaveRoom(socketId) {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(code);
    if (!room) return null;

    room.players.delete(socketId);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { code, deleted: true, room: null };
    }

    if (room.hostSocketId === socketId) {
      room.hostSocketId = room.players.keys().next().value;
    }

    this.evaluatePuzzleState(room);
    return { code, deleted: false, room };
  }

  initLevelState(room, levelIndex) {
    const safeIndex = clamp(Math.round(Number(levelIndex) || 0), 0, LEVELS.length - 1);
    const levelData = LEVELS[safeIndex];

    room.levelIndex = safeIndex;
    room.colliders = getLevelColliders(levelData);
    room.crates = levelData.crates.map((c) => ({
      id: c.id,
      x: c.x,
      z: c.z,
      half: c.half
    }));
    room.plates = levelData.plates.map((p) => ({
      id: p.id,
      x: p.x,
      z: p.z,
      radius: PLATE_RADIUS,
      forInnerGate: p.forInnerGate ?? null,
      active: false
    }));
    room.openInnerGates = new Set();
    room.brokenWalls = new Set();
    room.riddleSolved = !levelData.riddlePuzzle;
    room.memorySolved = !levelData.memoryPuzzle;
    room.npcTalked = false;
    room.keyForged = false;
    room.runeProgress = [];
    room.runeSolved = !levelData.runeSequence;
    room.levelTime = 0;
    room.trapHits = 0;
    room.gateOpen = false;
    room.levelCleared = false;

    room.players.forEach((player) => {
      const spawn = levelData.players.find((p) => p.id === player.id) ?? levelData.players[0];
      player.x = spawn.x;
      player.y = 0;
      player.z = spawn.z;
      player.vy = 0;
      player.grounded = true;
      player.invulnUntil = 0;
      player.rotY = Math.PI;
      player.moving = false;
      player.inputX = 0;
      player.inputZ = 0;
    });
  }

  startGame(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return { error: 'You are not in a lobby.' };
    if (room.hostSocketId !== socketId) return { error: 'Only the host can start the game.' };

    room.started = true;
    room.inventory = new Set();
    room.discoveredClues = new Map();
    this.initLevelState(room, 0);
    return { room };
  }

  newRun(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    room.inventory = new Set();
    room.discoveredClues = new Map();
    this.initLevelState(room, 0);
    this.pushNotice(room, 'Started a fresh run from Level 1.', 'info');
    return room;
  }

  setVoiceState(socketId, { voiceActive, speaking } = {}) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    const player = room.players.get(socketId);
    if (!player) return null;
    if (voiceActive !== undefined) player.voiceActive = Boolean(voiceActive);
    if (speaking !== undefined) player.speaking = Boolean(speaking);
    if (!player.voiceActive) player.speaking = false;
    return room;
  }

  customizePlayer(socketId, profile = null) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    const player = room.players.get(socketId);
    if (!player) return null;
    const slot = PARTY_SLOTS.find((s) => s.id === player.id) ?? PARTY_SLOTS[0];
    player.label = sanitizeName(profile?.name, slot.label);
    player.appearance = sanitizeAppearance(profile?.appearance, player.tunic, player.trim);
    player.characterId = player.appearance.characterId ?? slot.characterId;
    player.tunic = player.appearance.tunic;
    player.trim = player.appearance.trim;
    return room;
  }

  setPlayerInput(socketId, input) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return;
    const player = room.players.get(socketId);
    if (!player) return;

    let moveX = Number(input?.moveX) || 0;
    let moveZ = Number(input?.moveZ) || 0;
    const len = Math.hypot(moveX, moveZ);

    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    player.inputX = len > 0.001 ? moveX : 0;
    player.inputZ = len > 0.001 ? moveZ : 0;
  }

  jump(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return;
    const player = room.players.get(socketId);
    if (!player || !player.grounded) return;
    player.vy = PLAYER_JUMP_VEL;
    player.grounded = false;
  }

  solveRiddle(socketId, optionId) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return { ok: false };
    const rp = LEVELS[room.levelIndex].riddlePuzzle;
    if (!rp) return { ok: false };
    if (room.riddleSolved) return { ok: true, room };
    if (optionId !== rp.answerId) {
      this.pushNotice(room, 'Not quite! Read the riddle carefully and try again.', 'warn');
      return { ok: false, room };
    }
    room.riddleSolved = true;
    room.openInnerGates.add(rp.gateId);
    this.pushNotice(room, 'Riddle solved! The West Riddle Gate lowered — claim Key Shard I!', 'success');
    return { ok: true, room };
  }

  solveMemory(socketId, pattern) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return { ok: false };
    const mp = LEVELS[room.levelIndex].memoryPuzzle;
    if (!mp) return { ok: false };
    if (room.memorySolved) return { ok: true, room };
    const given = Array.isArray(pattern) ? pattern.map(Number) : [];
    const expected = mp.pattern;
    const match =
      given.length === expected.length && given.every((v, i) => v === expected[i]);
    if (!match) {
      this.pushNotice(room, 'Wrong dot pattern! Watch the safe sequence and try again.', 'warn');
      return { ok: false, room };
    }
    room.memorySolved = true;
    room.openInnerGates.add(mp.gateId);
    this.pushNotice(room, 'Memory Safe unlocked! Claim Key Shard II inside!', 'success');
    return { ok: true, room };
  }

  npcAction(socketId, action) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return null;
    if (action === 'talk') {
      room.npcTalked = true;
      return room;
    }
    if (action === 'forge') {
      if (room.inventory.has('key_part_1') && room.inventory.has('key_part_2')) {
        room.inventory.delete('key_part_1');
        room.inventory.delete('key_part_2');
        room.inventory.add('floor_gate_key');
        // Gift the Sun Lantern so the party can reveal hidden scripts in Level 2+
        room.inventory.add('sun_lantern');
        room.keyForged = true;
        this.pushNotice(room, 'Forged Gate Key + Sun Lantern acquired! Unlock the Floor Gate!', 'item');
      }
      return room;
    }
    return null;
  }

  interact(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room || !room.started || room.levelCleared) return null;
    const player = room.players.get(socketId);
    if (!player) return null;

    const levelData = LEVELS[room.levelIndex];
    const candidates = [];

    // 1. Uncollected carry-over items
    (levelData.items ?? []).forEach((it) => {
      if (room.inventory.has(it.id)) return;
      const dist = Math.hypot(player.x - it.x, player.z - it.z);
      if (dist <= INTERACT_RADIUS) {
        candidates.push({ type: 'item', dist, data: it });
      }
    });

    // 2. Clue tablets
    (levelData.clues ?? []).forEach((cl) => {
      const dist = Math.hypot(player.x - cl.x, player.z - cl.z);
      if (dist <= INTERACT_RADIUS) {
        candidates.push({ type: 'clue', dist, data: cl });
      }
    });

    // 3. Locked interior gates (e.g., Prism Gate)
    (levelData.innerGates ?? []).forEach((g) => {
      if (room.openInnerGates.has(g.id)) return;
      const dist = Math.hypot(player.x - g.x, player.z - g.z);
      if (dist <= INTERACT_RADIUS + 0.9) {
        candidates.push({ type: 'innerGate', dist, data: g });
      }
    });

    // 3b. Cracked breakable walls (Iron Pickaxe)
    (levelData.breakableWalls ?? []).forEach((bw) => {
      if (room.brokenWalls.has(bw.id)) return;
      const dist = Math.hypot(player.x - bw.x, player.z - bw.z);
      if (dist <= INTERACT_RADIUS + 0.9) {
        candidates.push({ type: 'breakableWall', dist, data: bw });
      }
    });

    // 3c. Level 1 Floor Gate hatch (requires Forged Gate Key)
    if (levelData.floorGate && !room.gateOpen) {
      const fg = levelData.floorGate;
      const dist = Math.hypot(player.x - fg.x, player.z - fg.z);
      if (dist <= fg.radius + 1.0) {
        candidates.push({ type: 'floorGate', dist, data: fg });
      }
    }

    // 4. Rune sequence pillars
    if (levelData.runeSequence && !room.runeSolved) {
      levelData.runeSequence.pillars.forEach((rp) => {
        const dist = Math.hypot(player.x - rp.x, player.z - rp.z);
        if (dist <= INTERACT_RADIUS) {
          candidates.push({ type: 'rune', dist, data: rp });
        }
      });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    const target = candidates[0];

    if (target.type === 'item') {
      const def = ITEM_DEFS[target.data.id];
      room.inventory.add(target.data.id);
      this.pushNotice(room, `${player.label} found ${def?.name ?? target.data.id}! (Added to Satchel)`, 'item');
      return room;
    }

    if (target.type === 'clue') {
      const cl = target.data;
      if (cl.requiresItem && !room.inventory.has(cl.requiresItem)) {
        const needed = ITEM_DEFS[cl.requiresItem]?.name ?? cl.requiresItem;
        this.pushNotice(room, `Too faint to read — requires ${needed}.`, 'warn');
        return room;
      }
      room.discoveredClues.set(cl.id, {
        id: cl.id,
        title: cl.title,
        text: cl.text,
        color: cl.color,
        levelId: levelData.id
      });
      this.pushNotice(room, `Clue recorded: ${cl.title} (Press J for Journal)`, 'clue');
      return room;
    }

    if (target.type === 'innerGate') {
      const g = target.data;
      if (g.requiresItem && room.inventory.has(g.requiresItem)) {
        const itemName = ITEM_DEFS[g.requiresItem]?.name ?? g.requiresItem;
        room.openInnerGates.add(g.id);
        this.pushNotice(room, `${player.label} unlocked ${g.label} with ${itemName}!`, 'success');
      } else {
        const needed = ITEM_DEFS[g.requiresItem]?.name ?? g.requiresItem;
        this.pushNotice(room, `${g.label} is sealed. Use ${needed} or press the courtyard seals.`, 'warn');
      }
      return room;
    }

    if (target.type === 'floorGate') {
      const fg = target.data;
      if (room.inventory.has(fg.requiresItem)) {
        room.gateOpen = true;
        this.pushNotice(room, `${player.label} unlocked the Floor Gate! Step inside to descend!`, 'success');
      } else {
        this.pushNotice(room, 'The Floor Gate is sealed. Combine both Key Shards at the Keeper NPC!', 'warn');
      }
      return room;
    }

    if (target.type === 'breakableWall') {
      const bw = target.data;
      if (bw.requiresItem && room.inventory.has(bw.requiresItem)) {
        const itemName = ITEM_DEFS[bw.requiresItem]?.name ?? bw.requiresItem;
        room.brokenWalls.add(bw.id);
        this.pushNotice(room, `${player.label} smashed ${bw.label} with ${itemName}!`, 'success');
      } else {
        const needed = ITEM_DEFS[bw.requiresItem]?.name ?? bw.requiresItem;
        this.pushNotice(room, `${bw.label} looks brittle — bring an ${needed} to break it.`, 'warn');
      }
      return room;
    }

    if (target.type === 'rune') {
      const rp = target.data;
      const order = levelData.runeSequence.order;
      const expected = order[room.runeProgress.length];
      if (room.runeProgress.includes(rp.id)) return room;

      if (rp.id === expected) {
        room.runeProgress.push(rp.id);
        if (room.runeProgress.length === order.length) {
          room.runeSolved = true;
          this.pushNotice(room, 'All runes awakened in harmony!', 'success');
        } else {
          this.pushNotice(room, `${rp.label} awakened (${room.runeProgress.length}/${order.length}).`, 'clue');
        }
      } else {
        room.runeProgress = [];
        this.pushNotice(room, `Wrong order! ${rp.label} faded — runes reset.`, 'warn');
      }
      this.evaluatePuzzleState(room);
      return room;
    }

    return null;
  }

  selectLevel(socketId, levelIndex) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    this.initLevelState(room, levelIndex);
    return room;
  }

  resetLevel(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    this.initLevelState(room, room.levelIndex);
    return room;
  }

  nextLevel(socketId) {
    const room = this.getRoomBySocket(socketId);
    if (!room) return null;
    const nextIndex = (room.levelIndex + 1) % LEVELS.length;
    // Wrapping from Level 3 back to Level 1 keeps satchel intact unless user hits New Run
    this.initLevelState(room, nextIndex);
    return room;
  }

  evaluatePuzzleState(room) {
    const playerList = [...room.players.values()];
    if (playerList.length === 0) return;

    const levelData = LEVELS[room.levelIndex];

    room.plates.forEach((plate) => {
      plate.active = isPlateTriggered(plate, playerList, room.crates);
    });

    // Check bypass plates for locked interior gates
    (levelData.innerGates ?? []).forEach((g) => {
      if (room.openInnerGates.has(g.id)) return;
      if (g.bypassPlateIds?.length) {
        const allPressed = g.bypassPlateIds.every((pid) =>
          room.plates.some((pl) => pl.id === pid && pl.active)
        );
        if (allPressed) {
          room.openInnerGates.add(g.id);
          this.pushNotice(room, `${g.label} lowered by the courtyard seals!`, 'success');
        }
      }
    });

    const mainPlates = room.plates.filter((pl) => !pl.forInnerGate);
    const hasFloorGate = Boolean(levelData.floorGate);
    const platesSatisfied = !hasFloorGate && (mainPlates.length === 0 || mainPlates.every((pl) => pl.active));
    const runesSatisfied = !levelData.runeSequence || room.runeSolved;

    if (!hasFloorGate && !room.gateOpen && platesSatisfied && runesSatisfied) {
      room.gateOpen = true;
      if (mainPlates.length > 0 || levelData.runeSequence) {
        this.pushNotice(room, 'The exit gate has unlocked!', 'success');
      }
    }

    if (room.gateOpen && !room.levelCleared) {
      if (playerList.every((p) => isPlayerInExit(p, levelData))) {
        room.levelCleared = true;
        playerList.forEach((p) => {
          p.moving = false;
          p.inputX = 0;
          p.inputZ = 0;
        });
      }
    }
  }

  stepAllRooms(dt) {
    const activeRooms = [];
    this.rooms.forEach((room) => {
      if (!room.started || room.players.size === 0) return;
      this.stepRoom(room, dt);
      activeRooms.push(room);
    });
    return activeRooms;
  }

  stepRoom(room, dt) {
    const playerList = [...room.players.values()];
    const levelData = LEVELS[room.levelIndex];

    if (!room.levelCleared) {
      room.levelTime += dt;

      playerList.forEach((player) => {
        const mag = Math.hypot(player.inputX, player.inputZ);
        if (mag >= 0.001) {
          player.x += player.inputX * PLAYER_SPEED * dt;
          player.z += player.inputZ * PLAYER_SPEED * dt;
          player.moving = true;
          player.rotY = lerpAngle(
            player.rotY,
            Math.atan2(player.inputX, player.inputZ),
            Math.min(1, dt * 12)
          );

          resolvePartnerSeparation(player, playerList);
          room.crates.forEach((crate) => {
            pushCrateAndResolve(
              player,
              crate,
              room.crates,
              room.colliders,
              room.gateOpen,
              playerList,
              room.openInnerGates,
              room.brokenWalls
            );
          });
          room.colliders.forEach((box) => {
            if (!isColliderActive(box, room.gateOpen, room.openInnerGates, room.brokenWalls)) return;
            resolveCircleBox(player, box);
          });
        } else {
          player.moving = false;
        }

        stepPlayerVertical(player, room.crates, dt);

        // Timed spike trap collision check (jumping cleanly clears spikes!)
        if (room.levelTime >= (player.invulnUntil ?? 0)) {
          for (const trap of levelData.traps ?? []) {
            if (isPlayerHitByTrap(player, trap, room.levelTime)) {
              const dx = player.x - trap.x;
              const dz = player.z - trap.z;
              const len = Math.hypot(dx, dz) || 1;
              player.x += (dx / len) * 1.4;
              player.z += (dz / len) * 1.4;
              player.vy = 5.2;
              player.grounded = false;
              player.invulnUntil = room.levelTime + 1.15;
              room.trapHits += 1;
              this.pushNotice(room, `${player.label} hit spikes! Jump with Space / Jump.`, 'warn');
              break;
            }
          }

          // Instant-respawn crimson pressure traps (Level 2 Sunken Labyrinth)
          for (const pt of levelData.pressureTraps ?? []) {
            if (isPlayerOnPressureTrap(player, pt)) {
              const spawn = levelData.players.find((s) => s.id === player.id) ?? levelData.players[0];
              player.x = spawn.x;
              player.y = 0;
              player.z = spawn.z;
              player.vy = 0;
              player.grounded = true;
              player.inputX = 0;
              player.inputZ = 0;
              player.invulnUntil = room.levelTime + 0.9;
              room.trapHits += 1;
              this.pushNotice(room, `${player.label} triggered a hidden trap! Respawned at start.`, 'warn');
              break;
            }
          }

          // Giant swinging ceiling pendulum axes
          for (const axe of levelData.pendulumAxes ?? []) {
            if (isPlayerHitByAxe(player, axe, room.levelTime)) {
              const spawn = levelData.players.find((s) => s.id === player.id) ?? levelData.players[0];
              player.x = spawn.x;
              player.y = 0;
              player.z = spawn.z;
              player.vy = 0;
              player.grounded = true;
              player.inputX = 0;
              player.inputZ = 0;
              player.invulnUntil = room.levelTime + 1.0;
              room.trapHits += 1;
              this.pushNotice(room, `${player.label} was cut by a swinging axe! Respawned at start.`, 'warn');
              break;
            }
          }
        }
      });
    }

    this.evaluatePuzzleState(room);
  }

  serializeRoom(room) {
    const hostPlayer = room.players.get(room.hostSocketId);
    const players = [...room.players.values()]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((p) => ({
        socketId: p.socketId,
        id: p.id,
        voiceActive: Boolean(p.voiceActive),
        speaking: Boolean(p.speaking),
        characterId: p.characterId ?? null,
        label: p.label,
        tunic: p.tunic,
        trim: p.trim,
        appearance: p.appearance ?? null,
        x: Number(p.x.toFixed(3)),
        y: Number((p.y ?? 0).toFixed(3)),
        z: Number(p.z.toFixed(3)),
        grounded: Boolean(p.grounded),
        rotY: Number(p.rotY.toFixed(3)),
        moving: p.moving
      }));

    return {
      code: room.code,
      partySize: room.partySize,
      hostId: hostPlayer ? hostPlayer.id : null,
      started: room.started,
      levelIndex: room.levelIndex,
      gateOpen: room.gateOpen,
      levelCleared: room.levelCleared,
      openInnerGates: [...room.openInnerGates],
      brokenWalls: [...room.brokenWalls],
      riddleSolved: Boolean(room.riddleSolved),
      memorySolved: Boolean(room.memorySolved),
      npcTalked: Boolean(room.npcTalked),
      keyForged: Boolean(room.keyForged),
      runeProgress: [...room.runeProgress],
      runeSolved: room.runeSolved,
      levelTime: Number((room.levelTime ?? 0).toFixed(2)),
      trapHits: room.trapHits ?? 0,
      inventory: [...room.inventory],
      discoveredClues: [...room.discoveredClues.values()],
      lastNotice: room.lastNotice,
      players,
      crates: room.crates.map((c) => ({
        id: c.id,
        x: Number(c.x.toFixed(3)),
        z: Number(c.z.toFixed(3)),
        half: c.half
      })),
      plates: room.plates.map((pl) => ({
        id: pl.id,
        active: pl.active
      }))
    };
  }
}
