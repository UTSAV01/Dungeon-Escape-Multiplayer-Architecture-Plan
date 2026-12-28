// Lightweight 2D top-down Mini-Map renderer (zero Three.js imports).
// Draws room walls, gates, cracked walls, traps, plates, crates, clues, relics, and explorers.

export function renderMinimap(canvas, state) {
  if (!canvas || !state?.levelData) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const { levelData, bounds, players, activePlayerId, crates, plates, openInnerGates, brokenWalls, inventory, discoveredClues, gateOpen } = state;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(13, 19, 34, 0.92)';
  ctx.fillRect(0, 0, w, h);

  const roomW = bounds.innerMaxX - bounds.innerMinX + 2;
  const roomD = bounds.innerMaxZ - bounds.innerMinZ + 4;
  const pad = 10;
  const scale = Math.min((w - pad * 2) / roomW, (h - pad * 2) / roomD);
  const cx = w * 0.5;
  const cy = h * 0.5 + 4;

  const toX = (wx) => cx + wx * scale;
  const toY = (wz) => cy + wz * scale;

  // Floor footprint
  ctx.fillStyle = '#243049';
  ctx.fillRect(
    toX(bounds.innerMinX),
    toY(bounds.innerMinZ),
    (bounds.innerMaxX - bounds.innerMinX) * scale,
    (bounds.innerMaxZ - bounds.innerMinZ) * scale
  );

  // Exit portal bar (or Floor Gate hatch on Level 1)
  if (levelData.floorGate) {
    const fg = levelData.floorGate;
    ctx.fillStyle = gateOpen ? '#38bdf8' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(toX(fg.x), toY(fg.z), Math.max(4, fg.radius * scale), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = gateOpen ? '#38bdf8' : '#64748b';
    ctx.fillRect(
      toX(-bounds.exitHalfWidth),
      toY(bounds.innerMinZ - 1.1),
      bounds.exitHalfWidth * 2 * scale,
      1.1 * scale
    );
  }

  // NPC Keeper marker
  if (levelData.npc) {
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(toX(levelData.npc.x), toY(levelData.npc.z), 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Riddle & Memory Safe terminals
  if (levelData.riddlePuzzle) {
    ctx.fillStyle = '#34d399';
    ctx.fillRect(toX(levelData.riddlePuzzle.x) - 3.5, toY(levelData.riddlePuzzle.z) - 3.5, 7, 7);
  }
  if (levelData.memoryPuzzle) {
    ctx.fillStyle = '#a78bfa';
    ctx.fillRect(toX(levelData.memoryPuzzle.x) - 3.5, toY(levelData.memoryPuzzle.z) - 3.5, 7, 7);
  }

  // Interior walls
  ctx.fillStyle = '#52627c';
  (levelData.walls ?? []).forEach((wall) => {
    ctx.fillRect(
      toX(wall.x - wall.w * 0.5),
      toY(wall.z - wall.d * 0.5),
      wall.w * scale,
      wall.d * scale
    );
  });

  // Cracked breakable walls
  (levelData.breakableWalls ?? []).forEach((bw) => {
    if (brokenWalls?.has(bw.id)) return;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(
      toX(bw.x - bw.w * 0.5),
      toY(bw.z - bw.d * 0.5),
      bw.w * scale,
      bw.d * scale
    );
  });

  // Locked inner gates
  (levelData.innerGates ?? []).forEach((g) => {
    if (openInnerGates?.has(g.id)) return;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(
      toX(g.x - g.w * 0.5),
      toY(g.z - g.d * 0.5),
      g.w * scale,
      Math.max(2, g.d * scale)
    );
  });

  // Pillars
  ctx.fillStyle = '#6b7d99';
  (levelData.pillars ?? []).forEach((p) => {
    ctx.fillRect(toX(p.x - 0.85), toY(p.z - 0.85), 1.7 * scale, 1.7 * scale);
  });

  // Spike traps (hidden stealth pressure traps are intentionally NOT revealed on mini-map!)
  ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
  (levelData.traps ?? []).forEach((tr) => {
    ctx.fillRect(toX(tr.x - tr.half), toY(tr.z - tr.half), tr.half * 2 * scale, tr.half * 2 * scale);
  });
  ctx.fillStyle = 'rgba(220, 38, 38, 0.62)';
  (levelData.pressureTraps ?? []).forEach((pt) => {
    if (pt.stealth) return;
    ctx.fillRect(toX(pt.x - pt.half), toY(pt.z - pt.half), pt.half * 2 * scale, pt.half * 2 * scale);
  });

  // Pressure plates
  (plates ?? []).forEach((pl) => {
    const hex = `#${(pl.accentHex ?? 0x38bdf8).toString(16).padStart(6, '0')}`;
    ctx.fillStyle = pl.active ? hex : 'rgba(148, 163, 184, 0.35)';
    ctx.fillRect(toX(pl.x - 0.9), toY(pl.z - 0.9), 1.8 * scale, 1.8 * scale);
  });

  // Pushable crates
  ctx.fillStyle = '#d4a373';
  (crates ?? []).forEach((c) => {
    ctx.fillRect(toX(c.x - c.half), toY(c.z - c.half), c.half * 2 * scale, c.half * 2 * scale);
  });

  // Unread clues (?)
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  (levelData.clues ?? []).forEach((cl) => {
    if (discoveredClues?.has(cl.id)) return;
    ctx.fillStyle = cl.requiresItem && !inventory?.has(cl.requiresItem) ? '#94a3b8' : '#c4b5fd';
    ctx.fillText('?', toX(cl.x), toY(cl.z));
  });

  // Uncollected relics (diamond)
  (levelData.items ?? []).forEach((it) => {
    if (inventory?.has(it.id)) return;
    ctx.fillStyle = `#${(it.color ?? 0xfbbf24).toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    ctx.arc(toX(it.x), toY(it.z), 3.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Rune sequence pillars
  (levelData.runeSequence?.pillars ?? []).forEach((rp) => {
    ctx.fillStyle = `#${(rp.color ?? 0xa78bfa).toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    ctx.arc(toX(rp.x), toY(rp.z), 2.8, 0, Math.PI * 2);
    ctx.fill();
  });

  // Players
  Object.values(players ?? {}).forEach((p) => {
    const px = toX(p.x);
    const py = toY(p.z);
    const hex = `#${(p.tunic ?? 0x34d399).toString(16).padStart(6, '0')}`;
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(px, py, p.id === activePlayerId ? 4.2 : 3.3, 0, Math.PI * 2);
    ctx.fill();
    if (p.id === activePlayerId) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  });
}
