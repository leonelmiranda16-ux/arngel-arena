import * as THREE from 'three';
import type { CharacterDefinition, FighterRuntime, WeaponStyle } from '../types/schema';

export interface FighterRig {
  setWeapon: (style: WeaponStyle) => void;
  seed: number;
  poseForm: string;
  poseUntil: number;
  castCount: number;
  hands: Array<{ wrist: THREE.Group; glove: THREE.Group }>;
  outlineMat: THREE.MeshBasicMaterial;
  shownState: string;
  lastState: string;
  attackCount: number;
  hitCount: number;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvisBone: THREE.Group;
  torso: THREE.Group;
  chestBone: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  hornsGroup: THREE.Group;
  crownMesh: THREE.Mesh;
  haloGroup: THREE.Group;
  hairGroup: THREE.Group;
  hairSpikesSuper: THREE.Group;
  orbitShards: THREE.Group;
  chargeOrbLeft: THREE.Mesh;
  chargeOrbRight: THREE.Mesh;
  weaponRight?: THREE.Group;
  weaponLeft?: THREE.Group;
  cape?: THREE.Mesh;
  auraShell: THREE.Mesh;
  auraInner: THREE.Mesh;
  shieldSphere: THREE.Mesh;
  stunRing: THREE.Mesh;
  transformRing: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  wingMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
  auraInnerMat: THREE.MeshBasicMaterial;
  primaryMats: THREE.MeshStandardMaterial[];
  baseScale: number;
  basePrimaryColor: THREE.Color;
  baseSecondaryColor: THREE.Color;
  baseAccentColor: THREE.Color;
  baseAuraColor: THREE.Color;
  baseHasWings: boolean;
  baseHasHorns: boolean;
  baseHasCrown: boolean;
  transformElapsed: number;
  koElapsed: number;
  initialized: boolean;
  smoothX: number;
  smoothY: number;
  smoothZ: number;
  smoothFacing: number;
  prevVy: number;
  squashY: number;
  weaponStyle: WeaponStyle;
  dispose: () => void;
}

const _tmpColor = new THREE.Color();
const _tmpScale = new THREE.Vector3();

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

import { POSES, POSE_DATA } from './FxLibrary';
import { buildSkin } from './SkinKit';
import { addOutlines, boot as buildBoot, face, hairStyle, hand, hashId } from './ModelKit';

function buildWeaponMesh(style: WeaponStyle, accentHex: string, secondaryHex: string): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2e8f0'),
    metalness: 0.94,
    roughness: 0.16,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondaryHex),
    metalness: 0.74,
    roughness: 0.34,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.45,
    metalness: 0.4,
    roughness: 0.22,
  });

  if (style === 'greatsword') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.44, 8), darkMat);
    hilt.position.y = 0.05;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.11, 0.16), glowMat);
    guard.position.y = 0.27;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.21, 1.65, 0.048), metalMat);
    blade.position.y = 1.1;
    blade.castShadow = true;
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.35, 0.068), glowMat);
    fuller.position.y = 1.02;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.148, 0.38, 4), metalMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 2.08;
    g.add(hilt, guard, blade, fuller, tip);
  } else if (style === 'dual_blades') {
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 8), darkMat);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.09), glowMat);
    guard.position.y = 0.14;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.06, 0.028), metalMat);
    blade.position.y = 0.68;
    blade.castShadow = true;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.02, 0.04), glowMat);
    edge.position.set(0.038, 0.68, 0);
    g.add(hilt, guard, blade, edge);
  } else if (style === 'staff') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 2.15, 10), darkMat);
    shaft.position.y = 0.74;
    shaft.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.038, 10, 22), glowMat);
    ring.position.y = 1.92;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.145, 0), glowMat);
    orb.position.y = 1.92;
    g.add(shaft, ring, orb);
  } else if (style === 'pistols') {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.115), darkMat);
    grip.position.set(0, -0.05, 0.04);
    grip.rotation.x = 0.22;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.13, 0.48), metalMat);
    body.position.set(0, 0.08, 0.22);
    body.castShadow = true;
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.09), glowMat);
    muzzle.position.set(0, 0.09, 0.49);
    g.add(grip, body, muzzle);
  } else if (style === 'scythe') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.38, 8), darkMat);
    shaft.position.y = 0.78;
    shaft.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.2, 8), glowMat);
    collar.position.y = 1.94;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.68, 0.34, 1.2, -0.26);
    bladeShape.quadraticCurveTo(0.62, 0.02, 0, -0.16);
    const blade = new THREE.Mesh(
      new THREE.ExtrudeGeometry(bladeShape, { depth: 0.034, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }),
      metalMat
    );
    blade.position.set(0, 1.94, -0.017);
    blade.castShadow = true;
    g.add(shaft, collar, blade);
  } else if (style === 'spear') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 2.48, 8), darkMat);
    shaft.position.y = 0.84;
    shaft.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.09), glowMat);
    collar.position.y = 2.06;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.64, 4), metalMat);
    tip.position.y = 2.4;
    tip.castShadow = true;
    g.add(shaft, collar, tip);
  } else if (['hammer', 'axe', 'trident', 'claws', 'bow', 'fan', 'whip', 'rapier', 'club', 'sickles'].includes(style)) {
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.z = rz;
      m.castShadow = true;
      g.add(m);
    };
    const pole = (len: number, r = 0.03) => add(new THREE.CylinderGeometry(r, r, len, 8), darkMat, 0, len / 2 - 0.15);
    if (style === 'hammer') { pole(1.1); add(new THREE.BoxGeometry(0.55, 0.32, 0.32), darkMat, 0, 1.0); for (const x of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.07, 0.36, 0.36), glowMat, x, 1.0); }
    else if (style === 'axe') { pole(1.1); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16, 1, false, 0, Math.PI), glowMat, s * 0.05, 0.82, 0, s * Math.PI / 2); g.children.slice(-2).forEach((m) => m.rotateX(Math.PI / 2)); }
    else if (style === 'trident') { pole(1.5, 0.026); add(new THREE.BoxGeometry(0.36, 0.05, 0.05), glowMat, 0, 1.34); for (const x of [-0.16, 0, 0.16]) add(new THREE.ConeGeometry(0.04, x ? 0.3 : 0.42, 6), glowMat, x, x ? 1.5 : 1.56); }
    else if (style === 'claws') { for (const x of [-0.07, 0, 0.07]) add(new THREE.ConeGeometry(0.022, 0.46, 4), glowMat, x, 0.2); add(new THREE.BoxGeometry(0.22, 0.09, 0.12), darkMat, 0, -0.04); }
    else if (style === 'bow') { add(new THREE.TorusGeometry(0.55, 0.03, 6, 28, Math.PI), darkMat, 0, 0, 0, -Math.PI / 2); add(new THREE.CylinderGeometry(0.005, 0.005, 1.1, 4), glowMat, 0, 0); }
    else if (style === 'fan') { for (let i = -4; i <= 4; i++) add(new THREE.ConeGeometry(0.07, 0.55, 3).scale(1, 1, 0.15).rotateZ(Math.PI).translate(0, 0.3, 0), i % 2 ? glowMat : darkMat, 0, 0, 0, i * 0.24); }
    else if (style === 'whip') { pole(0.3); for (let i = 0; i < 14; i++) add(new THREE.SphereGeometry(0.045 - i * 0.002, 6, 6), i % 3 ? darkMat : glowMat, Math.sin(i * 0.6) * 0.16, 0.2 + i * 0.1); }
    else if (style === 'rapier') { pole(0.24, 0.025); add(new THREE.TorusGeometry(0.09, 0.014, 6, 16), glowMat, 0, 0.1); add(new THREE.ConeGeometry(0.022, 1.15, 6), glowMat, 0, 0.68); }
    else if (style === 'club') { add(new THREE.CylinderGeometry(0.15, 0.04, 1.2, 8), darkMat, 0, 0.45); for (let i = 0; i < 9; i++) add(new THREE.ConeGeometry(0.035, 0.11, 5), glowMat, Math.cos(i * 2.2) * 0.15, 0.65 + i * 0.045, Math.sin(i * 2.2) * 0.15, -Math.cos(i * 2.2) * 1.5); }
    else { pole(0.3); add(new THREE.TorusGeometry(0.24, 0.028, 4, 20, Math.PI * 1.25), glowMat, -0.2, 0.2); }
  } else if (style === 'daggers' || style === 'katana') {
    const long = style === 'katana';
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, long ? 0.34 : 0.18, 8), darkMat);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(long ? 0.085 : 0.07, long ? 0.085 : 0.07, 0.025, 12), glowMat);
    guard.position.y = long ? 0.18 : 0.1;
    const len = long ? 1.35 : 0.46;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, len, 0.016), glowMat);
    blade.position.y = guard.position.y + len / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.14, 4), glowMat);
    tip.position.y = guard.position.y + len + 0.07;
    tip.scale.z = 0.25;
    g.add(grip, guard, blade, tip);
  } else if (style === 'gauntlets') {
    // Guantelete redondeado con nudillos y muñequera
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), darkMat);
    fist.scale.set(1, 1.05, 1.05);
    fist.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.12, 14), darkMat);
    cuff.position.y = 0.12;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 20), glowMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.16;
    for (let i = 0; i < 4; i++) {
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), glowMat);
      knuckle.position.set(-0.078 + i * 0.052, -0.055, 0.115);
      g.add(knuckle);
    }
    g.add(fist, cuff, band);
  }

  return g;
}

/**
 * Construye un rig articulado estilo anime de alta silueta con metamorfosis de transformaciones:
 * pelo en puntas evolutivo, alas multi-capa, cuernos, corona, halo flotante, aura de doble capa
 * y fragmentos orbitando durante el despertar.
 */
export function buildFighterRig(
  def: CharacterDefinition,
  shadowTex: THREE.Texture,
  auraFlameTex?: THREE.Texture
): FighterRig {
  const v = def.visual ?? {
    primaryColor: '#7f1d1d',
    secondaryColor: '#1f2937',
    accentColor: '#f59e0b',
    auraColor: '#ef4444',
    weapon: 'greatsword' as WeaponStyle,
    scale: 1,
    hasCape: true,
    hasHorns: false,
    hasCrown: false,
    hasWings: false,
    silhouette: 'standard' as const,
  };

  const scale = v.scale ?? 1;
  const widthFactor = v.silhouette === 'heavy' ? 1.26 : v.silhouette === 'slender' ? 0.88 : 1.0;

  const basePrimaryColor = new THREE.Color(v.primaryColor);
  const baseSecondaryColor = new THREE.Color(v.secondaryColor);
  const baseAccentColor = new THREE.Color(v.accentColor);
  const baseAuraColor = new THREE.Color(v.auraColor);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: basePrimaryColor.clone(),
    roughness: 0.36,
    metalness: 0.44,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: baseSecondaryColor.clone(),
    roughness: 0.56,
    metalness: 0.3,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: baseAccentColor.clone(),
    roughness: 0.18,
    metalness: 0.88,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: baseAuraColor.clone(),
    emissive: baseAuraColor.clone(),
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: baseSecondaryColor.clone().lerp(basePrimaryColor, 0.3),
    emissive: baseAuraColor.clone(),
    emissiveIntensity: 0.12,
    roughness: 0.32,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(['#f1c9a5', '#e0ac82', '#c98e66', '#f4d7c1', '#a9714f'][hashId(def.id) % 5]),
    roughness: 0.72,
    metalness: 0.05,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: baseAccentColor.clone(),
    emissive: baseAuraColor.clone(),
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.62,
    side: THREE.DoubleSide,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Sombra de contacto
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5 * scale, 2.5 * scale), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.03;
  root.add(shadowMesh);

  // Esqueleto jerárquico: cadera (pelvis) -> fémur -> rodilla -> tibia -> tobillo -> pie
  const pelvisBone = new THREE.Group();
  pelvisBone.position.set(0, 1.0, 0);
  bodyGroup.add(pelvisBone);

  const buildLeg = (side: number): { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.21 * widthFactor, -0.06, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.46, 0);
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.096, 12, 10), armorMat);
    kneeCap.scale.set(1, 1.15, 0.75);
    kneeCap.position.set(0, 0, 0.055);
    const greave = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.2, 4, 10), armorMat);
    greave.scale.set(1.25, 1, 0.6);
    greave.position.set(0, -0.23, 0.078);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.43, 0);
    ankle.add(buildBoot(secondaryMat, armorMat));

    knee.add(kneeCap, greave, ankle);
    hip.add(knee);
    return { hip, knee, ankle };
  };
  const leftLegParts = buildLeg(-1);
  const rightLegParts = buildLeg(1);
  const leftLeg = leftLegParts.hip;
  const rightLeg = rightLegParts.hip;
  const leftKnee = leftLegParts.knee;
  const rightKnee = rightLegParts.knee;
  const leftAnkle = leftLegParts.ankle;
  const rightAnkle = rightLegParts.ankle;
  pelvisBone.add(leftLeg, rightLeg);

  // Columna (torso inferior) -> pecho (chestBone) con contrarrotación real
  const torso = new THREE.Group();
  torso.position.set(0, 0.0, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54 * widthFactor, 0.09, 0.36), armorMat);
  belt.position.y = 0.08;
  for (const side of [-1, 1]) {
    const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.2 * widthFactor, 0.32, 0.09), primaryMat);
    tasset.position.set(side * 0.25 * widthFactor, -0.08, 0.11);
    tasset.rotation.z = side * -0.22;
    tasset.rotation.x = -0.15;
    torso.add(tasset);
  }
  torso.add(belt);
  pelvisBone.add(torso);

  // Pecho / caja torácica articulada encima de la cintura
  const chestBone = new THREE.Group();
  chestBone.position.set(0, 0.26, 0);
  const chestPlate = new THREE.Group();
  for (const side of [-1, 1]) {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), armorMat);
    pec.scale.set(1.05 * widthFactor, 0.7, 0.55);
    pec.position.set(side * 0.13 * widthFactor, 0.32, 0.15);
    pec.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.17, 4, 8), secondaryMat);
    collar.position.set(side * 0.085, 0.485, 0.11);
    collar.rotation.z = side * 1.05;
    chestPlate.add(pec, collar);
    for (let row = 0; row < 2; row++) {
      const ab = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), secondaryMat);
      ab.scale.set(1.15, 0.8, 0.5);
      ab.position.set(side * 0.062, 0.17 - row * 0.085, 0.182 - row * 0.012);
      chestPlate.add(ab);
    }
  }
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), eyeMat);
  coreGem.position.set(0, 0.28, 0.28);
  const backVent = new THREE.Mesh(new THREE.BoxGeometry(0.34 * widthFactor, 0.28, 0.16), armorMat);
  backVent.position.set(0, 0.27, -0.2);
  chestBone.add(chestPlate, coreGem, backVent);
  torso.add(chestBone);

  // Hombreras angulares estilo armadura anime
  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 0.39 * widthFactor, 0.43, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.15 * widthFactor, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), armorMat);
    pauldron.scale.set(1.18, 0.85, 1.12);
    pauldron.castShadow = true;
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 10), primaryMat);
    fin.position.set(side * 0.14, 0.16, 0);
    fin.rotation.z = side * -0.58;
    pGroup.add(pauldron, fin);
    chestBone.add(pGroup);
  }

  // Capa opcional
  let cape: THREE.Mesh | undefined;
  if (v.hasCape) {
    const capeGeo = new THREE.PlaneGeometry(0.84 * widthFactor, 1.38, 5, 8);
    capeGeo.translate(0, -0.69, 0);
    const capeMat = new THREE.MeshStandardMaterial({
      color: basePrimaryColor.clone().multiplyScalar(0.82),
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    cape = new THREE.Mesh(capeGeo, capeMat);
    cape.position.set(0, 0.42, -0.22);
    cape.rotation.x = 0.22;
    cape.castShadow = true;
    chestBone.add(cape);
  }

  // Alas multi-pluma (siempre construidas para poder desplegarse dinámicamente al transformarse)
  const buildWing = (side: number): THREE.Group => {
    const wg = new THREE.Group();
    wg.position.set(side * 0.18, 0.32, -0.2);

    // Abanico de plumas afiladas, largas arriba y cortas abajo
    const feather = (len: number, width: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(len * 0.45, width, len, 0);
      shape.quadraticCurveTo(len * 0.5, -width * 0.55, 0, 0);
      return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 8 });
    };
    for (let i = 0; i < 7; i++) {
      const angle = 0.7 - i * 0.24;
      const reach = 0.25 + Math.sin((i / 6) * Math.PI * 0.6) * 0.18;
      const m = new THREE.Mesh(feather(1.55 - i * 0.14, 0.17), wingMat);
      m.position.set(side * Math.cos(angle) * reach, Math.sin(angle) * reach + 0.05, -i * 0.012);
      m.rotation.z = side > 0 ? angle : Math.PI - angle;
      if (side < 0) m.scale.y = -1;
      wg.add(m);
    }
    const bone = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.55, 4, 8), wingMat);
    bone.position.set(side * 0.25, 0.17, 0.01);
    bone.rotation.z = side * -1.0;
    wg.add(bone);
    wg.visible = Boolean(v.hasWings);
    return wg;
  };
  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  chestBone.add(leftWing, rightWing);

  // Halo energético flotante detrás de la espalda (visible en transformaciones avanzadas)
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.4, -0.38);
  const haloMat = new THREE.MeshBasicMaterial({
    color: baseAuraColor.clone(),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mainHalo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.045, 8, 36), haloMat);
  haloGroup.add(mainHalo);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), haloMat);
    rune.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0);
    haloGroup.add(rune);
  }
  haloGroup.visible = false;
  chestBone.add(haloGroup);

  // Cabeza expresiva con visor luminoso + pelo en puntas evolutivo (estilo anime!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.102, 0.12, 8), skinMat);
  neck.position.y = -0.04;
  headGroup.add(neck, face(skinMat, eyeMat, hairMat));

  const hairGroup = hairStyle(hairMat, hashId(def.id + 'pelo') % 4);
  headGroup.add(hairGroup);

  // Puntas extra brillantes para transformaciones Fase 1 / Fase 2
  const hairSpikesSuper = new THREE.Group();
  hairSpikesSuper.position.set(0, 0.26, -0.04);
  const superDefs: Array<[number, number, number, number, number, number]> = [
    [0, 0.22, -0.06, 0.11, 0.46, 0],
    [-0.18, 0.14, -0.05, 0.085, 0.38, 0.58],
    [0.18, 0.14, -0.05, 0.085, 0.38, -0.58],
    [-0.08, 0.12, -0.18, 0.085, 0.42, 0.24],
    [0.08, 0.12, -0.18, 0.085, 0.42, -0.24],
  ];
  for (const [x, y, z, r, h, rz] of superDefs) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), eyeMat);
    sp.position.set(x, y, z);
    sp.rotation.z = rz;
    sp.rotation.x = -0.32;
    hairSpikesSuper.add(sp);
  }
  hairSpikesSuper.visible = false;
  headGroup.add(hairSpikesSuper);

  // Cuernos dinámicos
  const hornsGroup = new THREE.Group();
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.36, 8), armorMat);
    horn.position.set(side * 0.16, 0.32, 0.04);
    horn.rotation.z = side * -0.5;
    horn.rotation.x = 0.28;
    hornsGroup.add(horn);
  }
  hornsGroup.visible = Boolean(v.hasHorns);
  headGroup.add(hornsGroup);

  // Corona dinámica
  const crownMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.14, 6, 1, true), armorMat);
  crownMesh.position.y = 0.32;
  crownMesh.visible = Boolean(v.hasCrown);
  headGroup.add(crownMesh);

  chestBone.add(headGroup);

  // Brazos de doble articulación: hombro -> codo -> antebrazo -> mano + arma + esfera de carga
  const chargeMat = new THREE.MeshBasicMaterial({
    color: baseAuraColor.clone(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const buildArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.4 * widthFactor, 0.36, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.34, 0);
    const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.068, 0.17, 12), armorMat);
    bracer.position.set(0, -0.2, 0);
    const wrist = new THREE.Group();
    wrist.position.y = -0.34;
    const glove = hand(skinMat, secondaryMat, side);
    wrist.add(glove);
    const chargeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), chargeMat);
    chargeOrb.position.set(0, -0.38, 0.14);
    chargeOrb.visible = false;

    elbow.add(bracer, wrist, chargeOrb);
    shoulder.add(elbow);
    return { shoulder, elbow, chargeOrb, wrist, glove };
  };
  const leftArmParts = buildArm(-1);
  const rightArmParts = buildArm(1);
  const leftArm = leftArmParts.shoulder;
  const rightArm = rightArmParts.shoulder;
  const leftElbow = leftArmParts.elbow;
  const rightElbow = rightArmParts.elbow;
  const chargeOrbLeft = leftArmParts.chargeOrb;
  const chargeOrbRight = rightArmParts.chargeOrb;

  let weaponRight: THREE.Group | undefined;
  let weaponLeft: THREE.Group | undefined;
  const makeWeapons = (style: WeaponStyle) => {
    if (style === 'none') return {};
    const make = (wrist: THREE.Group) => {
      const w = buildWeaponMesh(style, v.accentColor, v.secondaryColor);
      w.position.set(0, 0, 0.05);
      w.rotation.x = style === 'pistols' ? 0 : Math.PI / 2.6;
      wrist.add(w);
      return w;
    };
    const dual = style === 'dual_blades' || style === 'daggers' || style === 'claws' || style === 'sickles' || style === 'pistols' || style === 'gauntlets';
    return { right: make(rightArmParts.wrist), left: dual ? make(leftArmParts.wrist) : undefined };
  };
  ({ right: weaponRight, left: weaponLeft } = makeWeapons(v.weapon));
  chestBone.add(leftArm, rightArm);

  // Doble aura flameante estilo anime
  const auraMat = new THREE.MeshBasicMaterial({
    color: baseAuraColor.clone(),
    map: auraFlameTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraShell = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 2.75, 18, 1, true), auraMat);
  auraShell.position.y = 1.32;
  bodyGroup.add(auraShell);

  const auraInnerMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff').lerp(baseAuraColor, 0.45),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraInner = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 2.35, 14, 1, true), auraInnerMat);
  auraInner.position.y = 1.18;
  bodyGroup.add(auraInner);

  // Fragmentos/escombros orbitando alrededor del luchador transformado
  const orbitShards = new THREE.Group();
  orbitShards.position.y = 1.1;
  const shardMat = new THREE.MeshStandardMaterial({
    color: '#3f3a36',
    emissive: baseAuraColor.clone(),
    emissiveIntensity: 0.7,
    roughness: 0.65,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (i % 2) * 0.05, 0), shardMat);
    shard.position.set(Math.cos(a) * 1.45, (i % 3) * 0.38 - 0.3, Math.sin(a) * 1.45);
    orbitShards.add(shard);
  }
  orbitShards.visible = false;
  bodyGroup.add(orbitShards);

  // Esfera de escudo / invulnerabilidad
  const shieldMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
    transparent: true,
    opacity: 0,
    wireframe: true,
    depthWrite: false,
  });
  const shieldSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 1), shieldMat);
  shieldSphere.position.y = 1.14;
  bodyGroup.add(shieldSphere);

  // Anillo de aturdimiento
  const stunRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.04, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0 })
  );
  stunRing.rotation.x = Math.PI / 2;
  stunRing.position.y = 2.48;
  bodyGroup.add(stunRing);

  // Anillo de suelo de transformación
  const transformRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.58, 32),
    new THREE.MeshBasicMaterial({
      color: baseAuraColor.clone(),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  transformRing.rotation.x = -Math.PI / 2;
  transformRing.position.y = 0.06;
  root.add(transformRing);

  // Piel continua sobre las articulaciones
  const wf = widthFactor;
  const arm = (parts: typeof leftArmParts) =>
    buildSkin({
      joints: [parts.shoulder, parts.elbow],
      stations: [[0.07, 0.001], [0.04, 0.07 * wf], [-0.03, 0.105 * wf], [-0.11, 0.102 * wf], [-0.22, 0.092 * wf], [-0.31, 0.07],
        [-0.34, 0.067], [-0.4, 0.082 * wf], [-0.47, 0.085 * wf], [-0.57, 0.063], [-0.66, 0.054], [-0.68, 0.001]],
      blends: [-0.34], split: -0.34, materials: [secondaryMat, primaryMat],
    }, bodyGroup);
  const leg = (parts: typeof leftLegParts) =>
    buildSkin({
      joints: [parts.hip, parts.knee],
      stations: [[0.07, 0.001], [0.03, 0.1 * wf], [-0.05, 0.13 * wf], [-0.16, 0.132 * wf], [-0.32, 0.108 * wf], [-0.42, 0.088],
        [-0.46, 0.087], [-0.53, 0.1 * wf], [-0.62, 0.108 * wf], [-0.76, 0.082], [-0.88, 0.07], [-0.91, 0.001]],
      blends: [-0.46], split: -0.46, materials: [secondaryMat, primaryMat],
    }, bodyGroup);
  buildSkin({
    joints: [torso, chestBone],
    stations: [[-0.13, 0.001], [-0.1, 0.16 * wf, 0.11], [-0.03, 0.245 * wf, 0.145], [0.08, 0.215 * wf, 0.135], [0.17, 0.215 * wf, 0.14],
      [0.27, 0.245 * wf, 0.17], [0.38, 0.31 * wf, 0.2], [0.5, 0.35 * wf, 0.222], [0.61, 0.362 * wf, 0.225], [0.7, 0.32 * wf, 0.2],
      [0.76, 0.19 * wf, 0.14], [0.8, 0.001]],
    blends: [0.26], soft: 0.14, split: 0.27, materials: [secondaryMat, primaryMat],
  }, bodyGroup);
  leftArm.userData.skin = arm(leftArmParts);
  rightArm.userData.skin = arm(rightArmParts);
  leg(leftLegParts);
  leg(rightLegParts);

  const outlineMat = addOutlines(bodyGroup);
  root.scale.setScalar(scale);

  const rig: FighterRig = {
    root,
    bodyGroup,
    pelvisBone,
    torso,
    chestBone,
    headGroup,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftAnkle,
    rightAnkle,
    leftWing,
    rightWing,
    hornsGroup,
    crownMesh,
    haloGroup,
    hairGroup,
    hairSpikesSuper,
    orbitShards,
    chargeOrbLeft,
    chargeOrbRight,
    weaponRight,
    weaponLeft,
    cape,
    auraShell,
    auraInner,
    shieldSphere,
    stunRing,
    transformRing,
    shadowMesh,
    primaryMat,
    secondaryMat,
    armorMat,
    eyeMat,
    wingMat,
    hairMat,
    haloMat,
    auraMat,
    auraInnerMat,
    primaryMats: [primaryMat, armorMat],
    baseScale: scale,
    seed: hashId(def.id),
    poseForm: '',
    poseUntil: 0,
    castCount: 0,
    hands: [leftArmParts, rightArmParts],
    outlineMat,
    shownState: 'idle',
    lastState: 'idle',
    attackCount: 0,
    hitCount: 0,
    basePrimaryColor,
    baseSecondaryColor,
    baseAccentColor,
    baseAuraColor,
    baseHasWings: Boolean(v.hasWings),
    baseHasHorns: Boolean(v.hasHorns),
    baseHasCrown: Boolean(v.hasCrown),
    transformElapsed: 0,
    koElapsed: 0,
    initialized: false,
    smoothX: 0,
    smoothY: 0,
    smoothZ: 0,
    smoothFacing: 0,
    prevVy: 0,
    squashY: 1,
    weaponStyle: v.weapon,
    setWeapon: (style: WeaponStyle) => {
      for (const old of [rig.weaponRight, rig.weaponLeft]) {
        old?.removeFromParent();
        old?.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      const next = makeWeapons(style);
      rig.weaponRight = next.right;
      rig.weaponLeft = next.left;
      rig.weaponStyle = style;
    },
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };
  return rig;
}

/**
 * Actualiza poses, animaciones, metamorfosis de transformación y desgaste de combate.
 */
export function updateFighterRig(
  rig: FighterRig,
  f: FighterRuntime,
  elapsed: number,
  dt: number,
  intenseEffects = true
): void {
  const wanted = f.activeForm?.weapon ?? f.definition.visual?.weapon ?? rig.weaponStyle;
  if (wanted !== rig.weaponStyle) rig.setWeapon(wanted);
  const safeDt = Math.min(0.1, Math.max(0.001, dt));
  const k = 1 - Math.exp(-13 * safeDt);
  // Al huir mira hacia donde corre, no hacia el rival
  const targetFacing = f.flee && Math.hypot(f.vx, f.vz) > 2 ? Math.atan2(f.vx, f.vz) : f.facing;
  const kPos = 1 - Math.exp(-18 * safeDt);

  if (!rig.initialized) {
    rig.initialized = true;
    rig.smoothX = f.x;
    rig.smoothY = f.y;
    rig.smoothZ = f.z;
    rig.smoothFacing = f.facing;
    rig.prevVy = f.vy;
    rig.squashY = 1;
  } else {
    // Detectar despegue / aterrizaje / impacto para squash & stretch orgánico
    const dvY = f.vy - rig.prevVy;
    if (f.grounded && rig.prevVy < -6.0) {
      rig.squashY = Math.min(rig.squashY, 0.74);
    } else if (!f.grounded && dvY > 6.5) {
      rig.squashY = Math.max(rig.squashY, 1.2);
    } else if (f.animState === 'hit' && f.animTimer > (f.animDuration || 0.22) * 0.6) {
      rig.squashY = Math.min(rig.squashY, 0.86);
    } else if (f.launched && Math.hypot(f.vx, f.vz) > 18) {
      rig.squashY = Math.max(rig.squashY, 1.14);
    }
    rig.prevVy = f.vy;
    rig.squashY = THREE.MathUtils.lerp(rig.squashY, 1.0, 1 - Math.exp(-11.5 * safeDt));

    const snapDist = Math.hypot(f.x - rig.smoothX, f.z - rig.smoothZ);
    if (snapDist > 9.0) {
      // Teletransporte instantáneo: no arrastrar desde el origen
      rig.smoothX = f.x;
      rig.smoothY = f.y;
      rig.smoothZ = f.z;
      rig.smoothFacing = f.facing;
    } else {
      const kPosDyn = f.launched ? 1 - Math.exp(-26 * safeDt) : kPos;
      rig.smoothX = THREE.MathUtils.lerp(rig.smoothX, f.x, kPosDyn);
      rig.smoothY = THREE.MathUtils.lerp(rig.smoothY, f.y, kPosDyn);
      rig.smoothZ = THREE.MathUtils.lerp(rig.smoothZ, f.z, kPosDyn);
      rig.smoothFacing = lerpAngle(rig.smoothFacing, targetFacing, 1 - Math.exp((f.launched ? -9 : -15.5) * safeDt));
    }
  }

  rig.root.position.set(rig.smoothX, rig.smoothY, rig.smoothZ);
  rig.root.rotation.y = rig.smoothFacing;

  if (f.animState === 'transform') {
    rig.transformElapsed += safeDt;
  } else {
    rig.transformElapsed = 0;
  }
  if (f.animState === 'ko') {
    rig.koElapsed += safeDt;
  } else {
    rig.koElapsed = 0;
  }

  const form = f.activeForm;
  const stage = f.transformStage;

  // Escala dinámica con ligero sobre-impulso ("spring overshoot") al evolucionar y escala Boss Raid
  const burstBoost =
    f.animState === 'transform' && rig.transformElapsed > 0.35 && rig.transformElapsed < 0.85
      ? Math.sin(((rig.transformElapsed - 0.35) / 0.5) * Math.PI) * 0.14
      : 0;
  const bossMult = f.isBoss ? 1.52 : 1.0;
  const scaleMult = ((form?.scaleBoost ?? (f.transformed ? 1.13 : 1.0)) + burstBoost) * bossMult;
  const targetScale = rig.baseScale * scaleMult;
  const currentScale = THREE.MathUtils.lerp(rig.root.scale.x, targetScale, k);
  const invSq = 1 / Math.sqrt(Math.max(0.72, Math.min(1.25, rig.squashY)));
  rig.root.scale.set(currentScale * invSq, currentScale * rig.squashY, currentScale * invSq);

  // Morphing de colores PBR hacia la fase activa (o vuelta a base)
  rig.primaryMat.color.lerp(_tmpColor.set(form?.primaryColor ?? rig.basePrimaryColor), k * 0.7);
  rig.secondaryMat.color.lerp(_tmpColor.set(form?.secondaryColor ?? rig.baseSecondaryColor), k * 0.7);
  rig.armorMat.color.lerp(_tmpColor.set(form?.accentColor ?? rig.baseAccentColor), k * 0.7);
  const activeAura = form?.auraColor ?? rig.baseAuraColor;
  rig.auraMat.color.lerp(_tmpColor.set(activeAura), k);
  rig.haloMat.color.lerp(_tmpColor.set(activeAura), k);
  rig.wingMat.emissive.lerp(_tmpColor.set(activeAura), k);
  rig.wingMat.emissiveIntensity = THREE.MathUtils.lerp(rig.wingMat.emissiveIntensity, f.transformed ? 1.35 : 0.45, k);
  rig.eyeMat.color.lerp(_tmpColor.set(form?.eyeColor ?? activeAura), k);
  rig.eyeMat.emissive.lerp(_tmpColor.set(form?.eyeColor ?? activeAura), k);
  rig.eyeMat.emissiveIntensity = f.transformed ? 3.4 + Math.sin(elapsed * 14) * 0.6 : 2.3;
  rig.hairMat.emissive.lerp(_tmpColor.set(activeAura), k);
  rig.hairMat.emissiveIntensity = f.transformed ? 0.85 : 0.12;
  (rig.transformRing.material as THREE.MeshBasicMaterial).color.lerp(_tmpColor.set(activeAura), k);

  // Desgaste de combate progresivo (quemaduras, oscurecimiento de armadura y pulso crítico)
  const dmg = f.battleDamageLevel;
  if (dmg > 0.32) {
    const scorch = Math.min(0.45, (dmg - 0.32) * 0.65);
    rig.secondaryMat.color.lerp(_tmpColor.set('#1f1a18'), scorch * 0.25);
    rig.primaryMat.roughness = THREE.MathUtils.lerp(rig.primaryMat.roughness, Math.min(0.95, 0.48 + scorch * 0.7), k);
  }
  if (dmg > 0.45) {
    rig.primaryMat.emissive.lerp(_tmpColor.set(dmg > 0.72 ? '#7f1d1d' : '#450a0a'), k * 0.4);
    rig.primaryMat.emissiveIntensity = (dmg - 0.45) * (0.52 + Math.sin(elapsed * (dmg > 0.7 ? 15 : 9)) * 0.24);
  } else {
    rig.primaryMat.emissiveIntensity = THREE.MathUtils.lerp(rig.primaryMat.emissiveIntensity, 0, k);
  }

  // Ocultar partes desmembradas de manera real (armas siempre; extremidades según intenseEffects)
  const detached = f.detachedParts ?? [];
  const weaponDetached = detached.includes('weapon');
  if (rig.weaponRight) rig.weaponRight.visible = !weaponDetached;
  if (rig.weaponLeft) rig.weaponLeft.visible = !weaponDetached;
  rig.leftArm.visible = !(intenseEffects && detached.includes('leftArm'));
  rig.rightArm.visible = !(intenseEffects && detached.includes('rightArm'));
  rig.leftArm.userData.skin.visible = rig.leftArm.visible;
  rig.rightArm.userData.skin.visible = rig.rightArm.visible;

  // Visibilidad y evolución de alas, cuernos, corona, halo y puntas de cabello
  const showWings = rig.baseHasWings || Boolean(form?.fx?.accesorios?.includes('alas'));
  rig.leftWing.visible = showWings && !(intenseEffects && detached.includes('leftWing'));
  rig.rightWing.visible = showWings && !(intenseEffects && detached.includes('rightWing'));
  if (showWings) {
    const evoPop =
      f.animState === 'transform' && rig.transformElapsed > 0.35
        ? 1.18
        : 1.0;
    const wingScale = (stage >= 2 ? 1.35 : f.transformed ? 1.16 : 1.0) * evoPop;
    _tmpScale.set(wingScale, wingScale, wingScale);
    rig.leftWing.scale.lerp(_tmpScale, k);
    rig.rightWing.scale.copy(rig.leftWing.scale);
    const flapSpeed = f.animState === 'ko' ? 0 : f.isFlying ? 7.2 : 2.1;
    const flapAmp = f.animState === 'ko' ? 0 : f.isFlying ? 0.38 : 0.1;
    const angle = Math.sin(elapsed * flapSpeed) * flapAmp + (f.isFlying ? 0.24 : 0.08);
    rig.leftWing.rotation.y = angle;
    rig.rightWing.rotation.y = -angle;
  }

  rig.hornsGroup.visible = (rig.baseHasHorns || Boolean(form?.addHorns)) && !(intenseEffects && detached.includes('horns'));
  rig.crownMesh.visible = (rig.baseHasCrown || Boolean(form?.addCrown)) && !(intenseEffects && detached.includes('crown'));
  rig.haloGroup.visible = f.animState !== 'ko' && Boolean(form?.addHalo && !form.fx?.accesorios);
  if (rig.haloGroup.visible) {
    rig.haloGroup.rotation.z += dt * (stage >= 2 ? 2.4 : 1.1);
  }

  const spikeLvl = form?.hairSpikeLevel ?? (f.transformed ? 1 : 0);
  const targetSpike = spikeLvl >= 2 ? 1.3 : spikeLvl === 1 ? 1.15 : 1.0;
  rig.hairGroup.scale.setScalar(THREE.MathUtils.lerp(rig.hairGroup.scale.x, targetSpike, k));
  rig.hairSpikesSuper.visible = spikeLvl >= 1;
  const targetSuper = spikeLvl >= 2 ? 1.28 : 0.9;
  rig.hairSpikesSuper.scale.setScalar(THREE.MathUtils.lerp(rig.hairSpikesSuper.scale.x, targetSuper, k));

  // Escombros levitando por la presión de energía (transformación, casteo o furia crítica)
  const isPowerCharging = f.animState === 'transform' || f.animState === 'cast' || Boolean(f.activeBeamId);
  rig.orbitShards.visible = f.transformed || isPowerCharging || dmg > 0.62;
  if (rig.orbitShards.visible) {
    const spinSpeed = stage >= 2 ? 4.6 : isPowerCharging ? 4.2 : 2.3;
    rig.orbitShards.rotation.y += dt * spinSpeed;
    const liftY = isPowerCharging ? 1.65 : stage >= 2 ? 1.4 : 1.1;
    rig.orbitShards.position.y = THREE.MathUtils.lerp(
      rig.orbitShards.position.y,
      liftY + Math.sin(elapsed * 5.2 + f.index) * 0.28,
      k
    );
    const shardScale = stage >= 2 ? 1.45 : isPowerCharging ? 1.25 : 1.0;
    rig.orbitShards.scale.setScalar(THREE.MathUtils.lerp(rig.orbitShards.scale.x, shardScale, k));
  }

  // Sombra y anillo de transformación siempre en el suelo
  rig.shadowMesh.position.y = -f.y / Math.max(0.2, currentScale) + 0.03;
  const altFade = THREE.MathUtils.clamp(1 - f.y * 0.055, 0.22, 1);
  rig.shadowMesh.scale.setScalar(altFade * (f.transformed ? 1.32 : 1));
  (rig.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.58 * altFade;
  rig.transformRing.position.y = -f.y / Math.max(0.2, currentScale) + 0.06;

  // Invisibilidad
  const targetOpacity = f.invisibleRemaining > 0 ? 0.24 : 1.0;
  rig.outlineMat.opacity = f.invisibleRemaining > 0 ? 0.08 : 1;
  for (const m of rig.primaryMats) {
    m.transparent = targetOpacity < 0.99;
    m.opacity = THREE.MathUtils.lerp(m.opacity, targetOpacity, k);
  }

  // Doble aura flameante de alta intensidad + parpadeo inestable cuando está muy herido
  const unstableFlicker = dmg > 0.65 && Math.sin(elapsed * 31 + f.index) > 0.35 ? 0.18 : 0;
  const baseAuraOp = stage >= 2 ? 0.68 : f.transformed ? 0.48 : f.isFlying || isPowerCharging ? 0.2 : dmg > 0.65 ? 0.14 : 0;
  const auraTarget = baseAuraOp > 0 ? Math.max(0.05, baseAuraOp + Math.sin(elapsed * 14) * 0.1 + unstableFlicker) : 0;
  rig.auraMat.opacity = THREE.MathUtils.lerp(rig.auraMat.opacity, auraTarget, k);
  rig.auraShell.rotation.y += dt * (stage >= 2 ? 6.2 : f.transformed ? 3.8 : 0.8);
  rig.auraInnerMat.opacity = THREE.MathUtils.lerp(rig.auraInnerMat.opacity, f.transformed || isPowerCharging ? 0.26 + Math.sin(elapsed * 18) * 0.08 : 0, k);
  rig.auraInner.rotation.y -= dt * 4.8;

  (rig.transformRing.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
    (rig.transformRing.material as THREE.MeshBasicMaterial).opacity,
    f.transformed ? (stage >= 2 ? 0.88 : 0.68) : 0,
    k
  );
  rig.transformRing.rotation.z += dt * (stage >= 2 ? 3.0 : 1.8);

  // Escudo / invulnerabilidad
  const shieldMat = rig.shieldSphere.material as THREE.MeshBasicMaterial;
  if (f.invulnerableRemaining > 0) {
    shieldMat.color.set('#fef08a');
    shieldMat.opacity = 0.46 + Math.sin(elapsed * 12) * 0.14;
    rig.shieldSphere.rotation.y += dt * 2.4;
  } else if (f.shield > 0) {
    shieldMat.color.set('#38bdf8');
    shieldMat.opacity = 0.28;
    rig.shieldSphere.rotation.y += dt * 1.1;
  } else {
    shieldMat.opacity = THREE.MathUtils.lerp(shieldMat.opacity, 0, k);
  }

  // Aturdimiento
  (rig.stunRing.material as THREE.MeshBasicMaterial).opacity = f.stunnedRemaining > 0 ? 0.92 : 0;
  rig.stunRing.rotation.z += dt * 6;

  // Esferas de carga de energía en las manos durante cast, beam o transformación
  const chargeMat = rig.chargeOrbRight.material as THREE.MeshBasicMaterial;
  const showCharge = f.animState === 'cast' || f.animState === 'energy_push' || Boolean(f.activeBeamId) || (f.animState === 'transform' && rig.transformElapsed < 0.9);
  rig.chargeOrbLeft.visible = showCharge && rig.leftArm.visible;
  rig.chargeOrbRight.visible = showCharge && rig.rightArm.visible;
  if (showCharge) {
    chargeMat.color.lerp(_tmpColor.set(activeAura), k);
    chargeMat.opacity = 0.72 + Math.sin(elapsed * 26) * 0.22;
    const cs = (f.activeBeamId ? 1.55 : f.animState === 'transform' ? 0.9 + rig.transformElapsed * 1.1 : 1.05) + Math.sin(elapsed * 32) * 0.16;
    rig.chargeOrbLeft.scale.setScalar(cs);
    rig.chargeOrbRight.scale.setScalar(cs);
  }

  // Animación esquelética jerárquica de doble articulación (pelvis -> columna -> pecho -> codos -> rodillas -> tobillos)
  let bodyY = 0;
  let pelvisRotY = 0;
  let torsoRotX = 0;
  let torsoRotY = 0;
  let torsoRotZ = 0;
  let chestRotX = 0;
  let chestRotY = 0;
  let bodyRotX = 0;
  let bodyRotZ = 0;
  let headRotX = 0;
  let headRotY = 0;
  let leftArmX = -0.22;
  let rightArmX = -0.32;
  let leftArmZ = 0.08;
  let rightArmZ = -0.08;
  let leftElbowX = -0.35;
  let rightElbowX = -0.45;
  let leftLegX = 0;
  let rightLegX = 0;
  let leftKneeX = 0.06;
  let rightKneeX = 0.06;
  let leftAnkleX = 0;
  let rightAnkleX = 0;
  let capeRotX = 0.22;

  const speed = Math.hypot(f.vx, f.vz);
  const animDur = Math.max(0.08, f.animDuration || 0.36);
  const animProgress = Math.max(0, Math.min(1, 1 - f.animTimer / animDur));

  // Proyectar velocidad en el marco local del personaje para banking/inclinación natural
  const fwdX = Math.sin(rig.smoothFacing);
  const fwdZ = Math.cos(rig.smoothFacing);
  const rightX = Math.cos(rig.smoothFacing);
  const rightZ = -Math.sin(rig.smoothFacing);
  const localFwd = f.vx * fwdX + f.vz * fwdZ;
  const localSide = f.vx * rightX + f.vz * rightZ;

  // Contador de golpes/impactos para variar combos y reacciones en TODOS los estilos
  if (f.animState !== rig.lastState) {
    if (
      f.animState === 'attack_slash' ||
      f.animState === 'attack_thrust' ||
      f.animState === 'attack_flurry'
    ) {
      rig.attackCount++;
    }
    if (f.animState === 'hit') rig.hitCount++;
    rig.lastState = f.animState;
  }
  const unarmed = rig.weaponStyle === 'none' || rig.weaponStyle === 'gauntlets';
  const combo = ['attack_cross', 'attack_slash', 'attack_kick', 'attack_uppercut', 'attack_knee'] as const;
  const shown = unarmed && f.animState === 'attack_slash' ? combo[rig.attackCount % combo.length] : f.animState;
  rig.shownState = shown;

  switch (shown) {
    case 'run': {
      const cycle = elapsed * (8.5 + speed * 0.65);
      const stride = Math.min(1, speed / 7.5);
      const s = Math.sin(cycle);
      const c = Math.cos(cycle);
      bodyY = Math.abs(s) * 0.095 * stride - 0.03 * stride;
      pelvisRotY = -s * 0.14 * stride;
      torsoRotX = 0.14 + 0.14 * stride;
      torsoRotY = s * 0.18 * stride;
      chestRotY = s * 0.12 * stride;
      torsoRotZ = THREE.MathUtils.clamp(-localSide * 0.025, -0.22, 0.22);
      // Muslos opuestos con flexión de rodilla real en elevación y empuje de tobillo
      leftLegX = s * 0.78 * stride;
      rightLegX = -s * 0.78 * stride;
      leftKneeX = Math.max(0.08, (c * 0.68 + 0.42) * stride);
      rightKneeX = Math.max(0.08, (-c * 0.68 + 0.42) * stride);
      leftAnkleX = -s * 0.24 * stride;
      rightAnkleX = s * 0.24 * stride;
      // Brazos cruzados con codos doblados ~75-95 grados
      leftArmX = -s * 0.62 * stride - 0.18;
      rightArmX = s * 0.48 * stride - 0.35;
      leftElbowX = -0.95 - Math.max(0, -s) * 0.4 * stride;
      rightElbowX = -0.85 - Math.max(0, s) * 0.35 * stride;
      // Estabilización de cabeza y inclinación con la aceleración (locomoción 2.0)
      headRotX = -torsoRotX * 0.5;
      bodyRotX = THREE.MathUtils.clamp(localFwd * 0.022, -0.12, 0.34);
      capeRotX = 0.46 + Math.min(0.62, speed * 0.065) + Math.sin(cycle * 2) * 0.1;
      break;
    }
    case 'attack_slash': {
      // Anticipación (codo cargado atrás) -> corte explosivo (látigo de pecho y brazo extendido) -> recuperación
      const swing = Math.sin(animProgress * Math.PI);
      const extend = Math.sin(Math.min(1, animProgress * 1.25) * Math.PI);
      pelvisRotY = THREE.MathUtils.lerp(-0.22, 0.28, animProgress);
      torsoRotX = 0.14 + swing * 0.18;
      torsoRotY = THREE.MathUtils.lerp(-0.52, 0.62, Math.pow(animProgress, 0.68));
      chestRotY = THREE.MathUtils.lerp(-0.35, 0.45, Math.pow(animProgress, 0.6));
      rightArmX = THREE.MathUtils.lerp(-2.45, -0.58, Math.min(1, animProgress * 1.15));
      rightArmZ = THREE.MathUtils.lerp(-0.72, 0.62, animProgress);
      rightElbowX = THREE.MathUtils.lerp(-1.25, -0.1, extend);
      leftArmX = -0.55 + swing * 0.38;
      leftElbowX = -1.05;
      rightLegX = -0.45 * swing;
      rightKneeX = 0.32 * swing;
      leftLegX = 0.38 * swing;
      leftKneeX = 0.28 * swing;
      bodyY = -0.04 * swing;
      capeRotX = 0.56 + swing * 0.36;
      break;
    }
    case 'attack_thrust': {
      const punch = Math.sin(animProgress * Math.PI);
      pelvisRotY = -0.18 * punch;
      torsoRotX = 0.18 + punch * 0.26;
      torsoRotY = -0.28 * punch;
      chestRotY = -0.34 * punch;
      rightArmX = -0.65 - punch * 1.05;
      rightElbowX = THREE.MathUtils.lerp(-1.42, -0.05, punch);
      leftArmX = -0.25 + punch * 0.72;
      leftElbowX = -1.1;
      rightLegX = -0.55 * punch;
      rightKneeX = 0.42 * punch;
      leftLegX = 0.48 * punch;
      leftKneeX = 0.18 * punch;
      bodyY = -0.07 * punch;
      capeRotX = 0.65 + punch * 0.3;
      break;
    }
    case 'cast': {
      const charge = Math.min(1, animProgress * 1.65);
      bodyY = -0.06 * charge + Math.sin(elapsed * 6.5) * 0.05;
      rightArmX = THREE.MathUtils.lerp(-0.55, -1.78, charge);
      leftArmX = THREE.MathUtils.lerp(-0.55, -1.68, charge);
      rightElbowX = THREE.MathUtils.lerp(-1.2, -0.45, charge);
      leftElbowX = THREE.MathUtils.lerp(-1.2, -0.48, charge);
      rightArmZ = -0.26 * charge;
      leftArmZ = 0.26 * charge;
      torsoRotX = -0.1 * charge;
      chestRotX = -0.1 * charge;
      headRotX = -0.14 * charge;
      leftLegX = -0.25 * charge;
      rightLegX = 0.22 * charge;
      leftKneeX = 0.38 * charge;
      rightKneeX = 0.38 * charge;
      capeRotX = 0.52 + Math.sin(elapsed * 12) * 0.1;
      break;
    }
    case 'slam': {
      const p = animProgress;
      const windup = p < 0.38;
      torsoRotX = windup ? -0.24 : 0.48;
      chestRotX = windup ? -0.18 : 0.28;
      rightArmX = windup ? -2.65 : -0.9;
      leftArmX = windup ? -2.65 : -0.9;
      rightElbowX = windup ? -0.55 : -0.25;
      leftElbowX = windup ? -0.55 : -0.25;
      leftKneeX = windup ? 0.18 : 0.68;
      rightKneeX = windup ? 0.18 : 0.68;
      bodyY = windup ? 0.28 : -0.18;
      capeRotX = windup ? 0.32 : 0.94;
      break;
    }
    case 'shoot': {
      const recoil = Math.sin(elapsed * 30) * 0.04;
      rightArmX = -1.56 + recoil;
      leftArmX = -1.52 + recoil;
      rightElbowX = -0.1 + recoil * 0.6;
      leftElbowX = -0.15 + recoil * 0.6;
      rightArmZ = -0.06;
      leftArmZ = 0.06;
      torsoRotX = 0.08 + recoil;
      chestRotX = -0.12;
      leftLegX = -0.28;
      rightLegX = 0.28;
      leftKneeX = 0.35;
      rightKneeX = 0.2;
      capeRotX = 0.6 + Math.sin(elapsed * 20) * 0.1;
      break;
    }
    case 'guard': {
      torsoRotX = 0.14;
      chestRotX = 0.1;
      leftArmX = -1.05;
      rightArmX = -1.05;
      leftElbowX = -1.48;
      rightElbowX = -1.48;
      leftArmZ = 0.36;
      rightArmZ = -0.36;
      leftLegX = -0.28;
      rightLegX = 0.28;
      leftKneeX = 0.45;
      rightKneeX = 0.42;
      bodyY = -0.14;
      break;
    }
    case 'dodge': {
      bodyRotX = THREE.MathUtils.clamp(localFwd * 0.028, -0.38, 0.42);
      bodyRotZ = THREE.MathUtils.clamp(-localSide * 0.045, -0.52, 0.52);
      bodyY = 0.22 * Math.sin(animProgress * Math.PI);
      leftKneeX = 0.58;
      rightKneeX = 0.42;
      leftElbowX = -0.95;
      rightElbowX = -0.85;
      capeRotX = 0.94;
      break;
    }
    case 'attack_flurry': {
      // Ráfaga de golpes alternados a velocidad absurda (brazos vibrando en blur)
      const cycle = elapsed * 42;
      const alt = Math.sin(cycle);
      const alt2 = Math.sin(cycle + Math.PI);
      torsoRotX = 0.2;
      torsoRotY = -0.3;
      pelvisRotY = alt * 0.1;
      chestRotY = alt * 0.16;
      rightArmX = -1.55 - Math.max(0, alt) * 0.6;
      rightElbowX = -0.25 - Math.max(0, alt) * 0.85;
      leftArmX = -1.5 - Math.max(0, alt2) * 0.6;
      leftElbowX = -0.25 - Math.max(0, alt2) * 0.85;
      rightArmZ = -0.12;
      leftArmZ = 0.12;
      headRotX = 0.08;
      leftLegX = -0.3;
      rightLegX = 0.3;
      leftKneeX = 0.4;
      rightKneeX = 0.42;
      bodyY = -0.05 + Math.abs(alt) * 0.02;
      bodyRotZ = alt * 0.05;
      capeRotX = 0.85;
      break;
    }
    case 'attack_uppercut': {
      // Agacharse -> gancho ascendente que eleva al rival
      const p = animProgress;
      const rise = Math.sin(p * Math.PI);
      const crouch = p < 0.3;
      bodyY = crouch ? -0.22 : 0.12 * rise;
      bodyRotX = crouch ? 0.1 : -0.2 * rise;
      torsoRotX = crouch ? 0.42 : -0.18 * rise;
      pelvisRotY = -0.22 * rise;
      rightArmX = crouch ? -0.5 : THREE.MathUtils.lerp(-1.9, -2.9, rise);
      rightElbowX = crouch ? -1.3 : -0.45;
      leftArmX = -0.4 + 0.3 * rise;
      leftElbowX = -1.0;
      chestRotY = 0.3 * rise;
      leftLegX = crouch ? -0.5 : -0.25;
      rightLegX = crouch ? 0.55 : 0.35 * rise;
      leftKneeX = crouch ? 0.85 : 0.4;
      rightKneeX = crouch ? 0.6 : 0.3;
      capeRotX = 0.5 + rise * 0.5;
      break;
    }
    case 'attack_kick': {
      // Patada giratoria con contrapeso de brazos
      const p = animProgress;
      const swing = Math.sin(p * Math.PI);
      pelvisRotY = THREE.MathUtils.lerp(0.2, -0.95, p);
      torsoRotY = THREE.MathUtils.lerp(-0.2, 0.75, p);
      bodyRotZ = -swing * 0.35;
      bodyY = 0.08 * swing;
      rightLegX = THREE.MathUtils.lerp(-0.8, -1.75, swing);
      rightKneeX = THREE.MathUtils.lerp(1.1, 0.12, swing);
      rightAnkleX = -0.3 * swing;
      leftLegX = -0.15;
      leftKneeX = 0.5;
      leftArmX = -0.3 - swing * 0.5;
      rightArmX = -0.2 + swing * 0.7;
      leftElbowX = -0.8;
      rightElbowX = -0.7;
      capeRotX = 0.7 + swing * 0.3;
      break;
    }
    case 'sprint': {
      // Arranque supersónico: cuerpo volcado hacia delante, zancadas de turbo
      const cycle = elapsed * 34;
      const s = Math.sin(cycle);
      bodyRotX = 0.55;
      torsoRotX = 0.38;
      headRotX = -0.45;
      bodyY = Math.abs(s) * 0.07 - 0.04;
      pelvisRotY = -s * 0.22;
      leftLegX = s * 1.0 - 0.3;
      rightLegX = -s * 1.0 + 0.3;
      leftKneeX = Math.max(0.1, Math.cos(cycle) * 0.9 + 0.55);
      rightKneeX = Math.max(0.1, -Math.cos(cycle) * 0.9 + 0.55);
      leftAnkleX = -0.35;
      rightAnkleX = 0.35;
      leftArmX = -1.7 - s * 0.25;
      rightArmX = -1.65 + s * 0.25;
      leftElbowX = -0.4;
      rightElbowX = -0.45;
      capeRotX = 1.35;
      break;
    }
    case 'vibrate': {
      // Vibración molecular: el cuerpo tiembla entre fases de la materia
      const shiver = Math.sin(elapsed * 58) * 0.05;
      const jitter = (Math.random() - 0.5) * 0.05;
      const jitter2 = (Math.random() - 0.5) * 0.05;
      bodyY = shiver;
      bodyRotX = jitter2;
      bodyRotZ = jitter;
      torsoRotX = 0.12 + shiver * 0.4;
      headRotX = 0.1 + shiver;
      leftArmX = -1.35 + shiver;
      rightArmX = -1.35 - shiver;
      leftElbowX = -0.85;
      rightElbowX = -0.85;
      leftArmZ = 0.2;
      rightArmZ = -0.2;
      leftLegX = -0.3 + shiver * 0.5;
      rightLegX = 0.3 - shiver * 0.5;
      leftKneeX = 0.5;
      rightKneeX = 0.5;
      break;
    }
    case 'spin': {
      // Giro tornado con brazos extendidos
      const cycle = elapsed * 26;
      const s = Math.sin(cycle);
      pelvisRotY = s * 1.35;
      torsoRotY = s * 0.9;
      chestRotY = s * 0.6;
      headRotY = s * 0.5;
      bodyRotZ = -s * 0.28;
      bodyY = 0.1 + Math.abs(s) * 0.12;
      leftArmX = -1.45;
      rightArmX = -1.45;
      leftArmZ = 0.95;
      rightArmZ = -0.95;
      leftElbowX = -0.15;
      rightElbowX = -0.15;
      leftLegX = 0.15 - s * 0.4;
      rightLegX = -0.15 + s * 0.4;
      leftKneeX = 0.3;
      rightKneeX = 0.3;
      capeRotX = 1.05;
      break;
    }
    case 'dive': {
      // Picado aéreo en diagonal con brazos apuntando al objetivo
      bodyRotX = 1.15;
      bodyY = 0.35;
      leftArmX = -2.9;
      rightArmX = -2.6;
      leftArmZ = 0.1;
      rightArmZ = -0.1;
      leftElbowX = -0.1;
      rightElbowX = -0.12;
      torsoRotX = 0.3;
      headRotX = -0.5;
      leftLegX = 0.2;
      rightLegX = -0.2;
      leftKneeX = 0.1;
      rightKneeX = 0.1;
      capeRotX = 1.5;
      break;
    }
    case 'clap': {
      // Aplauso sónico: brazos abiertos -> choque con onda expansiva
      const p = animProgress;
      const open = p < 0.42;
      if (open) {
        leftArmX = -1.5;
        rightArmX = -1.5;
        leftArmZ = 0.95;
        rightArmZ = -0.95;
        leftElbowX = -0.2;
        rightElbowX = -0.2;
        torsoRotX = -0.12;
        bodyY = 0.1;
      } else {
        const impact = Math.sin(((p - 0.42) / 0.58) * Math.PI);
        leftArmZ = 0.18;
        rightArmZ = -0.18;
        leftElbowX = -0.45;
        rightElbowX = -0.45;
        torsoRotX = 0.2 * impact;
        bodyY = -0.06 * impact;
        bodyRotX = 0.08 * impact;
        leftKneeX = 0.25 * impact;
        rightKneeX = 0.25 * impact;
      }
      capeRotX = open ? 0.6 : 0.9;
      break;
    }
    case 'charge': {
      // Carga de energía arrodillado, absorbiendo radiación del entorno
      const pulse = Math.sin(elapsed * 30) * 0.05;
      bodyY = -0.3 + pulse;
      torsoRotX = 0.3;
      chestRotX = 0.18;
      headRotX = -0.35;
      leftArmX = -0.6;
      rightArmX = -0.6;
      leftArmZ = 0.55;
      rightArmZ = -0.55;
      leftElbowX = -1.3;
      rightElbowX = -1.3;
      leftLegX = -0.7;
      rightLegX = -0.5;
      leftKneeX = 1.15;
      rightKneeX = 1.0;
      leftAnkleX = -0.3;
      rightAnkleX = -0.3;
      capeRotX = 0.9 + pulse;
      break;
    }
    case 'flyer': {
      // Vuelo horizontal con puño al frente (pose icónica de vuelo)
      bodyRotX = 1.25;
      bodyY = 0.2 + Math.sin(elapsed * 4) * 0.06;
      rightArmX = -Math.PI / 2 - 0.1;
      rightArmZ = 0.1;
      rightElbowX = -0.08;
      leftArmX = -0.35;
      leftElbowX = -1.15;
      leftArmZ = 0.25;
      torsoRotX = 0.15;
      headRotX = -0.85;
      leftLegX = 0.15;
      rightLegX = -0.1;
      leftKneeX = 0.08;
      rightKneeX = 0.06;
      capeRotX = 1.55;
      break;
    }
    case 'attack_cross': {
      // Directo cruzado: rotación de cadera, brazo derecho recto y guardia alta
      const p = animProgress;
      const extend = Math.sin(Math.min(1, p * 1.2) * Math.PI);
      pelvisRotY = THREE.MathUtils.lerp(0.32, -0.38, p);
      torsoRotY = THREE.MathUtils.lerp(-0.42, 0.5, Math.pow(p, 0.7));
      chestRotY = THREE.MathUtils.lerp(-0.3, 0.4, p);
      rightArmX = THREE.MathUtils.lerp(-0.6, -1.62, extend);
      rightArmZ = 0.12;
      rightElbowX = THREE.MathUtils.lerp(-1.5, -0.06, extend);
      leftArmX = -1.15;
      leftElbowX = -1.55;
      leftArmZ = 0.4;
      bodyY = -0.05 * extend;
      bodyRotZ = extend * 0.06;
      leftLegX = -0.35 - extend * 0.2;
      rightLegX = 0.3 + extend * 0.25;
      leftKneeX = 0.45;
      rightKneeX = 0.3;
      headRotY = THREE.MathUtils.lerp(0.25, -0.1, p);
      capeRotX = 0.5 + extend * 0.3;
      break;
    }
    case 'attack_hammer': {
      // Martillazo doble: brazos arriba y golpe devastador con flexión de rodillas
      const p = animProgress;
      const raise = p < 0.45;
      const slam = raise ? 0 : Math.sin(((p - 0.45) / 0.55) * Math.PI);
      if (raise) {
        const lift = p / 0.45;
        leftArmX = THREE.MathUtils.lerp(-0.8, -2.9, lift);
        rightArmX = THREE.MathUtils.lerp(-0.8, -2.85, lift);
        leftArmZ = 0.18;
        rightArmZ = -0.18;
        leftElbowX = -0.4;
        rightElbowX = -0.4;
        torsoRotX = -0.22 * lift;
        bodyY = 0.1 * lift;
      } else {
        leftArmX = THREE.MathUtils.lerp(-2.9, -0.7, slam);
        rightArmX = THREE.MathUtils.lerp(-2.85, -0.7, slam);
        leftArmZ = 0.1;
        rightArmZ = -0.1;
        leftElbowX = -0.25;
        rightElbowX = -0.25;
        torsoRotX = 0.5 * slam;
        bodyY = -0.22 * slam;
        leftKneeX = 0.7 * slam;
        rightKneeX = 0.7 * slam;
        leftLegX = -0.3 * slam;
        rightLegX = -0.3 * slam;
      }
      headRotX = raise ? -0.3 : 0.4 * slam;
      capeRotX = raise ? 0.4 : 0.95;
      break;
    }
    case 'attack_knee': {
      // Rodilla voladora: salto con rodilla al pecho y cuerpo arqueado
      const p = animProgress;
      const drive = Math.sin(p * Math.PI);
      bodyY = 0.28 * drive;
      bodyRotX = -0.28 * drive;
      torsoRotX = -0.15 * drive;
      rightLegX = -2.1 * drive - 0.2;
      rightKneeX = 2.3 * drive + 0.2;
      leftLegX = 0.4 - 0.55 * drive;
      leftKneeX = 0.5 - 0.3 * drive;
      rightArmX = -0.5 - 0.8 * drive;
      rightElbowX = -1.2;
      rightArmZ = -0.5 * drive;
      leftArmX = -1.9 * drive - 0.3;
      leftElbowX = -0.9;
      leftArmZ = 0.35 * drive;
      pelvisRotY = 0.25 * drive;
      torsoRotY = 0.3 * drive;
      headRotX = -0.2 * drive;
      capeRotX = 0.6 + drive * 0.55;
      break;
    }
    case 'attack_axekick': {
      // Patada de hacha: pierna en vertical y hachazo descendente
      const p = animProgress;
      const up = p < 0.5;
      if (up) {
        const lift = p / 0.5;
        rightLegX = THREE.MathUtils.lerp(0.2, -2.35, lift);
        rightKneeX = THREE.MathUtils.lerp(0.3, 0.15, lift);
        rightAnkleX = -0.3 * lift;
        torsoRotX = -0.12 * lift;
        bodyY = 0.06 * lift;
      } else {
        const chop = (p - 0.5) / 0.5;
        rightLegX = THREE.MathUtils.lerp(-2.35, 0.55, chop * chop);
        rightKneeX = 0.1;
        rightAnkleX = 0.45 * chop;
        torsoRotX = 0.4 * chop;
        bodyY = -0.14 * chop;
        leftKneeX = 0.5 * chop;
      }
      leftLegX = -0.28;
      leftArmX = 0.4;
      rightArmX = 0.55;
      leftArmZ = 0.55;
      rightArmZ = -0.55;
      leftElbowX = -0.2;
      rightElbowX = -0.2;
      headRotX = up ? -0.25 : 0.3;
      capeRotX = up ? 0.5 : 1.0;
      break;
    }
    case 'attack_rapidkick': {
      // Patadas ametralladora alternadas a velocidad absurda
      const cycle = elapsed * 40;
      const alt = Math.sin(cycle);
      bodyRotX = -0.22;
      torsoRotX = -0.1;
      pelvisRotY = alt * 0.12;
      rightLegX = -1.4 - Math.max(0, alt) * 0.9;
      leftLegX = -1.35 - Math.max(0, -alt) * 0.9;
      rightKneeX = 0.3 + Math.max(0, -alt) * 1.1;
      leftKneeX = 0.3 + Math.max(0, alt) * 1.1;
      rightAnkleX = 0.3;
      leftAnkleX = 0.3;
      bodyY = -0.02 + Math.abs(alt) * 0.03;
      leftArmX = -1.1;
      rightArmX = -1.05;
      leftElbowX = -1.3;
      rightElbowX = -1.35;
      leftArmZ = 0.3;
      rightArmZ = -0.3;
      headRotX = 0.12;
      break;
    }
    case 'backflip': {
      // Voltereta atrás con piernas recogidas (evasión acrobática)
      const p = animProgress;
      const spin = p * Math.PI * 2;
      bodyRotX = -spin;
      bodyY = Math.sin(p * Math.PI) * 0.5;
      torsoRotX = 0.5;
      leftLegX = -1.9;
      rightLegX = -1.85;
      leftKneeX = 2.1;
      rightKneeX = 2.05;
      leftArmX = -0.9;
      rightArmX = -0.9;
      leftArmZ = 0.5;
      rightArmZ = -0.5;
      leftElbowX = -1.4;
      rightElbowX = -1.4;
      headRotX = 0.4;
      capeRotX = 1.3;
      break;
    }
    case 'slide': {
      // Deslizamiento bajo: pierna extendida, rodilla doblada y mano al suelo
      const p = animProgress;
      const glide = Math.sin(Math.min(1, p * 1.4) * Math.PI);
      bodyY = -0.42;
      bodyRotX = -0.5;
      torsoRotX = -0.35;
      headRotX = 0.55;
      rightLegX = -1.15;
      rightKneeX = 0.12;
      leftLegX = -0.5;
      leftKneeX = 1.85;
      leftAnkleX = -0.5;
      rightArmX = 0.3;
      rightArmZ = -0.4;
      rightElbowX = -0.15;
      leftArmX = -1.4;
      leftElbowX = -0.9;
      leftArmZ = 0.3;
      bodyRotZ = 0.08 * glide;
      capeRotX = 1.15;
      break;
    }
    case 'super_pose': {
      // Pose heroica de aterrizaje: puños en cadera y capa al viento
      const p = animProgress;
      const land = Math.min(1, p * 2.2);
      const settle = Math.sin(elapsed * 2.4) * 0.02;
      bodyY = THREE.MathUtils.lerp(0.18, 0.02, land) + settle;
      torsoRotX = -0.2;
      chestRotX = -0.12;
      headRotX = -0.16;
      leftArmX = -0.5;
      leftArmZ = 0.55;
      leftElbowX = -1.45;
      rightArmX = -0.5;
      rightArmZ = -0.55;
      rightElbowX = -1.45;
      leftLegX = -0.22;
      rightLegX = 0.22;
      leftKneeX = 0.12;
      rightKneeX = 0.12;
      leftAnkleX = 0.1;
      capeRotX = 0.85 + settle * 4;
      break;
    }
    case 'energy_push': {
      // Empuje de energía: palmas cargadas atrás y descarga al frente
      const p = animProgress;
      const thrust = Math.sin(Math.min(1, p * 1.3) * Math.PI);
      bodyY = -0.1 - 0.06 * thrust;
      bodyRotX = 0.1 + 0.14 * thrust;
      torsoRotX = 0.2;
      leftArmX = -1.5 - thrust * 0.18;
      rightArmX = -1.5 - thrust * 0.18;
      leftArmZ = 0.14;
      rightArmZ = -0.14;
      leftElbowX = -0.4;
      rightElbowX = -0.4;
      if (p < 0.3) {
        const pull = p / 0.3;
        leftArmX = -0.6 - pull * 0.3;
        rightArmX = -0.6 - pull * 0.3;
        leftElbowX = -1.7;
        rightElbowX = -1.7;
        leftArmZ = 0.45 - pull * 0.3;
        rightArmZ = -0.45 + pull * 0.3;
      }
      leftLegX = -0.45;
      rightLegX = 0.4;
      leftKneeX = 0.55;
      rightKneeX = 0.35;
      headRotX = -0.1;
      capeRotX = 0.9 + thrust * 0.5;
      break;
    }
    case 'warp_strike': {
      // Golpe teletransportado: vibración -> reaparición con directo devastador
      const p = animProgress;
      if (p < 0.4) {
        const jitter = Math.sin(elapsed * 46) * 0.06;
        bodyRotZ = jitter;
        torsoRotX = 0.3;
        leftArmX = -1.2 + jitter;
        rightArmX = -1.2 - jitter;
        leftElbowX = -0.9;
        rightElbowX = -0.9;
        leftKneeX = 0.6;
        rightKneeX = 0.6;
        bodyY = -0.12;
      } else {
        const strike = Math.sin(((p - 0.4) / 0.6) * Math.PI);
        const q = (p - 0.4) / 0.6;
        pelvisRotY = THREE.MathUtils.lerp(-0.4, 0.3, q);
        torsoRotY = THREE.MathUtils.lerp(0.5, -0.55, q);
        rightArmX = -1.65 * strike - 0.2;
        rightElbowX = -0.08;
        rightArmZ = 0.1;
        leftArmX = -1.2;
        leftElbowX = -1.5;
        leftArmZ = 0.42;
        bodyY = -0.04;
        bodyRotZ = 0.08 * strike;
        leftLegX = -0.4;
        rightLegX = 0.45;
        leftKneeX = 0.5;
        rightKneeX = 0.3;
        headRotY = THREE.MathUtils.lerp(0.3, -0.1, q);
        capeRotX = 0.75;
      }
      break;
    }
    case 'transform': {
      if (rig.transformElapsed < 0.85) {
        // Acto 1: carga agachada en tensión vibrante
        const pulse = Math.sin(elapsed * 48) * 0.03;
        bodyY = -0.28 + pulse;
        torsoRotX = 0.34;
        chestRotX = 0.16;
        headRotX = 0.28;
        leftArmX = -0.78;
        rightArmX = -0.78;
        leftElbowX = -1.42;
        rightElbowX = -1.42;
        leftArmZ = 0.26;
        rightArmZ = -0.26;
        leftLegX = -0.45;
        rightLegX = -0.45;
        leftKneeX = 0.82;
        rightKneeX = 0.82;
        leftAnkleX = -0.35;
        rightAnkleX = -0.35;
        capeRotX = 0.48 + Math.sin(elapsed * 22) * 0.1;
      } else {
        // Acto 2 y 3: ascensión heroica con brazos desplegados y pecho al cielo
        bodyY = 0.48 + Math.sin(elapsed * 12) * 0.08;
        torsoRotX = -0.24;
        chestRotX = -0.22;
        headRotX = -0.42;
        leftArmX = -1.78;
        rightArmX = -1.78;
        leftElbowX = -0.25;
        rightElbowX = -0.25;
        leftArmZ = 0.68;
        rightArmZ = -0.68;
        leftLegX = 0.22;
        rightLegX = -0.18;
        leftKneeX = 0.22;
        rightKneeX = 0.48;
        capeRotX = 1.15;
      }
      break;
    }
    case 'hit': {
      const snap = Math.sin(animProgress * Math.PI);
      torsoRotX = -0.28 * snap;
      chestRotX = -0.24 * snap;
      torsoRotY = (f.index % 2 === 0 ? 0.22 : -0.22) * snap;
      leftArmX = 0.35 * snap;
      rightArmX = 0.25 * snap;
      leftElbowX = -0.65;
      rightElbowX = -0.65;
      leftKneeX = 0.25 * snap;
      rightKneeX = 0.18 * snap;
      break;
    }
    case 'ko': {
      const kt = rig.koElapsed;
      if (f.deathStyle === 'launch' || f.deathStyle === 'ring_out') {
        if (kt < 0.72) {
          bodyRotX = -kt * 6.5;
          bodyRotZ = Math.sin(kt * 8) * 0.6;
          bodyY = Math.max(0.22, Math.sin((kt / 0.72) * Math.PI) * 1.1);
        } else {
          bodyRotX = -Math.PI / 2.02;
          bodyRotZ = 0.32;
          bodyY = 0.2;
        }
        leftArmX = -1.2;
        rightArmX = 0.85;
        leftElbowX = -0.4;
        rightElbowX = -0.3;
        leftLegX = 0.35;
        leftKneeX = 0.38;
        rightLegX = -0.28;
        rightKneeX = 0.2;
      } else if (f.deathStyle === 'dismember') {
        if (kt < 0.32) {
          const p = kt / 0.32;
          bodyRotX = -0.55 * p;
          torsoRotX = -0.35 * p;
          bodyRotZ = 0.18 * Math.sin(p * Math.PI);
          headRotX = -0.4;
          bodyY = 0.05;
        } else {
          const drop = Math.min(1, (kt - 0.32) / 0.45);
          bodyRotX = THREE.MathUtils.lerp(-0.55, -Math.PI / 2.02, drop);
          bodyRotZ = THREE.MathUtils.lerp(0.18, 0.42, drop);
          bodyY = THREE.MathUtils.lerp(0.05, 0.2, drop);
        }
        leftArmX = -0.4;
        rightArmX = 0.6;
        leftElbowX = -0.5;
        capeRotX = 0.1;
      } else {
        if (kt < 0.48) {
          const p = kt / 0.48;
          bodyY = -0.38 * p;
          torsoRotX = 0.42 * p;
          leftLegX = -0.68 * p;
          rightLegX = -0.68 * p;
          leftKneeX = 1.1 * p;
          rightKneeX = 1.1 * p;
          headRotX = 0.45 * p;
        } else {
          const drop = Math.min(1, (kt - 0.48) / 0.42);
          bodyRotX = THREE.MathUtils.lerp(0, Math.PI / 2.04, drop);
          bodyY = THREE.MathUtils.lerp(-0.38, 0.22, drop);
          leftLegX = THREE.MathUtils.lerp(-0.68, 0, drop);
          rightLegX = THREE.MathUtils.lerp(-0.68, 0, drop);
          leftKneeX = THREE.MathUtils.lerp(1.1, 0.12, drop);
          rightKneeX = THREE.MathUtils.lerp(1.1, 0.12, drop);
        }
        leftArmX = -0.15;
        rightArmX = 0.3;
      }
      break;
    }
    case 'victory': {
      const ws = rig.weaponStyle;
      const sway = Math.sin(elapsed * 2.8);
      if (f.isFlying || f.definition.flight?.enabled) {
        bodyY = 0.28 + Math.sin(elapsed * 3.0) * 0.08;
        torsoRotX = -0.12;
        chestRotX = -0.08;
        headRotX = -0.12;
        rightArmX = -1.62;
        leftArmX = -1.62;
        rightElbowX = -0.3;
        leftElbowX = -0.3;
        rightArmZ = -0.58;
        leftArmZ = 0.58;
        leftKneeX = 0.26;
        rightKneeX = 0.14;
        capeRotX = 0.65 + sway * 0.12;
      } else if (ws === 'greatsword' || ws === 'scythe' || ws === 'spear') {
        bodyY = Math.abs(sway) * 0.04;
        rightArmX = -2.58;
        rightElbowX = -0.18;
        rightArmZ = -0.22;
        leftArmX = -0.38;
        leftElbowX = -0.82;
        leftArmZ = 0.28;
        torsoRotX = -0.1;
        chestRotY = 0.28;
        headRotY = -0.15;
        capeRotX = 0.42 + sway * 0.1;
      } else if (ws === 'dual_blades' || ws === 'gauntlets') {
        bodyY = Math.abs(sway) * 0.05;
        rightArmX = -1.32;
        leftArmX = -1.32;
        rightElbowX = -0.95;
        leftElbowX = -0.95;
        rightArmZ = -0.36;
        leftArmZ = 0.36;
        torsoRotX = -0.06;
        leftKneeX = 0.16;
        rightKneeX = 0.16;
        capeRotX = 0.36 + sway * 0.08;
      } else {
        bodyY = Math.abs(sway) * 0.05;
        rightArmX = -2.28;
        rightElbowX = -0.24;
        leftArmX = -0.55;
        leftElbowX = -0.68;
        leftArmZ = 0.32;
        torsoRotX = -0.12;
        capeRotX = 0.38 + sway * 0.08;
      }
      break;
    }
    default: {
      const tired = dmg > 0.65;
      const wounded = dmg > 0.42;
      const breathRate = tired ? 6.8 : wounded ? 4.8 : 2.6;
      const breath = Math.sin(elapsed * breathRate + f.index);
      const slump = tired ? 0.24 : wounded ? 0.12 : 0.04;
      bodyY = breath * (tired ? 0.065 : wounded ? 0.042 : 0.025) - (tired ? 0.09 : 0.02);
      torsoRotX = slump;
      chestRotX = breath * 0.035;
      headRotX = tired ? 0.22 + breath * 0.06 : 0;
      leftArmX = (tired ? -0.12 : -0.24) + breath * 0.05;
      rightArmX = (tired ? -0.2 : -0.38) + Math.cos(elapsed * (tired ? 3.5 : 2.1)) * 0.05;
      leftElbowX = tired ? -0.45 : -0.78;
      rightElbowX = tired ? -0.42 : -0.72;
      leftLegX = -0.1;
      rightLegX = 0.08;
      leftKneeX = tired ? 0.32 : 0.14;
      rightKneeX = tired ? 0.28 : 0.12;
      capeRotX = 0.2 + Math.sin(elapsed * 2.2) * 0.06 + Math.min(0.45, speed * 0.05);
      break;
    }
  }

  const free = f.animState === 'run' || f.animState === 'idle';
  if (free && f.flee && speed > 2) {
    // Huida: cuerpo volcado, brazos atrás y mirada por encima del hombro
    torsoRotX = 0.5;
    headRotX = -0.25;
    headRotY = Math.sin(elapsed * 3) > 0.3 ? 1.1 : 0;
    leftArmX = 0.95;
    rightArmX = 0.95;
    leftElbowX = -0.25;
    rightElbowX = -0.25;
    capeRotX = 1.15;
  } else if (free && f.chasing && speed > 2) {
    // Persecución: embestida con un brazo extendido hacia la presa
    torsoRotX = 0.44;
    headRotX = -0.3;
    rightArmX = -1.55;
    rightElbowX = -0.15;
    leftArmX = 0.8;
    leftElbowX = -0.6;
    capeRotX = 1.05;
  } else if (free && speed < 2 && f.statuses.some((s) => s.sourceId === 'breath')) {
    // Tomar aliento: rodilla en tierra, manos apoyadas y pecho agitado
    const breath = Math.sin(elapsed * 5);
    bodyY = -0.34;
    torsoRotX = 0.55 + breath * 0.06;
    chestRotX = breath * 0.09;
    headRotX = 0.25 - breath * 0.08;
    leftArmX = -0.75;
    rightArmX = -0.75;
    leftElbowX = -0.55;
    rightElbowX = -0.55;
    leftLegX = -1.35;
    leftKneeX = 1.45;
    rightLegX = 0.25;
    rightKneeX = 1.55;
  }

  // Pose de evolución al transformarse y gestos distintos al conjurar
  if (form && form.id !== rig.poseForm) {
    rig.poseForm = form.id;
    rig.poseUntil = elapsed + 1.5;
  }
  if (f.animState === 'cast' && rig.shownState !== 'cast') rig.castCount++;
  const posing = Boolean(form) && elapsed < rig.poseUntil;
  if (posing || f.animState === 'cast') {
    const pose = POSE_DATA[(posing
      ? form!.fx?.pose ?? POSES[hashId(f.definition.id + form!.id) % POSES.length]
      : POSES[(rig.seed + rig.castCount * 5) % POSES.length]) as (typeof POSES)[number]];
    bodyY = pose.bodyY ?? 0; torsoRotX = pose.torsoX ?? 0; torsoRotY = pose.torsoY ?? 0; headRotX = pose.headX ?? 0;
    leftArmX = pose.lax ?? 0; leftArmZ = pose.laz ?? 0.1; leftElbowX = pose.lex ?? -0.3;
    rightArmX = pose.rax ?? 0; rightArmZ = pose.raz ?? -0.1; rightElbowX = pose.rex ?? -0.3;
    leftLegX = pose.llx ?? 0; leftKneeX = pose.lkx ?? 0; rightLegX = pose.rlx ?? 0; rightKneeX = pose.rkx ?? 0;
  }

  // Coreografía de pelea en 3 tiempos (anticipación -> golpe explosivo -> recuperación) según cada arma
  const striking =
    f.animState === 'attack_slash' ||
    f.animState === 'attack_thrust' ||
    f.animState === 'attack_flurry' ||
    f.animState === 'shoot';
  let wristX = 0;
  let wristZ = 0;
  if (striking) {
    const p = animProgress;
    const hit = Math.sin(p * Math.PI);
    const snap = THREE.MathUtils.smoothstep(p, 0.22, 0.56);
    const step = rig.attackCount % 3;
    const w = rig.weaponStyle;

    if (w === 'pistols') {
      const kickL = Math.max(0, Math.sin(elapsed * 34));
      const kickR = Math.max(0, -Math.sin(elapsed * 34));
      leftArmX = -1.55 - kickL * 0.26;
      rightArmX = -1.55 - kickR * 0.26;
      leftElbowX = -0.14;
      rightElbowX = -0.14;
      leftArmZ = 0.08;
      rightArmZ = -0.08;
      torsoRotY = 0;
      torsoRotX = -0.06;
      wristX = -(kickL + kickR) * 0.34;
    } else if (w === 'bow') {
      const draw = p < 0.55 ? p / 0.55 : Math.max(0, 1 - (p - 0.55) / 0.22);
      leftArmX = -1.52;
      leftElbowX = -0.08;
      leftArmZ = 0.14;
      rightArmX = THREE.MathUtils.lerp(-1.45, -1.56, draw);
      rightElbowX = THREE.MathUtils.lerp(-0.4, -1.68, draw);
      rightArmZ = -0.12 - draw * 0.28;
      torsoRotY = -0.58;
      chestRotY = -0.25;
      headRotY = 0.65;
      leftLegX = -0.28;
      rightLegX = 0.28;
      leftKneeX = 0.22;
      rightKneeX = 0.22;
    } else if (w === 'greatsword') {
      if (step === 0) {
        // Barrido diagonal pesado a dos manos (hombro -> cadera opuesta)
        pelvisRotY = THREE.MathUtils.lerp(-0.35, 0.42, snap);
        torsoRotY = THREE.MathUtils.lerp(-0.78, 0.88, snap);
        chestRotY = THREE.MathUtils.lerp(-0.45, 0.52, snap);
        torsoRotX = 0.16 + hit * 0.22;
        rightArmX = THREE.MathUtils.lerp(-2.65, -0.75, snap);
        rightArmZ = THREE.MathUtils.lerp(-0.68, 0.72, snap);
        rightElbowX = THREE.MathUtils.lerp(-0.92, -0.12, snap);
        leftArmX = THREE.MathUtils.lerp(-2.2, -0.82, snap);
        leftArmZ = THREE.MathUtils.lerp(0.28, 0.45, snap);
        leftElbowX = THREE.MathUtils.lerp(-1.05, -0.45, snap);
        wristZ = THREE.MathUtils.lerp(0.55, -0.85, snap);
      } else if (step === 1) {
        // Revés ascendente devastador
        pelvisRotY = THREE.MathUtils.lerp(0.32, -0.42, snap);
        torsoRotY = THREE.MathUtils.lerp(0.75, -0.82, snap);
        chestRotY = THREE.MathUtils.lerp(0.42, -0.48, snap);
        torsoRotX = 0.24 - hit * 0.34;
        rightArmX = THREE.MathUtils.lerp(-0.45, -2.5, snap);
        rightArmZ = THREE.MathUtils.lerp(0.78, -0.62, snap);
        rightElbowX = THREE.MathUtils.lerp(-0.55, -0.18, snap);
        leftArmX = THREE.MathUtils.lerp(-0.55, -1.9, snap);
        leftElbowX = -0.82;
        wristZ = THREE.MathUtils.lerp(-0.75, 0.65, snap);
      } else {
        // Tajazo vertical descendente pesado
        torsoRotX = THREE.MathUtils.lerp(-0.34, 0.48, snap);
        chestRotX = THREE.MathUtils.lerp(-0.2, 0.28, snap);
        rightArmX = THREE.MathUtils.lerp(-2.85, -0.62, snap);
        leftArmX = THREE.MathUtils.lerp(-2.72, -0.7, snap);
        rightElbowX = THREE.MathUtils.lerp(-0.48, -0.15, snap);
        leftElbowX = THREE.MathUtils.lerp(-0.55, -0.28, snap);
        rightArmZ = -0.18;
        leftArmZ = 0.22;
        bodyY = THREE.MathUtils.lerp(0.14, -0.16, snap);
      }
      leftLegX = -0.42 * hit;
      rightLegX = 0.38 * hit;
      leftKneeX = 0.42 * hit;
      rightKneeX = 0.32 * hit;
    } else if (w === 'katana') {
      if (step === 0) {
        // Iaijutsu: desenfundado bajo desde la cadera a tajo diagonal fugaz
        const cut = THREE.MathUtils.smoothstep(p, 0.24, 0.52);
        rightArmX = THREE.MathUtils.lerp(-0.38, -2.05, cut);
        leftArmX = THREE.MathUtils.lerp(-0.58, -1.62, cut);
        rightArmZ = THREE.MathUtils.lerp(0.75, -0.92, cut);
        leftArmZ = THREE.MathUtils.lerp(0.18, -0.48, cut);
        rightElbowX = THREE.MathUtils.lerp(-1.28, -0.18, cut);
        leftElbowX = -0.72;
        torsoRotY = THREE.MathUtils.lerp(-0.92, 0.82, cut);
        chestRotY = THREE.MathUtils.lerp(-0.38, 0.48, cut);
        bodyY = -0.14 * hit;
        leftLegX = -0.58 * hit;
        rightLegX = 0.45 * hit;
        leftKneeX = 0.68 * hit;
        wristZ = THREE.MathUtils.lerp(0.95, -0.95, cut);
      } else if (step === 1) {
        // Corte horizontal limpio a la altura del pecho
        const cut = THREE.MathUtils.smoothstep(p, 0.18, 0.54);
        torsoRotY = THREE.MathUtils.lerp(0.78, -0.9, cut);
        pelvisRotY = torsoRotY * 0.4;
        rightArmX = -1.38;
        rightArmZ = THREE.MathUtils.lerp(-0.95, 0.88, cut);
        rightElbowX = THREE.MathUtils.lerp(-0.68, -0.08, cut);
        leftArmX = -0.95;
        leftArmZ = 0.42;
        leftElbowX = -1.05;
        wristZ = THREE.MathUtils.lerp(-0.85, 0.85, cut);
      } else {
        // Estocada precisa y elegante con katana adelantada
        const lunge = THREE.MathUtils.smoothstep(p, 0.2, 0.52);
        torsoRotX = 0.22 * lunge;
        torsoRotY = -0.35 * lunge;
        rightArmX = THREE.MathUtils.lerp(-0.5, -1.6, lunge);
        rightElbowX = THREE.MathUtils.lerp(-1.5, -0.06, lunge);
        leftArmX = 0.28 * lunge;
        leftElbowX = -0.95;
        leftLegX = -0.62 * lunge;
        rightLegX = 0.52 * lunge;
        leftKneeX = 0.68 * lunge;
        wristX = 0.72 * lunge;
      }
    } else if (w === 'dual_blades') {
      if (f.animState === 'attack_flurry' || step === 2) {
        // Corte en X doble con ambas hojas cruzándose a toda velocidad
        const cross = THREE.MathUtils.smoothstep(p, 0.18, 0.58);
        torsoRotX = 0.28;
        bodyY = -0.1 * hit;
        rightArmX = THREE.MathUtils.lerp(-2.25, -0.68, cross);
        leftArmX = THREE.MathUtils.lerp(-2.15, -0.65, cross);
        rightArmZ = THREE.MathUtils.lerp(-0.92, 0.68, cross);
        leftArmZ = THREE.MathUtils.lerp(0.92, -0.68, cross);
        rightElbowX = THREE.MathUtils.lerp(-0.88, -0.18, cross);
        leftElbowX = THREE.MathUtils.lerp(-0.88, -0.18, cross);
        wristZ = THREE.MathUtils.lerp(0.7, -0.7, cross);
      } else {
        // Cortes alternados ágiles (hoja derecha -> hoja izquierda)
        const dir = step === 0 ? 1 : -1;
        torsoRotY = THREE.MathUtils.lerp(-0.65 * dir, 0.72 * dir, snap);
        chestRotY = THREE.MathUtils.lerp(-0.35 * dir, 0.42 * dir, snap);
        torsoRotX = 0.22;
        bodyY = -0.08 * hit;
        rightArmX = step === 0 ? THREE.MathUtils.lerp(-2.2, -0.7, snap) : -0.75;
        rightArmZ = step === 0 ? THREE.MathUtils.lerp(-0.8, 0.65, snap) : -0.55;
        leftArmX = step === 1 ? THREE.MathUtils.lerp(-2.2, -0.7, snap) : -0.75;
        leftArmZ = step === 1 ? THREE.MathUtils.lerp(0.8, -0.65, snap) : 0.55;
        rightElbowX = step === 0 ? -0.25 : -1.15;
        leftElbowX = step === 1 ? -0.25 : -1.15;
        wristZ = dir * (0.65 - snap * 1.25);
      }
      leftKneeX = 0.45 * hit;
      rightKneeX = 0.42 * hit;
    } else if (w === 'daggers' || w === 'claws' || w === 'sickles') {
      // Guardia baja felina con cortes rápidos en tijera y látigo de muñeca
      const phase = p * Math.PI * (f.animState === 'attack_flurry' ? 6 : 3);
      const s = Math.sin(phase);
      const c = Math.cos(phase);
      rightArmX = -1.25 - Math.max(0, s) * 0.62;
      rightElbowX = -1.35 + Math.max(0, s) * 1.22;
      leftArmX = -1.25 - Math.max(0, -s) * 0.62;
      leftElbowX = -1.35 + Math.max(0, -s) * 1.22;
      rightArmZ = -0.24 + c * 0.28;
      leftArmZ = 0.24 - c * 0.28;
      torsoRotY = s * 0.42;
      chestRotY = s * 0.28;
      torsoRotX = 0.34;
      bodyY = -0.18;
      leftKneeX = 0.68;
      rightKneeX = 0.58;
      wristZ = s * 0.72;
    } else if (w === 'hammer' || w === 'club') {
      // Martillazo demoledor: elevación lenta -> impacto que hunde rodillas
      const raise = p < 0.42;
      if (raise) {
        const l = p / 0.42;
        torsoRotX = -0.28 * l;
        rightArmX = THREE.MathUtils.lerp(-0.9, -2.95, l);
        leftArmX = THREE.MathUtils.lerp(-0.9, -2.85, l);
        rightElbowX = -0.42;
        leftElbowX = -0.48;
        rightArmZ = -0.18;
        leftArmZ = 0.22;
        bodyY = 0.14 * l;
      } else {
        const d = THREE.MathUtils.smoothstep(p, 0.42, 0.74);
        torsoRotX = THREE.MathUtils.lerp(-0.28, 0.56, d);
        chestRotX = 0.25 * d;
        rightArmX = THREE.MathUtils.lerp(-2.95, -0.58, d);
        leftArmX = THREE.MathUtils.lerp(-2.85, -0.68, d);
        rightElbowX = -0.16;
        leftElbowX = -0.25;
        bodyY = THREE.MathUtils.lerp(0.14, -0.24, d);
        leftKneeX = 0.72 * d;
        rightKneeX = 0.72 * d;
        wristX = 0.45 * d;
      }
    } else if (w === 'axe' || w === 'scythe') {
      // Siega amplia girando la cadera 180 grados con el brazo extendido
      const sweep = step === 0 ? 1 : -1;
      torsoRotY = THREE.MathUtils.lerp(-1.25 * sweep, 1.25 * sweep, snap);
      pelvisRotY = torsoRotY * 0.42;
      chestRotY = torsoRotY * 0.25;
      rightArmX = -1.42;
      leftArmX = -1.22;
      rightArmZ = THREE.MathUtils.lerp(-0.68 * sweep, 0.42 * sweep, snap);
      leftArmZ = -0.22 * sweep;
      rightElbowX = -0.22;
      leftElbowX = -0.45;
      torsoRotX = 0.16 + hit * 0.14;
      bodyY = -0.08 * hit;
      wristZ = -hit * 1.15 * sweep;
    } else if (w === 'spear' || w === 'trident' || w === 'rapier') {
      if (f.animState === 'attack_slash' && step === 1) {
        // Barrido lateral con el asta para despejar el frente
        torsoRotY = THREE.MathUtils.lerp(-0.85, 0.85, snap);
        rightArmX = -1.35;
        rightArmZ = THREE.MathUtils.lerp(-0.85, 0.85, snap);
        rightElbowX = -0.2;
        leftArmX = -1.18;
        leftElbowX = -0.58;
        wristZ = -0.6 * hit;
      } else {
        // Estocada olímpica/marcial de máximo alcance
        const lunge = THREE.MathUtils.smoothstep(p, 0.18, 0.54);
        rightArmX = THREE.MathUtils.lerp(-0.45, -1.58, lunge);
        rightElbowX = THREE.MathUtils.lerp(-1.68, -0.04, lunge);
        leftArmX = w === 'rapier' ? 0.35 * lunge : -1.28;
        leftElbowX = w === 'rapier' ? -0.9 : -0.52;
        torsoRotY = THREE.MathUtils.lerp(-0.62, 0.36, lunge);
        torsoRotX = 0.24 * lunge;
        leftLegX = -0.78 * lunge;
        rightLegX = 0.56 * lunge;
        leftKneeX = 0.82 * lunge;
        bodyY = -0.1 * lunge;
        wristX = 0.92 * lunge;
      }
    } else if (w === 'staff' || w === 'whip' || w === 'fan') {
      if (w === 'staff') {
        rightArmX = -1.48;
        rightElbowX = -0.45;
        leftArmX = -1.05;
        leftElbowX = -0.92;
        torsoRotY = THREE.MathUtils.lerp(-0.65, 0.65, snap);
        wristZ = p * Math.PI * 4;
      } else {
        // Látigo / abanico: amplio arco fluido de hombro y muñeca
        torsoRotY = THREE.MathUtils.lerp(-0.82, 0.88, snap);
        rightArmX = THREE.MathUtils.lerp(-2.3, -1.05, snap);
        rightArmZ = THREE.MathUtils.lerp(-0.88, 0.85, snap);
        rightElbowX = THREE.MathUtils.lerp(-0.95, -0.08, snap);
        leftArmX = -0.55;
        leftElbowX = -0.95;
        wristZ = THREE.MathUtils.lerp(0.85, -0.95, snap);
      }
    }
  }
  // Muñecas y dedos: la mano se abre al conjurar y se cierra al golpear
  const openHand = f.animState === 'cast' || f.animState === 'energy_push' || f.animState === 'guard';
  rig.hands.forEach(({ wrist, glove }, i) => {
    wrist.rotation.x = THREE.MathUtils.lerp(wrist.rotation.x, openHand ? -0.7 : wristX, k);
    wrist.rotation.z = rig.weaponStyle === 'staff' && i === 1 && striking ? wristZ : THREE.MathUtils.lerp(wrist.rotation.z, wristZ * (i ? 1 : -1), k);
    glove.children.forEach((finger) => {
      const curl = (finger as THREE.Mesh).geometry instanceof THREE.CapsuleGeometry;
      if (curl) finger.rotation.x = THREE.MathUtils.lerp(finger.rotation.x, openHand ? 0 : -1.1, k);
    });
  });

  // Posturas de guardia naturales con respiración y cambio de peso vivo
  if (f.animState === 'idle' && !f.launched && !f.isFlying && speed < 1.5 && !f.statuses.some((x) => x.sourceId === 'breath')) {
    const b = Math.sin(elapsed * 2.8 + f.index * 2);
    const sway = Math.sin(elapsed * 1.45 + f.index * 1.7);
    const w = rig.weaponStyle;
    chestRotX = b * 0.045;
    bodyRotZ = sway * 0.032;
    pelvisRotY = sway * 0.055;
    if (w === 'katana') {
      // Guardia iaijutsu: katana baja en el costado, mano izquierda lista
      bodyY = -0.1 + b * 0.015;
      torsoRotY = -0.45; headRotY = 0.4;
      rightArmX = -0.35; rightElbowX = -1.25; rightArmZ = 0.25;
      leftArmX = -0.72; leftElbowX = -1.55; leftArmZ = 0.12;
      leftLegX = -0.38; rightLegX = 0.34; leftKneeX = 0.48; rightKneeX = 0.34;
    } else if (w === 'greatsword' || w === 'hammer' || w === 'axe' || w === 'club' || w === 'scythe') {
      // Arma pesada apoyada en diagonal con actitud imponente
      bodyY = -0.04 + b * 0.018;
      torsoRotY = -0.22; headRotY = 0.18;
      rightArmX = -1.85; rightElbowX = -1.35; rightArmZ = -0.28;
      leftArmX = -0.62; leftElbowX = -0.92; leftArmZ = 0.24;
      leftLegX = -0.28; rightLegX = 0.26; leftKneeX = 0.24; rightKneeX = 0.2;
    } else if (w === 'dual_blades' || w === 'daggers' || w === 'claws' || w === 'sickles') {
      // Guardia baja de asesino / doble filo
      bodyY = -0.18 + b * 0.016;
      torsoRotX = 0.28; headRotX = -0.22;
      rightArmX = -0.82; rightElbowX = -1.2; rightArmZ = -0.48;
      leftArmX = -0.96; leftElbowX = -1.32; leftArmZ = 0.42;
      leftLegX = -0.62; rightLegX = 0.36; leftKneeX = 0.85; rightKneeX = 0.65;
    } else if (w === 'spear' || w === 'trident' || w === 'rapier') {
      // En guardia de esgrima / lanza
      bodyY = -0.09 + b * 0.014;
      torsoRotY = -0.48; headRotY = 0.44;
      rightArmX = -1.12; rightElbowX = -0.92; rightArmZ = -0.12;
      leftArmX = -0.88; leftElbowX = -1.18; leftArmZ = 0.28;
      leftLegX = -0.46; rightLegX = 0.38; leftKneeX = 0.56; rightKneeX = 0.42;
    } else if (w === 'pistols' || w === 'bow') {
      // Guardia de tirador lista para apuntar
      bodyY = -0.06 + b * 0.015;
      torsoRotY = -0.3; headRotY = 0.28;
      rightArmX = -1.2; rightElbowX = -0.85; rightArmZ = -0.1;
      leftArmX = -1.08; leftElbowX = -1.05; leftArmZ = 0.16;
      leftLegX = -0.28; rightLegX = 0.24; leftKneeX = 0.32; rightKneeX = 0.26;
    } else if (w === 'staff' || w === 'whip' || w === 'fan') {
      // Guardia fluida de artista marcial con arma larga/flexible
      bodyY = -0.05 + b * 0.02;
      torsoRotY = -0.32; headRotY = 0.28;
      rightArmX = -0.92; rightElbowX = -0.88; rightArmZ = -0.22;
      leftArmX = -0.84; leftElbowX = -1.25; leftArmZ = 0.25;
      leftLegX = -0.32; rightLegX = 0.28; leftKneeX = 0.36; rightKneeX = 0.28;
    } else if (rig.seed % 3 === 1 && w === 'none') {
      // Brazos cruzados, confiado
      torsoRotX = -0.08; headRotX = -0.06;
      leftArmX = -0.55; rightArmX = -0.62; leftElbowX = -1.9; rightElbowX = -1.9;
      leftArmZ = -0.42; rightArmZ = 0.42;
    } else {
      // Guardia de boxeo / artes marciales
      bodyY = -0.07 + b * 0.018;
      torsoRotY = -0.28; headRotY = 0.25;
      leftArmX = -1.05; leftElbowX = -1.55; rightArmX = -0.75; rightElbowX = -1.85;
      leftArmZ = 0.2; rightArmZ = -0.2;
      leftLegX = -0.32; rightLegX = 0.3; leftKneeX = 0.4; rightKneeX = 0.3;
    }
  } else if (f.animState === 'hit' && !f.launched) {
    const snap = Math.sin(animProgress * Math.PI);
    if (rig.hitCount % 3 === 1) {
      // Golpe al estómago: se dobla
      torsoRotX = 0.6 * snap; headRotX = 0.3 * snap; bodyY = -0.14 * snap;
      leftArmX = -0.7 * snap; rightArmX = -0.7 * snap; leftElbowX = -1.6; rightElbowX = -1.6;
      leftKneeX = 0.6 * snap; rightKneeX = 0.6 * snap;
    } else if (rig.hitCount % 3 === 2) {
      // Golpe a la cara: gira la cabeza y trastabilla
      headRotY = 0.95 * snap; headRotX = -0.4 * snap; torsoRotY = 0.55 * snap; torsoRotX = -0.3 * snap;
      leftArmZ = 0.85 * snap; rightArmZ = -0.45 * snap; rightLegX = 0.5 * snap; rightKneeX = 0.4 * snap;
    }
  } else if (f.animState === 'victory' && !f.isFlying && !f.definition.flight?.enabled && rig.seed % 2 === 0) {
    // Celebración con salto y puño en alto
    const hop = Math.abs(Math.sin(elapsed * 4.2));
    bodyY = hop * 0.35;
    rightArmX = -3.0; rightElbowX = -0.15 - hop * 0.3; rightArmZ = -0.1;
    leftArmX = -0.4; leftElbowX = -1.7; leftArmZ = 0.45;
    headRotX = -0.25; torsoRotX = -0.1;
    leftKneeX = (1 - hop) * 0.55; rightKneeX = (1 - hop) * 0.55;
    leftLegX = -(1 - hop) * 0.28; rightLegX = -(1 - hop) * 0.28;
  }

  // Banking, leaning y volteretas aéreas dinámicas estilo Dragon Ball al salir despedido
  if (f.launched) {
    const hLaunch = Math.hypot(f.vx, f.vz);
    if (hLaunch > 11) {
      // Lanzamiento violento: giro hacia atrás arqueado con brazos/piernas fluyendo por la inercia
      const spinRate = Math.min(13.5, 4.5 + hLaunch * 0.28);
      bodyRotX = -elapsed * spinRate + (f.index % 2 === 0 ? 0.3 : -0.3);
      bodyRotZ = Math.sin(elapsed * 7.5 + f.index) * 0.52 + THREE.MathUtils.clamp(-localSide * 0.035, -0.45, 0.45);
      torsoRotX = -0.38;
      chestRotX = -0.28;
      headRotX = -0.42;
      leftArmX = -1.65 + Math.sin(elapsed * 16) * 0.35;
      rightArmX = -1.35 - Math.sin(elapsed * 16) * 0.35;
      leftArmZ = 0.72;
      rightArmZ = -0.72;
      leftElbowX = -0.45;
      rightElbowX = -0.45;
      leftLegX = -0.35 + Math.cos(elapsed * 14) * 0.3;
      rightLegX = 0.45 - Math.cos(elapsed * 14) * 0.3;
      leftKneeX = 0.65;
      rightKneeX = 0.35;
      capeRotX = 1.45;
    } else {
      bodyRotX = THREE.MathUtils.clamp(-f.vy * 0.055, -1.05, 0.95);
      bodyRotZ += THREE.MathUtils.clamp(-localSide * 0.035, -0.42, 0.42);
      torsoRotX = -0.24;
      leftArmZ = 0.48;
      rightArmZ = -0.48;
      leftKneeX = 0.52;
      rightKneeX = 0.28;
      capeRotX = 1.15;
    }
  } else if (f.isFlying && f.animState !== 'ko') {
    bodyRotX += THREE.MathUtils.clamp(localFwd * 0.034, -0.26, 0.46);
    bodyRotZ += THREE.MathUtils.clamp(-localSide * 0.04, -0.4, 0.4);
    if (f.animState === 'idle' || f.animState === 'run') {
      const hover = Math.sin(elapsed * 3.8 + f.index);
      bodyY += hover * 0.055;
      leftLegX = 0.28 + hover * 0.04;
      rightLegX = 0.1 - hover * 0.04;
      leftKneeX = 0.48;
      rightKneeX = 0.24;
    }
  }

  // Acción superpuesta jerárquica: cadera -> columna -> pecho -> extremidades -> cabeza -> capa
  // (elimina la sensación tiesa de mover todas las articulaciones a la vez)
  const isExplosive =
    striking ||
    f.animState === 'dodge' ||
    f.animState === 'hit' ||
    f.animState === 'attack_cross' ||
    f.animState === 'attack_kick' ||
    f.animState === 'attack_uppercut' ||
    f.animState === 'attack_hammer' ||
    f.animState === 'attack_knee' ||
    f.animState === 'attack_axekick' ||
    f.animState === 'warp_strike';
  const kPelvis = 1 - Math.exp((isExplosive ? -24 : -15) * safeDt);
  const kTorso = 1 - Math.exp((isExplosive ? -19 : -12.5) * safeDt);
  const kChest = 1 - Math.exp((isExplosive ? -16.5 : -10.5) * safeDt);
  const kLimb = 1 - Math.exp((isExplosive ? -26 : -13) * safeDt);
  const kExtrem = 1 - Math.exp((isExplosive ? -29 : -14.5) * safeDt);
  const kHead = 1 - Math.exp((f.animState === 'hit' ? -22 : -10.5) * safeDt);
  const kBody = f.launched ? 1 - Math.exp(-20 * safeDt) : kPelvis;
  const kCape = 1 - Math.exp(-7.2 * safeDt);

  rig.bodyGroup.position.y = THREE.MathUtils.lerp(rig.bodyGroup.position.y, bodyY, kBody);
  rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(rig.bodyGroup.rotation.x, bodyRotX, kBody);
  rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(rig.bodyGroup.rotation.z, bodyRotZ, kBody);
  rig.pelvisBone.rotation.y = THREE.MathUtils.lerp(rig.pelvisBone.rotation.y, pelvisRotY, kPelvis);
  rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, torsoRotX, kTorso);
  rig.torso.rotation.y = THREE.MathUtils.lerp(rig.torso.rotation.y, torsoRotY, kTorso);
  rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, torsoRotZ, kTorso);
  rig.chestBone.rotation.x = THREE.MathUtils.lerp(rig.chestBone.rotation.x, chestRotX, kChest);
  rig.chestBone.rotation.y = THREE.MathUtils.lerp(rig.chestBone.rotation.y, chestRotY, kChest);
  rig.headGroup.rotation.x = THREE.MathUtils.lerp(rig.headGroup.rotation.x, headRotX, kHead);
  rig.headGroup.rotation.y = THREE.MathUtils.lerp(rig.headGroup.rotation.y, headRotY, kHead);
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, leftArmX, kLimb);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, rightArmX, kLimb);
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, leftArmZ, kLimb);
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, rightArmZ, kLimb);
  rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, leftElbowX, kExtrem);
  rig.rightElbow.rotation.x = THREE.MathUtils.lerp(rig.rightElbow.rotation.x, rightElbowX, kExtrem);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, leftLegX, kLimb);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, rightLegX, kLimb);
  rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, leftKneeX, kExtrem);
  rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, rightKneeX, kExtrem);
  rig.leftAnkle.rotation.x = THREE.MathUtils.lerp(rig.leftAnkle.rotation.x, leftAnkleX, kExtrem);
  rig.rightAnkle.rotation.x = THREE.MathUtils.lerp(rig.rightAnkle.rotation.x, rightAnkleX, kExtrem);
  if (rig.cape) {
    rig.cape.rotation.x = THREE.MathUtils.lerp(rig.cape.rotation.x, capeRotX, kCape);
    rig.cape.rotation.z = THREE.MathUtils.lerp(
      rig.cape.rotation.z,
      Math.sin(elapsed * (3.5 + speed * 0.45)) * (0.04 + Math.min(0.16, speed * 0.013)) - torsoRotY * 0.22,
      kCape
    );
  }
}
