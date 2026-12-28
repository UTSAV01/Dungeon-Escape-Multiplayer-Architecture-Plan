// Pure collision & spatial rules shared by browser client AND Node.js server.
// Keep zero Three.js or DOM imports in this file.
import { ROOM_BOUNDS } from './levels.js';

export const PLAYER_RADIUS = 0.45;
export const PLAYER_SPEED = 5.2;
export const PLAYER_JUMP_VEL = 7.8;
export const GRAVITY = 21.0;
export const PLATE_RADIUS = 1.15;
export const CRATE_PLATE_PADDING = 0.15;
export const INTERACT_RADIUS = 2.15;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function getLevelBounds(levelData) {
  return levelData?.bounds ?? ROOM_BOUNDS;
}

export function isPlayerInExit(player, levelData = null) {
  if (levelData?.floorGate) {
    const fg = levelData.floorGate;
    return Math.hypot(player.x - fg.x, player.z - fg.z) <= fg.radius;
  }
  const b = getLevelBounds(levelData);
  return (
    player.z < b.exitTriggerZ &&
    Math.abs(player.x) < b.exitHalfWidth
  );
}

// Single source of truth for perimeter walls, exit alcove, interior walls,
// inner locked gates, pillars, and rune pillars.
export function getLevelColliders(levelData) {
  const b = getLevelBounds(levelData);
  const ew = b.exitHalfWidth;
  const sideWidth = b.innerMaxX - ew;
  const wallT = 1.0;

  const colliders = [
    // Left, Right, South perimeter walls
    { minX: b.innerMinX - wallT, maxX: b.innerMinX, minZ: b.innerMinZ - wallT, maxZ: b.innerMaxZ + wallT, isGate: false },
    { minX: b.innerMaxX, maxX: b.innerMaxX + wallT, minZ: b.innerMinZ - wallT, maxZ: b.innerMaxZ + wallT, isGate: false },
    { minX: b.innerMinX - wallT, maxX: b.innerMaxX + wallT, minZ: b.innerMaxZ, maxZ: b.innerMaxZ + wallT, isGate: false },
    // North perimeter walls flanking the exit archway
    { minX: b.innerMinX - wallT, maxX: -ew, minZ: b.innerMinZ - wallT, maxZ: b.innerMinZ, isGate: false },
    { minX: ew, maxX: b.innerMaxX + wallT, minZ: b.innerMinZ - wallT, maxZ: b.innerMinZ, isGate: false },
    // Exit alcove tunnel
    { minX: -(ew + 0.6), maxX: -ew, minZ: b.innerMinZ - 2.6, maxZ: b.innerMinZ, isGate: false },
    { minX: ew, maxX: ew + 0.6, minZ: b.innerMinZ - 2.6, maxZ: b.innerMinZ, isGate: false },
    { minX: -(ew + 0.6), maxX: ew + 0.6, minZ: b.innerMinZ - 2.6, maxZ: b.innerMinZ - 2.0, isGate: false },
    // Main exit gate (disabled when gateOpen === true)
    { minX: -ew, maxX: ew, minZ: b.innerMinZ - 0.3, maxZ: b.innerMinZ + 0.3, isGate: true }
  ];

  // Unused in geometry, kept explicit for clarity
  void sideWidth;

  // Interior dividing walls
  (levelData.walls ?? []).forEach((w) => {
    colliders.push({
      minX: w.x - w.w * 0.5,
      maxX: w.x + w.w * 0.5,
      minZ: w.z - w.d * 0.5,
      maxZ: w.z + w.d * 0.5,
      isGate: false
    });
  });

  // Interior locked gates (disabled once their innerGateId is opened)
  (levelData.innerGates ?? []).forEach((g) => {
    colliders.push({
      minX: g.x - g.w * 0.5,
      maxX: g.x + g.w * 0.5,
      minZ: g.z - g.d * 0.5,
      maxZ: g.z + g.d * 0.5,
      isGate: false,
      innerGateId: g.id
    });
  });

  // Cracked breakable walls (disabled once smashed with the Pickaxe)
  (levelData.breakableWalls ?? []).forEach((bw) => {
    colliders.push({
      minX: bw.x - bw.w * 0.5,
      maxX: bw.x + bw.w * 0.5,
      minZ: bw.z - bw.d * 0.5,
      maxZ: bw.z + bw.d * 0.5,
      isGate: false,
      breakableWallId: bw.id
    });
  });

  // Stone pillars
  (levelData.pillars ?? []).forEach(({ x, z }) => {
    colliders.push({
      minX: x - 0.85,
      maxX: x + 0.85,
      minZ: z - 0.85,
      maxZ: z + 0.85,
      isGate: false
    });
  });

  // Interactive rune sequence pillars
  (levelData.runeSequence?.pillars ?? []).forEach(({ x, z }) => {
    colliders.push({
      minX: x - 0.55,
      maxX: x + 0.55,
      minZ: z - 0.55,
      maxZ: z + 0.55,
      isGate: false
    });
  });

  // Keeper NPC pedestal collider
  if (levelData.npc) {
    colliders.push({
      minX: levelData.npc.x - 0.62,
      maxX: levelData.npc.x + 0.62,
      minZ: levelData.npc.z - 0.62,
      maxZ: levelData.npc.z + 0.62,
      isGate: false
    });
  }

  // Riddle & Memory Safe terminal colliders
  if (levelData.riddlePuzzle) {
    colliders.push({
      minX: levelData.riddlePuzzle.x - 0.52,
      maxX: levelData.riddlePuzzle.x + 0.52,
      minZ: levelData.riddlePuzzle.z - 0.52,
      maxZ: levelData.riddlePuzzle.z + 0.52,
      isGate: false
    });
  }
  if (levelData.memoryPuzzle) {
    colliders.push({
      minX: levelData.memoryPuzzle.x - 0.55,
      maxX: levelData.memoryPuzzle.x + 0.55,
      minZ: levelData.memoryPuzzle.z - 0.55,
      maxZ: levelData.memoryPuzzle.z + 0.55,
      isGate: false
    });
  }

  return colliders;
}

export function isColliderActive(box, gateOpen, openInnerGates = null, brokenWalls = null) {
  if (box.isGate && gateOpen) return false;
  if (box.innerGateId && openInnerGates) {
    if (openInnerGates instanceof Set ? openInnerGates.has(box.innerGateId) : Boolean(openInnerGates[box.innerGateId])) {
      return false;
    }
  }
  if (box.breakableWallId && brokenWalls) {
    if (brokenWalls instanceof Set ? brokenWalls.has(box.breakableWallId) : Boolean(brokenWalls[box.breakableWallId])) {
      return false;
    }
  }
  return true;
}

// Pure timed spike trap state: 'idle' | 'warning' | 'active'
export function getTrapPhase(trap, levelTime) {
  const cycle = trap.cycleSec ?? 3.2;
  const active = trap.activeSec ?? 1.1;
  const warn = 0.65;
  const t = (((levelTime + (trap.phaseSec ?? 0)) % cycle) + cycle) % cycle;
  if (t < active) return 'active';
  if (t >= cycle - warn) return 'warning';
  return 'idle';
}

export function isPlayerHitByTrap(player, trap, levelTime) {
  if (getTrapPhase(trap, levelTime) !== 'active') return false;
  // Jumping cleanly clears the spikes!
  if ((player.y ?? 0) >= 0.72) return false;
  return (
    Math.abs(player.x - trap.x) <= trap.half + 0.12 &&
    Math.abs(player.z - trap.z) <= trap.half + 0.12
  );
}

// Instant-respawn crimson pressure traps (Level 2 Sunken Labyrinth)
export function isPlayerOnPressureTrap(player, trap) {
  // Jumping cleanly clears low floor pressure tiles!
  if ((player.y ?? 0) >= 0.45) return false;
  return (
    Math.abs(player.x - trap.x) <= trap.half - 0.05 &&
    Math.abs(player.z - trap.z) <= trap.half - 0.05
  );
}

// Giant ceiling-mounted pendulum axe math (shared between client visuals & server hit checks)
export function getPendulumAxeAngle(axe, levelTime) {
  const speed = axe.speed ?? 1.9;
  const maxAngle = axe.maxAngle ?? 0.92;
  const phase = axe.phase ?? 0;
  return Math.sin(levelTime * speed + phase) * maxAngle;
}

export function isPlayerHitByAxe(player, axe, levelTime) {
  const angle = getPendulumAxeAngle(axe, levelTime);
  const len = axe.length ?? 4.35;
  const pivotY = axe.pivotY ?? 5.2;
  const swingOff = Math.sin(angle) * len;
  const bladeY = pivotY - Math.cos(angle) * len;

  const py = player.y ?? 0;
  // Blade hits players whose body overlaps its lowest arc height (~0.6..2.0m)
  if (bladeY > py + 1.65 || bladeY < py - 0.35) return false;

  const bladeX = axe.axis === 'x' ? axe.x + swingOff : axe.x;
  const bladeZ = axe.axis === 'x' ? axe.z : axe.z + swingOff;

  const hitX = axe.axis === 'x' ? 0.55 : 0.72;
  const hitZ = axe.axis === 'x' ? 0.72 : 0.55;
  return (
    Math.abs(player.x - bladeX) <= hitX &&
    Math.abs(player.z - bladeZ) <= hitZ
  );
}

export function resolveCircleBox(player, box) {
  const closestX = clamp(player.x, box.minX, box.maxX);
  const closestZ = clamp(player.z, box.minZ, box.maxZ);
  const dx = player.x - closestX;
  const dz = player.z - closestZ;
  const distSq = dx * dx + dz * dz;
  const r = player.radius ?? PLAYER_RADIUS;

  if (distSq >= r * r) return;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    player.x += (dx / dist) * push;
    player.z += (dz / dist) * push;
  } else {
    const left = Math.abs(player.x - box.minX);
    const right = Math.abs(box.maxX - player.x);
    const top = Math.abs(player.z - box.minZ);
    const bottom = Math.abs(box.maxZ - player.z);
    const minPen = Math.min(left, right, top, bottom);
    if (minPen === left) player.x = box.minX - r;
    else if (minPen === right) player.x = box.maxX + r;
    else if (minPen === top) player.z = box.minZ - r;
    else player.z = box.maxZ + r;
  }
}

export function getSupportHeight(player, crates) {
  let maxY = 0;
  const r = (player.radius ?? PLAYER_RADIUS) * 0.55;
  crates.forEach((c) => {
    const top = c.half * 2;
    const withinX = Math.abs(player.x - c.x) <= c.half + r;
    const withinZ = Math.abs(player.z - c.z) <= c.half + r;
    if (withinX && withinZ && (player.y ?? 0) >= top - 0.35) {
      if (top > maxY) maxY = top;
    }
  });
  return maxY;
}

export function stepPlayerVertical(player, crates, dt) {
  const py = player.y ?? 0;
  const pvy = player.vy ?? 0;
  const supportY = getSupportHeight(player, crates);

  // If grounded on a surface and not jumping upward, stick cleanly to supportY
  if (player.grounded && py <= supportY + 0.05 && pvy <= 0) {
    player.y = supportY;
    player.vy = 0;
    return { landed: false, impactVy: 0, supportY };
  }

  player.grounded = false;
  const nextVy = pvy - GRAVITY * dt;
  const nextY = py + nextVy * dt;

  if (nextVy <= 0 && nextY <= supportY) {
    const landed = py > supportY + 0.06 || nextVy < -2.2;
    player.y = supportY;
    player.vy = 0;
    player.grounded = true;
    return { landed, impactVy: nextVy, supportY };
  }

  player.y = Math.max(0, nextY);
  player.vy = nextVy;
  return { landed: false, impactVy: 0, supportY };
}

export function resolvePartnerSeparation(mover, players) {
  const list = Array.isArray(players) ? players : Object.values(players);
  const myY = mover.y ?? 0;
  list.forEach((other) => {
    if (other.id === mover.id) return;
    if (Math.abs(myY - (other.y ?? 0)) > 1.25) return;
    const dx = mover.x - other.x;
    const dz = mover.z - other.z;
    const minDist = (mover.radius ?? PLAYER_RADIUS) + (other.radius ?? PLAYER_RADIUS);
    const distSq = dx * dx + dz * dz;
    if (distSq > 0.00001 && distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq);
      const push = minDist - dist;
      mover.x += (dx / dist) * push;
      mover.z += (dz / dist) * push;
    }
  });
}

function resolveCrateStaticBox(crate, box) {
  const halfW = (box.maxX - box.minX) * 0.5;
  const halfD = (box.maxZ - box.minZ) * 0.5;
  const cx = (box.minX + box.maxX) * 0.5;
  const cz = (box.minZ + box.maxZ) * 0.5;

  const dx = crate.x - cx;
  const px = crate.half + halfW - Math.abs(dx);
  if (px <= 0) return;

  const dz = crate.z - cz;
  const pz = crate.half + halfD - Math.abs(dz);
  if (pz <= 0) return;

  if (px < pz) crate.x += dx < 0 ? -px : px;
  else crate.z += dz < 0 ? -pz : pz;
}

function resolveCrateCrate(mover, fixed) {
  const dx = mover.x - fixed.x;
  const px = mover.half + fixed.half - Math.abs(dx);
  if (px <= 0) return;

  const dz = mover.z - fixed.z;
  const pz = mover.half + fixed.half - Math.abs(dz);
  if (pz <= 0) return;

  if (px < pz) mover.x += dx < 0 ? -px : px;
  else mover.z += dz < 0 ? -pz : pz;
}

function resolveCrateParkedPlayer(crate, player) {
  const closestX = clamp(player.x, crate.x - crate.half, crate.x + crate.half);
  const closestZ = clamp(player.z, crate.z - crate.half, crate.z + crate.half);
  const dx = player.x - closestX;
  const dz = player.z - closestZ;
  const distSq = dx * dx + dz * dz;
  const r = player.radius ?? PLAYER_RADIUS;

  if (distSq >= r * r) return;

  if (distSq > 0.00001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    crate.x -= (dx / dist) * push;
    crate.z -= (dz / dist) * push;
  } else {
    if (Math.abs(crate.x - player.x) >= Math.abs(crate.z - player.z)) {
      crate.x += crate.x >= player.x ? 0.15 : -0.15;
    } else {
      crate.z += crate.z >= player.z ? 0.15 : -0.15;
    }
  }
}

export function pushCrateAndResolve(
  mover,
  crate,
  allCrates,
  colliders,
  gateOpen,
  players,
  openInnerGates = null,
  brokenWalls = null
) {
  // Allow jumping onto and walking right across the top of a crate without pushing it
  if ((mover.y ?? 0) >= crate.half * 2 - 0.35) return;

  const minX = crate.x - crate.half;
  const maxX = crate.x + crate.half;
  const minZ = crate.z - crate.half;
  const maxZ = crate.z + crate.half;

  const closestX = clamp(mover.x, minX, maxX);
  const closestZ = clamp(mover.z, minZ, maxZ);
  const dx = mover.x - closestX;
  const dz = mover.z - closestZ;
  const distSq = dx * dx + dz * dz;
  const r = mover.radius ?? PLAYER_RADIUS;

  if (distSq >= r * r) return;

  const push = distSq > 0.00001 ? Math.min(r - Math.sqrt(distSq), 0.25) : 0.15;
  if (Math.abs(mover.x - crate.x) >= Math.abs(mover.z - crate.z)) {
    crate.x += (mover.x > crate.x ? -1 : 1) * push;
  } else {
    crate.z += (mover.z > crate.z ? -1 : 1) * push;
  }

  const playerList = Array.isArray(players) ? players : Object.values(players);

  for (let pass = 0; pass < 2; pass++) {
    colliders.forEach((box) => {
      if (!isColliderActive(box, gateOpen, openInnerGates, brokenWalls)) return;
      resolveCrateStaticBox(crate, box);
    });

    allCrates.forEach((other) => {
      if (other.id === crate.id) return;
      resolveCrateCrate(crate, other);
    });

    playerList.forEach((other) => {
      if (other.id === mover.id) return;
      resolveCrateParkedPlayer(crate, other);
    });
  }

  colliders.forEach((box) => {
    if (!isColliderActive(box, gateOpen, openInnerGates, brokenWalls)) return;
    resolveCrateStaticBox(crate, box);
  });

  resolveCircleBox(mover, {
    minX: crate.x - crate.half,
    maxX: crate.x + crate.half,
    minZ: crate.z - crate.half,
    maxZ: crate.z + crate.half
  });
}

export function isPlateTriggered(plate, players, crates) {
  const playerList = Array.isArray(players) ? players : Object.values(players);
  const plateRadius = plate.radius ?? PLATE_RADIUS;

  const byPlayer = playerList.some(
    (p) => (p.y ?? 0) < 0.5 && Math.hypot(p.x - plate.x, p.z - plate.z) <= plateRadius
  );
  if (byPlayer) return true;

  return crates.some(
    (c) => Math.hypot(c.x - plate.x, c.z - plate.z) <= plateRadius + CRATE_PLATE_PADDING
  );
}

// 2D ray-vs-AABB slab intersection so the camera pulls in cleanly before interior walls too.
export function rayHitColliderDist(ox, oz, dx, dz, box, maxDist) {
  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 0.00001) {
    if (ox < box.minX || ox > box.maxX) return maxDist;
  } else {
    const inv = 1 / dx;
    let t1 = (box.minX - ox) * inv;
    let t2 = (box.maxX - ox) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }

  if (Math.abs(dz) < 0.00001) {
    if (oz < box.minZ || oz > box.maxZ) return maxDist;
  } else {
    const inv = 1 / dz;
    let t1 = (box.minZ - oz) * inv;
    let t2 = (box.maxZ - oz) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }

  return tMin > 0 ? tMin : maxDist;
}
