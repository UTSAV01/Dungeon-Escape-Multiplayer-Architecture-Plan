import * as THREE from 'three';
import { createNameplateSprite } from './effects.js';
import {
  BODY_TYPES,
  EYE_COLORS,
  HAIR_COLORS,
  SKIN_TONES,
  findById,
  sanitizeAppearance
} from './character.js';
import {
  getFabricTextureSet,
  getLeatherTextureSet,
  getHairTextureSet,
  getSkinTexture
} from './charTextures.js';

// Re-export pure collision helpers so existing imports from player.js keep working
// while allowing the Node.js server to import collision.js without Three.js.
export {
  PLAYER_RADIUS,
  resolveCircleBox,
  resolvePartnerSeparation,
  pushCrateAndResolve
} from './collision.js';

function makeFabricMat(color, roughness = 0.84, metalness = 0.03) {
  const tex = getFabricTextureSet();
  return new THREE.MeshStandardMaterial({
    color,
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.022,
    roughness,
    metalness,
    flatShading: false
  });
}

function makeLeatherMat(color, roughness = 0.62, metalness = 0.06) {
  const tex = getLeatherTextureSet();
  return new THREE.MeshStandardMaterial({
    color,
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.025,
    roughness,
    metalness,
    flatShading: false
  });
}

function makeHairMat(color) {
  const tex = getHairTextureSet();
  return new THREE.MeshStandardMaterial({
    color,
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.028,
    roughness: 0.56,
    metalness: 0.12,
    flatShading: false
  });
}

function makeSkinMat(color) {
  return new THREE.MeshStandardMaterial({
    color,
    map: getSkinTexture(),
    roughness: 0.58,
    metalness: 0.02,
    flatShading: false
  });
}

function makeMetalMat(color, roughness = 0.3, metalness = 0.82) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false
  });
}

function makeGlowMat(color, emissive, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.22,
    metalness: 0.15,
    flatShading: false
  });
}

function resolveArchetype(characterId, tunicHex) {
  if (
    characterId === 'pathfinder' ||
    characterId === 'tinkerer' ||
    characterId === 'scholar' ||
    characterId === 'keykeeper'
  ) {
    return characterId;
  }
  if (tunicHex === 0xfbbf24) return 'tinkerer';
  if (tunicHex === 0xa78bfa) return 'scholar';
  if (tunicHex === 0xfb7185) return 'keykeeper';
  return 'pathfinder';
}

function addCoiledRope(parent, mat, x, y, z) {
  const rope = new THREE.Group();
  rope.position.set(x, y, z);
  const outer = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16), mat);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, 8, 14), mat);
  inner.position.z = 0.012;
  rope.add(outer, inner);
  rope.rotation.y = Math.PI / 2;
  parent.add(rope);
}

function addBeltPouch(parent, leatherMat, brassMat, x, y, z, rotY = 0) {
  const pouch = new THREE.Group();
  pouch.position.set(x, y, z);
  pouch.rotation.y = rotY;
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.125, 0.07), leatherMat);
  bag.castShadow = true;
  const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.022, 4, 8), leatherMat);
  flap.rotation.z = Math.PI / 2;
  flap.scale.set(1, 0.9, 0.85);
  flap.position.set(0, 0.055, 0.004);
  const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), brassMat);
  clasp.position.set(0, 0.02, 0.04);
  pouch.add(bag, flap, clasp);
  parent.add(pouch);
}

// Semi-realistic, smooth, PBR-textured 3D humanoid explorer builder.
// - Anatomical ~1:6.5 head-to-body ratio, LatheGeometry sculpted torso, realistic layered eyes
// - Woven fabric, pebbled stitched leather, brushed hair strands, subtle skin micro-grain
// - Full real-time customization (archetype, body type, gender, skin, eyes, hair, headwear, outfit)
// - Grounded at y = 0.000, facing +Z, ~1.72 units tall
export function createAdventurerMesh(
  tunicHex,
  trimHex,
  nameplateText = null,
  rawAppearance = null,
  explicitCharacterId = null
) {
  const appearance = sanitizeAppearance(rawAppearance, tunicHex, trimHex);
  const archetype = resolveArchetype(explicitCharacterId ?? appearance.characterId, tunicHex ?? appearance.tunic);
  const bodySpec = findById(BODY_TYPES, appearance.bodyType);

  const isFem = appearance.gender === 'feminine' || (appearance.gender === 'neutral' && (archetype === 'scholar' || archetype === 'keykeeper'));
  const isMasc = appearance.gender === 'masculine';

  const shoulderW = bodySpec.shoulderScale * (isMasc ? 1.1 : isFem ? 0.88 : 1.0);
  const waistW = bodySpec.torsoScale * (isFem ? 0.8 : isMasc ? 1.02 : 0.92);
  const hipW = bodySpec.hipScale * (isFem ? 1.08 : 0.96);
  const heightScale = bodySpec.heightScale * (isFem ? 0.97 : isMasc ? 1.02 : 1.0);

  // Shared PBR Materials
  const primaryMat = makeFabricMat(appearance.tunic, 0.82, 0.03);
  const trimMat = makeFabricMat(appearance.trim, 0.84, 0.05);
  const creamClothMat = makeFabricMat(0xe8dfd0, 0.86, 0.0);
  const indigoClothMat = makeFabricMat(0x28264d, 0.84, 0.04);
  const trouserMat = makeFabricMat(archetype === 'tinkerer' ? 0x423328 : 0x2a313d, 0.88, 0.03);
  const leatherMat = makeLeatherMat(0x6e472f, 0.58, 0.06);
  const leatherDarkMat = makeLeatherMat(0x3a2820, 0.62, 0.06);
  const ropeMat = makeFabricMat(0xcab48c, 0.94, 0.0);
  const skinMat = makeSkinMat(findById(SKIN_TONES, appearance.skinTone).hex);
  const lipMat = makeSkinMat(isFem ? 0xb96a66 : 0xa5695b);
  const hairMat = makeHairMat(findById(HAIR_COLORS, appearance.hairColor).hex);
  const irisHex = findById(EYE_COLORS, appearance.eyeColor).hex;
  const irisMat = new THREE.MeshStandardMaterial({ color: irisHex, roughness: 0.18, metalness: 0.12 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.25 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0f18, roughness: 0.1 });
  const specDotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const brassMat = makeMetalMat(0xd4a644, 0.28, 0.82);
  const steelMat = makeMetalMat(0xcbd5e1, 0.26, 0.85);

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.set(1, heightScale, 1);
  root.add(bodyGroup);

  let ponytailPivot = null;
  let scarfPivot = null;
  let crystalMesh = null;
  let lanternMat = null;
  let baseLanternIntensity = 1.65;
  let cloakPivot = new THREE.Group();
  bodyGroup.add(cloakPivot);

  // =========================================================
  // 1. ARTICULATED LEGS & SCULPTED LEATHER BOOTS (y = 0.000)
  // =========================================================
  const legPivotY = 0.72;
  const makeLeg = (xSign) => {
    const pivot = new THREE.Group();
    pivot.position.set(xSign * 0.108 * hipW, legPivotY, 0);

    // Thigh tapering naturally to knee
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088 * hipW, 0.068 * waistW, 0.34, 12),
      trouserMat
    );
    thigh.position.y = -0.17;
    thigh.castShadow = true;
    pivot.add(thigh);

    // Knee joint (sculpted leather knee guard for Tinkerer!)
    const knee = new THREE.Mesh(
      new THREE.SphereGeometry(0.066, 10, 10),
      archetype === 'tinkerer' ? leatherMat : trouserMat
    );
    knee.position.set(0, -0.34, 0.012);
    knee.scale.set(0.95, 1.0, 1.05);
    pivot.add(knee);

    // Calf / tall leather boot shaft
    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.056, 0.28, 12),
      archetype === 'scholar' ? leatherDarkMat : leatherMat
    );
    bootShaft.position.y = -0.49;
    bootShaft.castShadow = true;
    pivot.add(bootShaft);

    // Folded leather boot cuff
    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.017, 7, 14),
      leatherDarkMat
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.37;
    pivot.add(cuff);

    // Distinct boot heel + sculpted forefoot/toe resting strictly at -0.72 (world y = 0.000)
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.08, 0.095), leatherDarkMat);
    heel.position.set(0, -0.68, -0.025);
    heel.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.036, 0.23), leatherDarkMat);
    sole.position.set(0, -0.702, 0.04);
    const toe = new THREE.Mesh(
      new THREE.SphereGeometry(0.058, 10, 8),
      archetype === 'scholar' ? leatherDarkMat : leatherMat
    );
    toe.scale.set(0.95, 0.68, 1.65);
    toe.position.set(0, -0.662, 0.085);
    toe.castShadow = true;
    pivot.add(heel, sole, toe);

    return pivot;
  };

  const leftLegPivot = makeLeg(-1);
  const rightLegPivot = makeLeg(1);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // =========================================================
  // 2. ANATOMICAL LATHE TORSO, GARMENT, BELT & POUTCHES
  // =========================================================
  const torsoProfile = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.165 * hipW, 0.02),   // lower hips
    new THREE.Vector2(0.175 * hipW, 0.12),   // pelvis peak
    new THREE.Vector2(0.138 * waistW, 0.25), // natural waist
    new THREE.Vector2(0.175 * shoulderW, 0.42), // ribcage
    new THREE.Vector2(0.205 * shoulderW, 0.56), // broad upper chest
    new THREE.Vector2(0.13 * shoulderW, 0.63),  // collarbone slope
    new THREE.Vector2(0.068, 0.66)           // neck base
  ];
  const torsoMat = archetype === 'scholar' ? indigoClothMat : primaryMat;
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 16), torsoMat);
  torso.scale.set(1.06, 1.0, 0.72);
  torso.position.y = 0.68;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Subtle cream shirt collar & vest opening for Tinkerer / Keykeeper
  if (archetype === 'tinkerer' || archetype === 'keykeeper') {
    const shirtFront = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.09, 0.24, 10),
      creamClothMat
    );
    shirtFront.scale.set(0.95, 1, 0.65);
    shirtFront.position.set(0, 1.18, 0.065);
    bodyGroup.add(shirtFront);
  }

  // Tailored flared coat/tunic skirt
  const skirtBotR = (isFem ? 0.26 : 0.235) * hipW;
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.165 * hipW, skirtBotR, isFem ? 0.28 : 0.24, 16, 1, true),
    torsoMat
  );
  skirt.material.side = THREE.DoubleSide;
  skirt.scale.set(1.06, 1, 0.76);
  skirt.position.y = isFem ? 0.68 : 0.69;
  skirt.castShadow = true;
  bodyGroup.add(skirt);

  const skirtHem = new THREE.Mesh(
    new THREE.TorusGeometry(skirtBotR, 0.015, 7, 20),
    trimMat
  );
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.scale.set(1.06, 0.76, 1);
  skirtHem.position.y = isFem ? 0.545 : 0.575;
  bodyGroup.add(skirtHem);

  // Pebbled leather waist belt & forged brass buckle
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.146 * waistW, 0.032, 8, 22),
    leatherDarkMat
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.08, 0.78, 1);
  belt.position.y = 0.92;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.072, 0.032), brassMat);
  buckle.position.set(0, 0.92, 0.132 * waistW);
  bodyGroup.add(buckle);

  // Diagonal chest leather strap with buckle
  const strap = new THREE.Mesh(
    new THREE.TorusGeometry(0.245, 0.022, 6, 22),
    leatherMat
  );
  strap.scale.set(0.95 * shoulderW, 1.15, 0.68);
  strap.position.set(0, 1.09, 0);
  strap.rotation.z = archetype === 'scholar' ? -0.62 : 0.62;
  strap.rotation.y = Math.PI / 2;
  bodyGroup.add(strap);

  addBeltPouch(bodyGroup, leatherMat, brassMat, -0.175 * hipW, 0.85, 0.03, 0.25);
  addBeltPouch(bodyGroup, leatherMat, brassMat, 0.175 * hipW, 0.85, 0.03, -0.25);

  // Flowing woven shoulder cape / cloak (Pathfinder & Scholar)
  if (archetype === 'pathfinder' || archetype === 'scholar') {
    cloakPivot.position.set(0, 1.26, -0.04);
    const mantle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13 * shoulderW, 0.31 * shoulderW, 0.36, 16, 1, true),
      primaryMat
    );
    mantle.material.side = THREE.DoubleSide;
    mantle.scale.set(1.05, 1, 0.82);
    mantle.position.y = -0.16;
    mantle.castShadow = true;
    cloakPivot.add(mantle);

    // Draped long back cloak panel
    const backCape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15 * shoulderW, 0.27 * hipW, 0.68, 12, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      trimMat
    );
    backCape.material.side = THREE.DoubleSide;
    backCape.position.set(0, -0.34, -0.04);
    backCape.castShadow = true;
    cloakPivot.add(backCape);

    if (archetype === 'scholar') {
      const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), brassMat);
      clasp.position.set(0, -0.04, 0.145);
      cloakPivot.add(clasp);
    }
  }

  // Keykeeper draped woven coral scarf with animated back tails
  if (archetype === 'keykeeper') {
    const scarfWrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.046, 10, 18),
      primaryMat
    );
    scarfWrap.rotation.x = Math.PI / 2;
    scarfWrap.position.set(0, 1.32, 0);
    bodyGroup.add(scarfWrap);

    const frontTail = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.32, 0.026), trimMat);
    frontTail.position.set(-0.075, 1.15, 0.135);
    frontTail.rotation.z = -0.12;
    bodyGroup.add(frontTail);

    scarfPivot = new THREE.Group();
    scarfPivot.position.set(0.03, 1.29, -0.11);
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.022), primaryMat);
    t1.position.set(-0.04, -0.19, -0.05);
    t1.rotation.set(0.22, 0, -0.12);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.3, 0.02), trimMat);
    t2.position.set(0.045, -0.15, -0.07);
    t2.rotation.set(0.28, 0, 0.15);
    scarfPivot.add(t1, t2);
    bodyGroup.add(scarfPivot);
  }

  // =========================================================
  // 3. ARTICULATED ARMS, BRACERS & SCULPTED HANDS
  // =========================================================
  const makeArm = (xSign) => {
    const pivot = new THREE.Group();
    pivot.position.set(xSign * 0.225 * shoulderW, 1.23, 0);

    const isRolled = archetype === 'tinkerer' || archetype === 'keykeeper';
    const sleeveMat = isRolled ? creamClothMat : torsoMat;

    // Deltoid shoulder cap
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), sleeveMat);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    // Upper arm
    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.052, 0.24, 10),
      sleeveMat
    );
    upper.position.y = -0.12;
    upper.castShadow = true;
    pivot.add(upper);

    if (isRolled) {
      const roll = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 7, 12), creamClothMat);
      roll.rotation.x = Math.PI / 2;
      roll.position.y = -0.22;
      pivot.add(roll);
    }

    // Elbow + forearm / leather bracer
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), isRolled ? skinMat : sleeveMat);
    elbow.position.y = -0.245;
    pivot.add(elbow);

    const foreMat = archetype === 'pathfinder' ? leatherMat : isRolled ? skinMat : trimMat;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.22, 10), foreMat);
    forearm.position.y = -0.355;
    forearm.castShadow = true;
    pivot.add(forearm);

    if (archetype === 'tinkerer' || archetype === 'scholar') {
      const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.1, 10), leatherDarkMat);
      bracer.position.y = -0.41;
      pivot.add(bracer);
    }

    // Sculpted palm + thumb
    const handMat = archetype === 'pathfinder' ? leatherDarkMat : skinMat;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), handMat);
    palm.scale.set(0.82, 1.12, 0.72);
    palm.position.y = -0.49;
    palm.castShadow = true;
    pivot.add(palm);

    return pivot;
  };

  const leftArmPivot = makeArm(-1);
  const rightArmPivot = makeArm(1);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  // Keykeeper asymmetrical leather shoulder pauldron
  if (archetype === 'keykeeper') {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      leatherMat
    );
    pauldron.position.set(-0.22 * shoulderW, 1.24, 0);
    pauldron.rotation.z = 0.35;
    pauldron.castShadow = true;
    bodyGroup.add(pauldron);
  }

  // =========================================================
  // 4. SCULPTED HEAD, FACE, EYES (WITH IRIS) & LIPS
  // =========================================================
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.13, 12), skinMat);
  neck.position.y = 1.34;
  bodyGroup.add(neck);

  // Slightly elongated oval cranium + tapered jaw/chin
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 18, 16), skinMat);
  head.position.set(0, 1.495, 0);
  head.scale.set(0.94, 1.12, 0.98);
  head.castShadow = true;
  bodyGroup.add(head);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), skinMat);
  jaw.position.set(0, 1.405, 0.042);
  jaw.scale.set(1.02, 0.82, 0.92);
  bodyGroup.add(jaw);

  // Ears
  [-0.134, 0.134].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    ear.scale.set(0.48, 1.1, 0.72);
    ear.position.set(ex, 1.48, -0.01);
    bodyGroup.add(ear);
  });

  // Natural nose bridge + tip
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.034, 4, 8), skinMat);
  nose.rotation.x = 0.18;
  nose.position.set(0, 1.468, 0.134);
  bodyGroup.add(nose);

  // Soft lips
  const lips = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.032, 4, 8), lipMat);
  lips.rotation.z = Math.PI / 2;
  lips.position.set(0, 1.412, 0.12);
  bodyGroup.add(lips);

  // Realistic layered eyes (sclera -> colored iris -> dark pupil -> specular spark) + brows
  [-0.048, 0.048].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), scleraMat);
    sclera.scale.set(1.15, 0.78, 0.65);
    sclera.position.set(ex, 1.502, 0.12);
    bodyGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 10, 8), irisMat);
    iris.position.set(ex, 1.502, 0.131);
    bodyGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), pupilMat);
    pupil.position.set(ex, 1.502, 0.141);
    bodyGroup.add(pupil);

    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 6, 6), specDotMat);
    spark.position.set(ex + 0.005, 1.509, 0.145);
    bodyGroup.add(spark);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.034, 4, 6), hairMat);
    brow.rotation.z = Math.PI / 2 + (ex < 0 ? (isMasc ? -0.14 : 0.06) : isMasc ? 0.14 : -0.06);
    brow.position.set(ex, 1.54, 0.126);
    bodyGroup.add(brow);
  });

  // =========================================================
  // 5. TEXTURED HAIRSTYLES & HEADWEAR (~1.72 total height)
  // =========================================================
  const hs = appearance.hairStyle;
  if (hs !== 'none') {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hairCap.scale.set(0.96, 1.12, 1.02);
    hairCap.position.set(0, 1.515, -0.012);
    hairCap.rotation.x = -0.22;
    hairCap.castShadow = true;
    bodyGroup.add(hairCap);

    // Swept front bangs framing forehead
    const bangs = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.11, 5, 10), hairMat);
    bangs.rotation.z = Math.PI / 2 - 0.14;
    bangs.position.set(0.012, 1.595, 0.088);
    bodyGroup.add(bangs);
  }

  if (hs === 'bob') {
    [-0.126, 0.126].forEach((hx) => {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.16, 6, 10), hairMat);
      lock.position.set(hx, 1.44, -0.01);
      lock.castShadow = true;
      bodyGroup.add(lock);
    });
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.1), hairMat);
    back.position.set(0, 1.44, -0.11);
    bodyGroup.add(back);
  } else if (hs === 'long') {
    const backFlow = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.34, 8, 12), hairMat);
    backFlow.scale.set(1.08, 1.0, 0.55);
    backFlow.position.set(0, 1.32, -0.125);
    backFlow.castShadow = true;
    bodyGroup.add(backFlow);
    [-0.125, 0.125].forEach((hx) => {
      const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.28, 6, 10), hairMat);
      side.position.set(hx, 1.36, 0.02);
      bodyGroup.add(side);
    });
  } else if (hs === 'ponytail') {
    ponytailPivot = new THREE.Group();
    ponytailPivot.position.set(0, 1.55, -0.13);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.013, 6, 12), primaryMat);
    ponytailPivot.add(tie);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 6, 12), hairMat);
    tail.position.set(0, -0.12, -0.08);
    tail.rotation.x = 0.45;
    tail.castShadow = true;
    ponytailPivot.add(tail);
    bodyGroup.add(ponytailPivot);
  } else if (hs === 'curly') {
    const puffGeo = new THREE.SphereGeometry(0.072, 10, 8);
    [
      [-0.1, 1.59, 0.05],
      [0.1, 1.59, 0.05],
      [0, 1.635, 0.0],
      [-0.12, 1.51, -0.06],
      [0.12, 1.51, -0.06],
      [0, 1.53, -0.13]
    ].forEach(([px, py, pz]) => {
      const p = new THREE.Mesh(puffGeo, hairMat);
      p.position.set(px, py, pz);
      p.castShadow = true;
      bodyGroup.add(p);
    });
  } else if (hs === 'braid') {
    ponytailPivot = new THREE.Group();
    ponytailPivot.position.set(0, 1.44, -0.125);
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(0.044 - i * 0.005, 8, 8),
        hairMat
      );
      seg.scale.set(0.95, 1.25, 0.85);
      seg.position.set(0, -0.06 - i * 0.085, -0.025 - i * 0.01);
      seg.castShadow = true;
      ponytailPivot.add(seg);
    }
    const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.009, 6, 10), brassMat);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(0, -0.35, -0.055);
    ponytailPivot.add(clasp);
    bodyGroup.add(ponytailPivot);
  }

  // Headwear options (independent & customizable!)
  const hw = appearance.headwear;
  if (hw === 'hood') {
    const cowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.172, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
      primaryMat
    );
    cowl.scale.set(1.04, 1.15, 1.12);
    cowl.position.set(0, 1.515, -0.032);
    cowl.rotation.x = -0.38;
    cowl.castShadow = true;
    bodyGroup.add(cowl);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.028, 8, 18), trimMat);
    rim.position.set(0, 1.495, 0.08);
    rim.rotation.x = 0.25;
    bodyGroup.add(rim);
  } else if (hw === 'wizard_hat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.032, 20), leatherDarkMat);
    brim.position.set(0, 1.615, -0.01);
    brim.rotation.x = -0.08;
    brim.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.168, 0.05, 18), brassMat);
    band.position.set(0, 1.648, -0.015);
    band.rotation.x = -0.08;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.162, 0.28, 18), trimMat);
    crown.position.set(0, 1.78, -0.05);
    crown.rotation.x = -0.22;
    crown.castShadow = true;
    bodyGroup.add(brim, band, crown);
  } else if (hw === 'goggles') {
    const gStrap = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.015, 6, 18), leatherDarkMat);
    gStrap.rotation.x = Math.PI / 2 - 0.14;
    gStrap.position.set(0, 1.57, 0);
    bodyGroup.add(gStrap);

    const lensMat = makeGlowMat(0x67e8f9, 0x0e7490, 0.45);
    [-0.052, 0.052].forEach((gx) => {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.036, 14), brassMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(gx, 1.585, 0.132);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.042, 12), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 1.585, 0.132);
      bodyGroup.add(bezel, lens);
    });
  } else if (hw === 'circlet') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.012, 8, 24), brassMat);
    band.rotation.x = Math.PI / 2 - 0.1;
    band.position.set(0, 1.565, 0);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.034, 0), makeGlowMat(0x7dd3fc, 0x0284c7, 1.1));
    gem.position.set(0, 1.575, 0.148);
    bodyGroup.add(band, gem);
  }

  // =========================================================
  // 6. STITCHED LEATHER BACKPACK & ARCHETYPE SIGNATURE GEAR
  // =========================================================
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 1.07, -0.17);
  bodyGroup.add(packGroup);

  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.16), leatherMat);
  packBody.castShadow = true;
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.1, 0.175), leatherDarkMat);
  packFlap.position.y = 0.13;
  packGroup.add(packBody, packFlap);

  let packLantern = null;
  if (archetype === 'pathfinder') {
    addCoiledRope(packGroup, ropeMat, -0.12, -0.02, -0.09);
    lanternMat = makeGlowMat(0xfde68a, 0xffa726, 1.8);
    baseLanternIntensity = 1.8;
    const lantern = new THREE.Group();
    lantern.position.set(0.12, -0.04, -0.11);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.04, 8), brassMat);
    cap.position.y = 0.065;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.095, 10), lanternMat);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.044, 0.026, 8), brassMat);
    base.position.y = -0.055;
    lantern.add(cap, glass, base);
    packGroup.add(lantern);
    packLantern = lantern;
  } else if (archetype === 'tinkerer') {
    const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.44, 12), creamClothMat);
    scroll.rotation.z = Math.PI / 2;
    scroll.position.set(0, 0.19, 0);
    scroll.castShadow = true;
    packGroup.add(scroll);

    lanternMat = makeGlowMat(0xfff3b0, 0xffb703, 1.85);
    baseLanternIntensity = 1.85;
    const lantern = new THREE.Group();
    lantern.position.set(0, 0.01, -0.12);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.095), lanternMat);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.045, 4), brassMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 0.075;
    lantern.add(cap, glow);
    packGroup.add(lantern);
    packLantern = lantern;
  } else if (archetype === 'scholar') {
    lanternMat = makeGlowMat(0xe9d5ff, 0xa855f7, 1.75);
    baseLanternIntensity = 1.75;
    crystalMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), lanternMat);
    crystalMesh.scale.set(0.76, 1.38, 0.76);
    crystalMesh.position.set(-0.22, 0.18, -0.07);
    packGroup.add(crystalMesh);
    packLantern = crystalMesh;
  } else if (archetype === 'keykeeper') {
    addCoiledRope(packGroup, ropeMat, 0.11, -0.02, -0.09);
    const key = new THREE.Group();
    key.position.set(-0.18, -0.06, -0.05);
    key.rotation.z = -0.1;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16), brassMat);
    bow.position.y = 0.1;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8), steelMat);
    shaft.position.y = -0.05;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 0.02), brassMat);
    tooth.position.set(0.03, -0.12, 0);
    key.add(bow, shaft, tooth);
    packGroup.add(key);

    lanternMat = makeGlowMat(0xfde68a, 0xfbbf24, 0.9);
    baseLanternIntensity = 0.9;
  }

  // --- Grounded Contact Shadow Blob & Active Selection Ring ---
  const shadowBlob = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 20),
    new THREE.MeshBasicMaterial({
      color: 0x050811,
      transparent: true,
      opacity: 0.44,
      depthWrite: false
    })
  );
  shadowBlob.rotation.x = -Math.PI / 2;
  shadowBlob.position.y = 0.032;
  root.add(shadowBlob);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.54, 0.66, 24),
    new THREE.MeshBasicMaterial({ color: appearance.tunic, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.052;
  root.add(ring);

  let nameplate = null;
  if (nameplateText) {
    nameplate = createNameplateSprite(nameplateText, appearance.tunic);
    nameplate.position.y = hw === 'wizard_hat' ? 2.28 : 2.1;
    root.add(nameplate);
  }

  return {
    root,
    bodyGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    cloakPivot,
    ponytailPivot,
    scarfPivot,
    crystalMesh,
    lanternMat,
    baseLanternIntensity,
    packLantern,
    shadowBlob,
    ring,
    nameplate
  };
}

export function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}
