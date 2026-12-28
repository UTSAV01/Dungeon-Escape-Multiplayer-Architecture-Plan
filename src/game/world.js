import * as THREE from 'three';
import { getLevelBounds, getLevelColliders, PLATE_RADIUS } from './collision.js';
import { createNameplateSprite } from './effects.js';
import {
  getFloorTextureSet,
  getWallTextureSet,
  getWoodTextureSet,
  getIronTextureSet,
  withRepeat
} from './textures.js';

function makeLowPolyMat(color, roughness = 0.88, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true
  });
}

function makeTexturedMat(texSet, rx, ry, options = {}) {
  const { map, bumpMap } = withRepeat(texSet, rx, ry);
  return new THREE.MeshStandardMaterial({
    color: options.color ?? 0xffffff,
    map,
    bumpMap,
    bumpScale: options.bumpScale ?? 0.08,
    roughness: options.roughness ?? 0.88,
    metalness: options.metalness ?? 0.06,
    flatShading: options.flatShading ?? false
  });
}

export function disposeGroup(scene, group) {
  if (!group) return;
  const geometries = new Set();
  const materials = new Set();

  group.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
      else materials.add(obj.material);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    if (m.map && !m.map.userData?.shared && typeof m.map.dispose === 'function') m.map.dispose();
    if (m.bumpMap && !m.bumpMap.userData?.shared && typeof m.bumpMap.dispose === 'function') m.bumpMap.dispose();
    m.dispose();
  });
  scene.remove(group);
}

export function buildLevelWorld(scene, levelData) {
  const levelGroup = new THREE.Group();
  scene.add(levelGroup);

  const b = getLevelBounds(levelData);
  const roomW = b.innerMaxX - b.innerMinX;
  const roomD = b.innerMaxZ - b.innerMinZ;
  const ew = b.exitHalfWidth;
  const wallH = 4.4;
  const wallT = 1.0;

  const colliders = getLevelColliders(levelData);

  const addBox = (x, y, z, w, h, d, material, castShadow = true, receiveShadow = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    levelGroup.add(mesh);
    return mesh;
  };

  const floorTex = getFloorTextureSet();
  const wallTex = getWallTextureSet();
  const woodTex = getWoodTextureSet();
  const ironTex = getIronTextureSet();

  const stoneDark = makeTexturedMat(wallTex, 2, 1.5, { color: 0x707b8f, roughness: 0.94, bumpScale: 0.07 });
  const stoneMid = makeTexturedMat(wallTex, 3, 1.4, { color: 0xaab4c7, roughness: 0.88, bumpScale: 0.1 });
  const stoneLight = makeTexturedMat(wallTex, 2, 1, { color: 0xc2ccd9, roughness: 0.84, bumpScale: 0.06 });
  const woodMat = makeTexturedMat(woodTex, 1, 1, { color: 0xb89476, roughness: 0.86, bumpScale: 0.08 });
  const ironMat = makeTexturedMat(ironTex, 2, 2, { color: 0x9aa5b5, roughness: 0.44, metalness: 0.65, bumpScale: 0.05 });

  // Single seamless textured flagstone floor (fewer draw calls AND richer PBR relief!)
  addBox(0, -0.45, -1, roomW + 3, 0.3, roomD + 5, stoneDark, false, true);
  const floorMat = makeTexturedMat(floorTex, roomW / 4.0, roomD / 4.0, {
    color: 0xcbd5e1,
    roughness: 0.82,
    metalness: 0.08,
    bumpScale: 0.11
  });
  addBox(0, -0.2, 0, roomW, 0.4, roomD, floorMat, false, true);

  // Subtle carved stone threshold step entering the exit alcove
  const alcoveFloorMat = makeTexturedMat(floorTex, 1.5, 1, {
    color: 0x7da4bd,
    roughness: 0.72,
    metalness: 0.14,
    bumpScale: 0.08
  });
  addBox(0, -0.2, b.innerMinZ - 1.0, ew * 2 + 0.3, 0.4, 2.2, alcoveFloorMat, false, true);

  // Perimeter walls with per-wall repeat scaling so ashlar stone blocks never stretch
  const sideWallMat = makeTexturedMat(wallTex, roomD / 4.2, wallH / 2.8, {
    color: 0xb2bccf,
    roughness: 0.88,
    bumpScale: 0.12
  });
  const southWallMat = makeTexturedMat(wallTex, roomW / 4.2, wallH / 2.8, {
    color: 0xb2bccf,
    roughness: 0.88,
    bumpScale: 0.12
  });
  addBox(b.innerMinX - wallT * 0.5, wallH * 0.5, 0, wallT, wallH, roomD + 2, sideWallMat);
  addBox(b.innerMaxX + wallT * 0.5, wallH * 0.5, 0, wallT, wallH, roomD + 2, sideWallMat);
  addBox(0, wallH * 0.5, b.innerMaxZ + wallT * 0.5, roomW + 2, wallH, wallT, southWallMat);

  addBox(b.innerMinX + 0.08, 0.24, 0, 0.16, 0.48, roomD, stoneDark, false, true);
  addBox(b.innerMaxX - 0.08, 0.24, 0, 0.16, 0.48, roomD, stoneDark, false, true);
  addBox(0, 0.24, b.innerMaxZ - 0.08, roomW, 0.48, 0.16, stoneDark, false, true);
  addBox(b.innerMinX - wallT * 0.5, wallH + 0.14, 0, wallT + 0.18, 0.28, roomD + 2.2, stoneLight, false, true);
  addBox(b.innerMaxX + wallT * 0.5, wallH + 0.14, 0, wallT + 0.18, 0.28, roomD + 2.2, stoneLight, false, true);
  addBox(0, wallH + 0.14, b.innerMaxZ + wallT * 0.5, roomW + 2.2, 0.28, wallT + 0.18, stoneLight, false, true);

  // Decorative wall buttresses along west & east walls
  for (let bz = b.innerMinZ + 4; bz <= b.innerMaxZ - 4; bz += 8) {
    addBox(b.innerMinX + 0.06, wallH * 0.5, bz, 0.28, wallH, 0.72, stoneLight, false, true);
    addBox(b.innerMaxX - 0.06, wallH * 0.5, bz, 0.28, wallH, 0.72, stoneLight, false, true);
  }

  // Hanging medieval banners flanking the exit archway for rich color contrast
  const bannerClothMat = makeLowPolyMat(0x991b1b, 0.9);
  const bannerTrimMat = makeLowPolyMat(0xfbbf24, 0.55, 0.35);
  [-ew - 1.45, ew + 1.45].forEach((bx) => {
    addBox(bx, 3.35, b.innerMinZ + 0.14, 1.0, 0.12, 0.14, bannerTrimMat, false, false);
    addBox(bx, 2.35, b.innerMinZ + 0.12, 0.76, 1.9, 0.06, bannerClothMat, false, false);
    addBox(bx, 1.52, b.innerMinZ + 0.13, 0.8, 0.12, 0.07, bannerTrimMat, false, false);
  });

  // Low-poly corner rubble clusters & moss accents
  const mossMat = makeLowPolyMat(0x2f6b4f, 0.95);
  const cornerSpots = [
    [b.innerMinX + 0.75, b.innerMaxZ - 0.75],
    [b.innerMaxX - 0.75, b.innerMaxZ - 0.75],
    [b.innerMinX + 0.8, b.innerMinZ + 0.8],
    [b.innerMaxX - 0.8, b.innerMinZ + 0.8]
  ];
  cornerSpots.forEach(([rx, rz], idx) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (idx % 2) * 0.1, 0), stoneDark);
    rock.position.set(rx, 0.18, rz);
    rock.scale.set(1.2, 0.7, 1.1);
    rock.receiveShadow = true;
    levelGroup.add(rock);

    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mossMat);
    tuft.position.set(rx + (rx < 0 ? 0.42 : -0.42), 0.1, rz + (rz < 0 ? 0.35 : -0.35));
    tuft.scale.set(1.1, 0.5, 1.1);
    levelGroup.add(tuft);
  });

  const northSegW = b.innerMaxX - ew;
  const northSegX = ew + northSegW * 0.5;
  addBox(-northSegX, wallH * 0.5, b.innerMinZ - wallT * 0.5, northSegW + 0.05, wallH, wallT, stoneMid);
  addBox(northSegX, wallH * 0.5, b.innerMinZ - wallT * 0.5, northSegW + 0.05, wallH, wallT, stoneMid);
  addBox(0, 3.8, b.innerMinZ - wallT * 0.5, ew * 2 + 0.1, 1.2, wallT, stoneLight);

  // Exit archway trim & alcove tunnel
  addBox(-(ew + 0.2), 1.7, b.innerMinZ + 0.05, 0.45, 3.4, 0.55, stoneLight);
  addBox(ew + 0.2, 1.7, b.innerMinZ + 0.05, 0.45, 3.4, 0.55, stoneLight);
  addBox(0, 3.35, b.innerMinZ + 0.05, ew * 2 + 0.85, 0.45, 0.6, stoneLight);
  addBox(-(ew + 0.35), wallH * 0.5, b.innerMinZ - 1.3, 0.6, wallH, 2.6, stoneDark);
  addBox(ew + 0.35, wallH * 0.5, b.innerMinZ - 1.3, 0.6, wallH, 2.6, stoneDark);
  addBox(0, wallH * 0.5, b.innerMinZ - 2.3, ew * 2 + 1.3, wallH, 0.6, stoneDark);

  // Portal glow plane
  const portalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    flatShading: true
  });
  const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(ew * 2 - 0.1, 3.1), portalMat);
  portalMesh.position.set(0, 1.55, b.innerMinZ - 1.92);
  levelGroup.add(portalMesh);

  // Spinning arcane ring framing the exit portal
  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.12, 0.08, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75 })
  );
  portalRing.position.set(0, 1.6, b.innerMinZ - 1.85);
  levelGroup.add(portalRing);

  // Wrought-iron riveted portcullis exit gate
  const gateMesh = new THREE.Group();
  gateMesh.position.set(0, 1.6, b.innerMinZ);
  levelGroup.add(gateMesh);

  const gateW = ew * 2 + 0.05;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.28, 0.32), ironMat);
  topBeam.position.y = 1.44;
  topBeam.castShadow = true;
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.22, 0.3), ironMat);
  midBeam.position.y = 0.0;
  const botBeam = new THREE.Mesh(new THREE.BoxGeometry(gateW, 0.26, 0.32), ironMat);
  botBeam.position.y = -1.44;
  gateMesh.add(topBeam, midBeam, botBeam);

  // Vertical forged iron bars
  const barCount = 7;
  for (let i = 0; i < barCount; i++) {
    const bx = -gateW * 0.42 + (i * (gateW * 0.84)) / (barCount - 1);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.1, 8), ironMat);
    bar.position.set(bx, 0, 0);
    bar.castShadow = true;
    gateMesh.add(bar);
  }

  // Backing dark slab with glowing arcane seal stripe
  const gateBacking = new THREE.Mesh(
    new THREE.BoxGeometry(gateW - 0.1, 2.95, 0.12),
    makeTexturedMat(ironTex, 2, 2, { color: 0x455061, roughness: 0.52, metalness: 0.55, bumpScale: 0.04 })
  );
  gateMesh.add(gateBacking);

  const gateStripeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.3,
    roughness: 0.3
  });
  const gateStripe = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.36), gateStripeMat);
  gateStripe.position.set(0, 0.2, 0);
  gateMesh.add(gateStripe);

  // Flanking brass ember braziers framing the exit archway
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff9f1c,
    emissive: 0xff5500,
    emissiveIntensity: 1.8,
    roughness: 0.6
  });
  const brassBowlMat = makeLowPolyMat(0x8a6d3b, 0.45, 0.65);
  [-ew - 0.95, ew + 0.95].forEach((bx) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.88, 8), stoneLight);
    ped.position.set(bx, 0.44, b.innerMinZ + 0.72);
    ped.castShadow = true;
    ped.receiveShadow = true;
    levelGroup.add(ped);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.28, 8), brassBowlMat);
    bowl.position.set(bx, 0.98, b.innerMinZ + 0.72);
    levelGroup.add(bowl);

    const embers = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), emberMat);
    embers.scale.set(1, 0.55, 1);
    embers.position.set(bx, 1.12, b.innerMinZ + 0.72);
    levelGroup.add(embers);
  });

  // Interior dividing walls with crisp scaled stone masonry & caps
  (levelData.walls ?? []).forEach((w) => {
    const h = w.h ?? 3.6;
    const span = Math.max(w.w, w.d);
    const mat = makeTexturedMat(wallTex, Math.max(1, span / 3.8), Math.max(1, h / 2.6), {
      color: 0xb2bccf,
      roughness: 0.88,
      bumpScale: 0.11
    });
    addBox(w.x, h * 0.5, w.z, w.w, h, w.d, mat);
    addBox(w.x, h + 0.11, w.z, w.w + 0.12, 0.22, w.d + 0.12, stoneLight);
  });

  // Interior locked gates (e.g., Prism Gate in Level 3)
  const innerGates = (levelData.innerGates ?? []).map((g) => {
    const mat = new THREE.MeshStandardMaterial({
      color: g.color,
      emissive: g.color,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
      flatShading: true
    });
    const mesh = addBox(g.x, g.h * 0.5, g.z, g.w, g.h, g.d, mat, true, true);
    const frameMat = stoneLight;
    addBox(g.x - g.w * 0.5 - 0.15, g.h * 0.5 + 0.1, g.z, 0.35, g.h + 0.2, g.d + 0.28, frameMat);
    addBox(g.x + g.w * 0.5 + 0.15, g.h * 0.5 + 0.1, g.z, 0.35, g.h + 0.2, g.d + 0.28, frameMat);
    addBox(g.x, g.h + 0.18, g.z, g.w + 0.7, 0.36, g.d + 0.32, frameMat);
    return {
      id: g.id,
      label: g.label,
      x: g.x,
      z: g.z,
      h: g.h,
      open: false,
      mesh,
      mat,
      requiresItem: g.requiresItem
    };
  });

  // Cracked breakable walls (weathered masonry + glowing fracture seams)
  const crackedWallMat = makeTexturedMat(wallTex, 1.5, 1.6, {
    color: 0x9b8679,
    roughness: 0.94,
    bumpScale: 0.16
  });
  const crackSeamMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xc2410c,
    emissiveIntensity: 0.85,
    flatShading: true
  });
  const breakableWalls = (levelData.breakableWalls ?? []).map((bw) => {
    const group = new THREE.Group();
    group.position.set(bw.x, 0, bw.z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(bw.w, bw.h, bw.d), crackedWallMat);
    body.position.y = bw.h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const seamA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, bw.d + 0.08), crackSeamMat);
    seamA.position.set(-0.32, 1.9, 0);
    seamA.rotation.z = 0.28;
    group.add(seamA);

    const seamB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, bw.d + 0.08), crackSeamMat);
    seamB.position.set(0.35, 1.4, 0);
    seamB.rotation.z = -0.35;
    group.add(seamB);

    const seamC = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, bw.d + 0.08), crackSeamMat);
    seamC.position.set(0.02, 2.2, 0);
    seamC.rotation.z = 0.12;
    group.add(seamC);

    levelGroup.add(group);
    return {
      ...bw,
      group,
      broken: false
    };
  });

  // Timed jumpable floor spike traps
  const spikeSteelMat = makeLowPolyMat(0xcbd5e1, 0.35, 0.72);
  const traps = (levelData.traps ?? []).map((tr) => {
    const group = new THREE.Group();
    group.position.set(tr.x, 0, tr.z);
    const size = tr.half * 2;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3f2e34,
      emissive: 0xef4444,
      emissiveIntensity: 0.08,
      roughness: 0.85,
      flatShading: true
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(size, 0.07, size), frameMat);
    base.position.y = 0.035;
    base.receiveShadow = true;
    group.add(base);

    const spikesGroup = new THREE.Group();
    const offsets = [-size * 0.3, 0, size * 0.3];
    offsets.forEach((ox) => {
      offsets.forEach((oz) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.82, 4), spikeSteelMat);
        cone.position.set(ox, 0.4, oz);
        cone.castShadow = true;
        spikesGroup.add(cone);
      });
    });
    spikesGroup.position.y = -0.78;
    group.add(spikesGroup);

    levelGroup.add(group);
    return {
      ...tr,
      group,
      frameMat,
      spikesGroup
    };
  });

  // Subtle carved stone roof & heavy ceiling cross-beams when levelData.hasRoof is enabled
  if (levelData.hasRoof) {
    const roofY = levelData.roofHeight ?? 5.4;
    const roofMat = makeTexturedMat(wallTex, roomW / 5, roomD / 5, {
      color: 0x3b4454,
      roughness: 0.94,
      bumpScale: 0.09
    });
    const roofSlab = addBox(0, roofY + 0.25, 0, roomW + 2, 0.5, roomD + 2, roofMat, false, false);
    // Double-sided feel so camera underneath always sees dark stone rafters
    void roofSlab;
    for (let bz = b.innerMinZ + 4; bz <= b.innerMaxZ - 4; bz += 8) {
      addBox(0, roofY - 0.12, bz, roomW + 1, 0.36, 0.65, stoneDark, false, false);
    }
  }

  // Giant swinging ceiling pendulum axes
  const bladeSteelMat = makeTexturedMat(ironTex, 1, 1, {
    color: 0xdbe4ee,
    roughness: 0.28,
    metalness: 0.78,
    bumpScale: 0.04
  });
  const bladeEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0x991b1b,
    emissiveIntensity: 0.22,
    roughness: 0.2,
    metalness: 0.88
  });
  const pendulumAxes = (levelData.pendulumAxes ?? []).map((axe) => {
    const pivot = new THREE.Group();
    pivot.position.set(axe.x, axe.pivotY ?? 5.2, axe.z);

    // Ceiling mount bracket
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.35, 0.7), ironMat);
    mount.position.set(axe.x, axe.pivotY ?? 5.2, axe.z);
    levelGroup.add(mount);

    const len = axe.length ?? 4.35;
    // Forged steel pendulum shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, len, 6), ironMat);
    shaft.position.y = -len * 0.5;
    shaft.castShadow = true;
    pivot.add(shaft);

    // Double-edged battle-axe blade oriented perpendicular to swing
    const bladeGroup = new THREE.Group();
    bladeGroup.position.y = -len + 0.18;
    const bladeCore = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 0.12), bladeSteelMat);
    bladeCore.castShadow = true;
    const edgeL = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12, 1, false, Math.PI, Math.PI), bladeEdgeMat);
    edgeL.rotation.x = Math.PI / 2;
    edgeL.position.set(-0.46, 0, 0);
    const edgeR = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12, 1, false, 0, Math.PI), bladeEdgeMat);
    edgeR.rotation.x = Math.PI / 2;
    edgeR.position.set(0.46, 0, 0);
    bladeGroup.add(bladeCore, edgeL, edgeR);

    // Rotate blade plane so the sharp edge slices along the swing direction
    if (axe.axis === 'z') {
      bladeGroup.rotation.y = Math.PI / 2;
    }

    pivot.add(bladeGroup);
    levelGroup.add(pivot);
    return { ...axe, pivot };
  });

  // Permanent pressure traps (stealth: true blends closely into the dark flagstones!)
  const pressureTraps = (levelData.pressureTraps ?? []).map((pt) => {
    const group = new THREE.Group();
    group.position.set(pt.x, 0, pt.z);
    const size = pt.half * 2;
    const isStealth = Boolean(pt.stealth);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(size + 0.1, isStealth ? 0.03 : 0.06, size + 0.1),
      ironMat
    );
    frame.position.y = isStealth ? 0.015 : 0.03;
    frame.receiveShadow = true;
    group.add(frame);

    const padMat = new THREE.MeshStandardMaterial({
      color: isStealth ? 0x3b353c : 0x7f1d1d,
      emissive: isStealth ? 0x7f1d1d : 0xdc2626,
      emissiveIntensity: isStealth ? 0.12 : 0.48,
      roughness: isStealth ? 0.88 : 0.72,
      flatShading: true
    });
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(size - 0.08, isStealth ? 0.04 : 0.08, size - 0.08),
      padMat
    );
    pad.position.y = isStealth ? 0.025 : 0.05;
    pad.receiveShadow = true;
    group.add(pad);

    const runeMat = new THREE.MeshBasicMaterial({
      color: isStealth ? 0xb45353 : 0xfca5a5,
      transparent: true,
      opacity: isStealth ? 0.2 : 0.65
    });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.68, 0.015, isStealth ? 0.055 : 0.1), runeMat);
    bar1.position.y = isStealth ? 0.05 : 0.095;
    bar1.rotation.y = Math.PI / 4;
    const bar2 = bar1.clone();
    bar2.rotation.y = -Math.PI / 4;
    group.add(bar1, bar2);

    levelGroup.add(group);
    return { ...pt, group, padMat, runeMat };
  });

  // Textured stone pillars with plinths & capitals
  const pillarShaftMat = makeTexturedMat(wallTex, 2.2, 1.8, {
    color: 0xbac4d4,
    roughness: 0.86,
    bumpScale: 0.11
  });
  (levelData.pillars ?? []).forEach(({ x, z }) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.7), stoneLight);
    base.position.y = 0.275;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 3.3, 12), pillarShaftMat);
    shaft.position.y = 2.2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 1.65), stoneLight);
    cap.position.y = 4.08;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    levelGroup.add(group);
  });

  // Wall torches (kept to 4-6 non-shadow PointLights for integrated GPU performance)
  const torches = [];
  const torchSpecs = levelData.torches ?? [
    [b.innerMinX + 0.08, 2.5, -4.6, 'left'],
    [b.innerMinX + 0.08, 2.5, 4.6, 'left'],
    [b.innerMaxX - 0.08, 2.5, -4.6, 'right'],
    [b.innerMaxX - 0.08, 2.5, 4.6, 'right']
  ];
  torchSpecs.forEach(([x, y, z, side]) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const stick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.7, 0.14), woodMat);
    stick.rotation.z = side === 'left' ? -0.45 : 0.45;
    group.add(stick);

    const ironMat = makeLowPolyMat(0x1f2937, 0.65, 0.45);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), ironMat);
    bracket.position.set(side === 'left' ? 0.08 : -0.08, 0.08, 0);
    group.add(bracket);

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff7b00,
      emissiveIntensity: 2.2,
      flatShading: true
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 5), flameMat);
    flame.position.set(side === 'left' ? 0.2 : -0.2, 0.5, 0);
    group.add(flame);

    const core = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.28, 4),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb })
    );
    core.position.set(0, -0.06, 0);
    flame.add(core);

    const light = new THREE.PointLight(0xff9b42, 24, 16, 2);
    light.position.set(side === 'left' ? 0.55 : -0.55, 0.65, 0);
    group.add(light);

    levelGroup.add(group);
    torches.push({ flame, light, phase: x * 0.7 + z * 0.4 });
  });

  // Floating dust motes scaled to room size
  const moteCount = 75;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (Math.random() - 0.5) * (roomW - 2);
    motePositions[i * 3 + 1] = 0.6 + Math.random() * 4.2;
    motePositions[i * 3 + 2] = (Math.random() - 0.5) * (roomD - 2);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xfde68a, size: 0.085, transparent: true, opacity: 0.55 })
  );
  levelGroup.add(motePoints);

  // Pressure plates & glowing floor conduits
  const plates = levelData.plates.map((p) => {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 2.2),
      makeLowPolyMat(0x4b5563, 0.8)
    );
    frame.position.set(p.x, 0.05, p.z);
    frame.receiveShadow = true;
    levelGroup.add(frame);

    const padMat = new THREE.MeshStandardMaterial({
      color: p.color,
      emissive: p.color,
      emissiveIntensity: 0.25,
      roughness: 0.4,
      flatShading: true
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 1.72), padMat);
    pad.position.set(p.x, 0.1, p.z);
    pad.receiveShadow = true;
    levelGroup.add(pad);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), padMat);
    crystal.position.set(p.x, 0.58, p.z);
    crystal.visible = false;
    levelGroup.add(crystal);

    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0x3b485e,
      emissive: p.color,
      emissiveIntensity: 0.05,
      roughness: 0.6,
      flatShading: true
    });
    p.conduits.forEach(([cx, cz, cw, cd]) => {
      addBox(cx, 0.045, cz, cw, 0.03, cd, conduitMat, false, true);
    });

    return {
      id: p.id,
      x: p.x,
      z: p.z,
      radius: PLATE_RADIUS,
      forInnerGate: p.forInnerGate ?? null,
      active: false,
      pad,
      padMat,
      conduitMat,
      crystal,
      accentHex: p.color
    };
  });

  // Pushable weathered-oak rune crates with riveted iron corner bands
  const crateBodyMat = makeTexturedMat(woodTex, 1, 1, {
    color: 0xd9b38c,
    roughness: 0.84,
    bumpScale: 0.09
  });
  const crateTrimMat = makeTexturedMat(ironTex, 2, 0.4, {
    color: 0x8b95a5,
    roughness: 0.48,
    metalness: 0.58,
    bumpScale: 0.05
  });
  const crates = levelData.crates.map((c) => {
    const size = c.half * 2;
    const group = new THREE.Group();
    group.position.set(c.x, 0, c.z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), crateBodyMat);
    body.position.y = c.half;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const bandTop = new THREE.Mesh(
      new THREE.BoxGeometry(size + 0.06, 0.14, size + 0.06),
      crateTrimMat
    );
    bandTop.position.y = size - 0.16;
    bandTop.castShadow = true;
    group.add(bandTop);

    const bandBot = new THREE.Mesh(
      new THREE.BoxGeometry(size + 0.06, 0.14, size + 0.06),
      crateTrimMat
    );
    bandBot.position.y = 0.16;
    bandBot.castShadow = true;
    group.add(bandBot);

    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      flatShading: true
    });
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), runeMat);
    rune.position.y = size + 0.14;
    group.add(rune);

    levelGroup.add(group);
    return {
      id: c.id,
      spawnX: c.x,
      spawnZ: c.z,
      x: c.x,
      z: c.z,
      half: c.half,
      group,
      rune,
      runeMat
    };
  });

  // Inspectable clue tablets
  const clues = (levelData.clues ?? []).map((cl) => {
    const group = new THREE.Group();
    group.position.set(cl.x, 0, cl.z);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.75), stoneLight);
    plinth.position.y = 0.325;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.18), stoneDark);
    tablet.position.set(0, 0.96, 0);
    tablet.rotation.x = -0.22;
    tablet.castShadow = true;
    group.add(tablet);

    const glyphMat = new THREE.MeshStandardMaterial({
      color: cl.color,
      emissive: cl.color,
      emissiveIntensity: 0.7,
      flatShading: true
    });
    const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.21), glyphMat);
    glyph.position.set(0, 0.96, 0);
    glyph.rotation.x = -0.22;
    group.add(glyph);

    levelGroup.add(group);
    return {
      ...cl,
      group,
      glyphMat,
      discovered: false
    };
  });

  // Floating carry-over item pickups on stone pedestals
  const items = (levelData.items ?? []).map((it) => {
    const group = new THREE.Group();
    group.position.set(it.x, 0, it.z);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.78, 6), stoneLight);
    pedestal.position.y = 0.39;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);

    const relicMat = new THREE.MeshStandardMaterial({
      color: it.color,
      emissive: it.color,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.3,
      flatShading: true
    });
    let relic = null;
    if (it.id === 'pickaxe') {
      relic = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.11), woodMat);
      handle.rotation.z = 0.3;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.15), relicMat);
      head.position.set(-0.08, 0.28, 0);
      head.rotation.z = 0.3;
      relic.add(handle, head);
    } else {
      relic = new THREE.Mesh(
        it.id === 'sun_lantern'
          ? new THREE.OctahedronGeometry(0.32, 0)
          : new THREE.ConeGeometry(0.24, 0.62, 4),
        relicMat
      );
      relic.castShadow = true;
    }
    relic.position.y = 1.28;
    group.add(relic);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.7, 10),
      new THREE.MeshBasicMaterial({ color: it.color, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    group.add(halo);

    levelGroup.add(group);
    return {
      ...it,
      group,
      relic,
      halo,
      collected: false
    };
  });

  // Interactive ordered rune sequence pillars
  const runePillars = (levelData.runeSequence?.pillars ?? []).map((rp) => {
    const group = new THREE.Group();
    group.position.set(rp.x, 0, rp.z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 1.35, 6), stoneMid);
    base.position.y = 0.675;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.9), stoneLight);
    cap.position.y = 1.42;
    cap.castShadow = true;
    group.add(cap);

    const orbMat = new THREE.MeshStandardMaterial({
      color: rp.color,
      emissive: rp.color,
      emissiveIntensity: 0.25,
      roughness: 0.25,
      flatShading: true
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), orbMat);
    orb.position.y = 1.98;
    orb.castShadow = true;
    group.add(orb);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.85, 8),
      new THREE.MeshBasicMaterial({
        color: rp.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    levelGroup.add(group);
    return {
      ...rp,
      group,
      orb,
      orbMat,
      ring,
      lit: false
    };
  });

  // Level 1 special: Hide rear wall exit arch when this level uses a Floor Gate hatch
  const hasFloorGate = Boolean(levelData.floorGate);
  if (hasFloorGate) {
    gateMesh.visible = false;
    portalMesh.visible = false;
    portalRing.visible = false;
  }

  // Keeper NPC (Level 1 Main Hall guide & Key Forger)
  let npcObj = null;
  if (levelData.npc) {
    const n = levelData.npc;
    const npcGroup = new THREE.Group();
    npcGroup.position.set(n.x, 0, n.z);

    const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.2, 12), stoneLight);
    dais.position.y = 0.1;
    dais.receiveShadow = true;
    npcGroup.add(dais);

    const robeMat = makeLowPolyMat(0x1e3a5f, 0.85);
    const goldTrimMat = makeLowPolyMat(0xfbbf24, 0.4, 0.55);
    const skinMat = makeLowPolyMat(0xecc298, 0.82);
    const beardMat = makeLowPolyMat(0xe2e8f0, 0.9);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.15, 7), robeMat);
    body.position.y = 0.78;
    body.castShadow = true;
    npcGroup.add(body);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.2, 7), goldTrimMat);
    collar.position.y = 1.28;
    npcGroup.add(collar);

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), skinMat);
    head.position.y = 1.56;
    head.castShadow = true;
    npcGroup.add(head);

    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 6), beardMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, 1.38, 0.16);
    npcGroup.add(beard);

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.45, 7), robeMat);
    hat.position.set(0, 1.88, -0.02);
    hat.rotation.x = -0.14;
    hat.castShadow = true;
    npcGroup.add(hat);

    // Golden lantern staff
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.7, 6), woodMat);
    staff.position.set(0.42, 1.0, 0.12);
    npcGroup.add(staff);

    const staffGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.9,
      flatShading: true
    });
    const staffOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), staffGlowMat);
    staffOrb.position.set(0.42, 1.92, 0.12);
    npcGroup.add(staffOrb);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.08, 1.22, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.045;
    npcGroup.add(halo);

    const badge = createNameplateSprite(n.name, 0xfbbf24);
    badge.position.y = 2.48;
    npcGroup.add(badge);

    // Pulsing quest marker floating above the Keeper
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xfde68a })
    );
    marker.position.y = 2.86;
    npcGroup.add(marker);

    levelGroup.add(npcGroup);
    npcObj = { ...n, group: npcGroup, staffOrb, marker, halo };
  }

  // Riddle Pedestal (West Chamber)
  let riddleObj = null;
  if (levelData.riddlePuzzle) {
    const rp = levelData.riddlePuzzle;
    const g = new THREE.Group();
    g.position.set(rp.x, 0, rp.z);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.0, 0.72), stoneLight);
    plinth.position.y = 0.5;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      flatShading: true
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.14), screenMat);
    slab.position.set(0, 1.18, 0.08);
    slab.rotation.x = -0.35;
    g.add(slab);

    const label = createNameplateSprite('Riddle Gate', 0x34d399);
    label.position.y = 1.95;
    g.add(label);

    levelGroup.add(g);
    riddleObj = { ...rp, group: g, screenMat };
  }

  // 9-Dot Memory Safe Console (East Chamber)
  let memoryObj = null;
  if (levelData.memoryPuzzle) {
    const mp = levelData.memoryPuzzle;
    const g = new THREE.Group();
    g.position.set(mp.x, 0, mp.z);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.85), ironMat);
    body.position.y = 0.575;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const safeMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.85,
      flatShading: true
    });
    // 3x3 miniature glowing dot matrix on the front face of the safe
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), safeMat);
        dot.position.set((c - 1) * 0.24, 0.78 - r * 0.22, 0.44);
        g.add(dot);
      }
    }

    const label = createNameplateSprite('Memory Safe', 0xa78bfa);
    label.position.y = 1.95;
    g.add(label);

    levelGroup.add(g);
    memoryObj = { ...mp, group: g, safeMat };
  }

  // Recessed Floor Gate Hatch (opens straight to Level 2 once Forged Gate Key is used!)
  let floorGateObj = null;
  if (levelData.floorGate) {
    const fg = levelData.floorGate;
    const g = new THREE.Group();
    g.position.set(fg.x, 0, fg.z);

    // Outer stone frame ring
    const rim = new THREE.Mesh(new THREE.TorusGeometry(fg.radius, 0.2, 8, 24), stoneLight);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.06;
    g.add(rim);

    // Glowing cyan portal shaft beneath the hatch doors
    const pitMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.6,
      roughness: 0.25
    });
    const pit = new THREE.Mesh(new THREE.CircleGeometry(fg.radius - 0.06, 24), pitMat);
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.02;
    g.add(pit);

    // Two sliding wrought-iron floor hatch doors
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(fg.radius * 0.98, 0.12, fg.radius * 1.9), ironMat);
    doorL.position.set(-fg.radius * 0.49, 0.08, 0);
    doorL.castShadow = true;
    doorL.receiveShadow = true;
    const doorR = doorL.clone();
    doorR.position.x = fg.radius * 0.49;
    g.add(doorL, doorR);

    // Glowing lock emblem sitting on the center seam when sealed
    const sealMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 1.2,
      flatShading: true
    });
    const seal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), sealMat);
    seal.position.set(0, 0.36, 0);
    g.add(seal);

    const fgLabel = createNameplateSprite('Floor Gate', 0xfbbf24);
    fgLabel.position.y = 1.45;
    g.add(fgLabel);

    levelGroup.add(g);
    floorGateObj = { ...fg, group: g, doorL, doorR, seal, sealMat, pitMat };
  }

  return {
    levelGroup,
    bounds: b,
    colliders,
    plates,
    crates,
    clues,
    items,
    innerGates,
    breakableWalls,
    traps,
    pressureTraps,
    pendulumAxes,
    runePillars,
    npc: npcObj,
    riddle: riddleObj,
    memory: memoryObj,
    floorGate: floorGateObj,
    gateMesh,
    gateStripeMat,
    portalMat,
    portalRing,
    torches,
    motePoints
  };
}

// Dedicated uncluttered Hero Showcase stage for the Home Screen & Wardrobe.
// Shows ONLY your custom explorer on a glowing stepped runic pedestal with banners & dust motes.
export function buildHomeShowcaseStage(scene) {
  const group = new THREE.Group();
  scene.add(group);

  const floorTex = getFloorTextureSet();
  const wallTex = getWallTextureSet();

  const stoneDark = makeTexturedMat(floorTex, 5, 5, { color: 0x94a3b8, roughness: 0.86, bumpScale: 0.09 });
  const stoneMid = makeTexturedMat(wallTex, 3, 0.5, { color: 0xaab4c7, roughness: 0.86, bumpScale: 0.08 });
  const stoneLight = makeTexturedMat(wallTex, 2, 0.5, { color: 0xc2ccd9, roughness: 0.82, bumpScale: 0.06 });
  const goldMat = makeLowPolyMat(0xfbbf24, 0.35, 0.55);
  const clothMat = makeLowPolyMat(0x7f1d1d, 0.9);

  // Clean wide floor
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.4, 24), stoneDark);
  floor.position.y = -0.22;
  floor.receiveShadow = true;
  group.add(floor);

  // Stepped circular hero dais
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.22, 24), stoneMid);
  step1.position.y = 0.08;
  step1.receiveShadow = true;
  group.add(step1);

  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.16, 24), stoneLight);
  step2.position.y = 0.24;
  step2.receiveShadow = true;
  group.add(step2);

  // Gold outer rim ring
  const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.045, 8, 32), goldMat);
  goldRim.rotation.x = Math.PI / 2;
  goldRim.position.y = 0.32;
  group.add(goldRim);

  // Soft pulsing arcane ring right beneath your explorer's boots
  const runeRingMat = new THREE.MeshBasicMaterial({
    color: 0x5eead4,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72
  });
  const runeRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.06, 32), runeRingMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.33;
  group.add(runeRing);

  // Atmospheric curved stone pillars & banners framing the backdrop
  const pillarPositions = [
    [-3.6, 3.8],
    [3.6, 3.8],
    [-6.2, 1.8],
    [6.2, 1.8]
  ];
  pillarPositions.forEach(([px, pz], idx) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 6.2, 8), stoneMid);
    shaft.position.set(px, 3.1, pz);
    group.add(shaft);

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 1.3), stoneLight);
    base.position.set(px, 0.25, pz);
    group.add(base);

    if (idx < 2) {
      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.4, 0.06), clothMat);
      banner.position.set(px, 3.4, pz - 0.54);
      group.add(banner);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.08), goldMat);
      trim.position.set(px, 2.18, pz - 0.54);
      group.add(trim);
    }
  });

  // Gentle floating golden dust motes around the pedestal
  const moteCount = 55;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = 1.2 + Math.random() * 5.2;
    motePositions[i * 3] = Math.cos(angle) * rad;
    motePositions[i * 3 + 1] = 0.45 + Math.random() * 3.8;
    motePositions[i * 3 + 2] = Math.sin(angle) * rad;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xfde68a, size: 0.07, transparent: true, opacity: 0.62 })
  );
  group.add(motePoints);

  return { group, runeRing, runeRingMat, motePoints, heroFloorY: 0.32 };
}
