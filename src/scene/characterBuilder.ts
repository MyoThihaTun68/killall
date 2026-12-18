import * as THREE from 'three';
import { CharacterMaterialLibrary, createStyledMesh } from './materials';
import { ProceduralTextureSet } from './textures';

export interface CapeSegment {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
}

export interface SoulOrb {
  group: THREE.Group;
  angleOffset: number;
  radius: number;
  baseY: number;
  speed: number;
  bobSpeed: number;
}

export interface DreadguardRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  shieldGroup: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightWrist: THREE.Group;
  swordGroup: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  capeCloth: CapeSegment;
  tabardPivot: THREE.Group;
  soulOrbs: SoulOrb[];
  swordTrail: THREE.Mesh;
  swordTrailMat: THREE.MeshBasicMaterial;
  shieldBarrier: THREE.Mesh;
  shieldBarrierMat: THREE.ShaderMaterial;
  burstShockwave: THREE.Mesh;
  burstShockwaveMat: THREE.MeshBasicMaterial;
  burstPillar: THREE.Mesh;
  burstPillarMat: THREE.ShaderMaterial;
  flameMeshes: THREE.Mesh[];
  dispose: () => void;
}

function createExtrudedHeaterShield(width: number, height: number, depth: number, bevel: number): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const shape = new THREE.Shape();
  // Classic curved-top heater shield silhouette matching reference
  shape.moveTo(-hw, hh * 0.85);
  shape.quadraticCurveTo(0, hh * 1.08, hw, hh * 0.85);
  shape.lineTo(hw * 0.96, -hh * 0.05);
  shape.quadraticCurveTo(hw * 0.8, -hh * 0.72, 0, -hh);
  shape.quadraticCurveTo(-hw * 0.8, -hh * 0.72, -hw * 0.96, -hh * 0.05);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  // Normalize UVs to [0,1] for clean wood plank texture mapping
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const sizeX = bb.max.x - bb.min.x || 1;
  const sizeY = bb.max.y - bb.min.y || 1;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - bb.min.x) / sizeX;
    const v = (pos.getY(i) - bb.min.y) / sizeY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

function createSkullEmblemGroup(lib: CharacterMaterialLibrary, geometries: THREE.BufferGeometry[]): THREE.Group {
  const group = new THREE.Group();

  // Cranium dome
  const craniumGeo = new THREE.SphereGeometry(0.145, 20, 16);
  craniumGeo.scale(0.95, 1.0, 0.42);
  geometries.push(craniumGeo);
  const cranium = createStyledMesh(craniumGeo, lib.bone, lib, { outline: true, castShadow: false });
  cranium.position.set(0, 0.04, 0.02);
  group.add(cranium);

  // Cheekbones & upper jaw
  const jawGeo = new THREE.BoxGeometry(0.16, 0.11, 0.08);
  geometries.push(jawGeo);
  const jaw = createStyledMesh(jawGeo, lib.bone, lib, { outline: true, castShadow: false });
  jaw.position.set(0, -0.085, 0.02);
  group.add(jaw);

  // Notched teeth dividers (3 dark vertical notches at bottom of skull)
  const notchGeo = new THREE.BoxGeometry(0.018, 0.048, 0.035);
  geometries.push(notchGeo);
  [-0.042, 0, 0.042].forEach((nx) => {
    const notch = new THREE.Mesh(notchGeo, lib.visorVoid);
    notch.position.set(nx, -0.125, 0.055);
    group.add(notch);
  });

  // Recessed dark eye sockets
  const socketGeo = new THREE.SphereGeometry(0.04, 12, 10);
  socketGeo.scale(1.0, 0.85, 0.45);
  geometries.push(socketGeo);
  [-0.055, 0.055].forEach((ex) => {
    const eye = new THREE.Mesh(socketGeo, lib.visorVoid);
    eye.position.set(ex, 0.01, 0.072);
    group.add(eye);
  });

  // Nasal cavity triangle
  const noseGeo = new THREE.ConeGeometry(0.022, 0.046, 3);
  geometries.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, lib.visorVoid);
  nose.position.set(0, -0.045, 0.074);
  group.add(nose);

  return group;
}

function createCrossedFlameWisp(
  width: number,
  height: number,
  mat: THREE.ShaderMaterial,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const g = new THREE.Group();
  const planeGeo = new THREE.PlaneGeometry(width, height, 6, 12);
  // Pivot at bottom-center so flames grow upward from armor cracks & visor
  planeGeo.translate(0, height / 2, 0);
  geometries.push(planeGeo);

  const p1 = new THREE.Mesh(planeGeo, mat);
  const p2 = new THREE.Mesh(planeGeo, mat);
  p2.rotation.y = Math.PI / 2;
  const p3 = new THREE.Mesh(planeGeo, mat);
  p3.rotation.y = Math.PI / 4;

  g.add(p1, p2, p3);
  return g;
}

function createSkeletalBoneSegment(
  length: number,
  radius: number,
  lib: CharacterMaterialLibrary,
  geometries: THREE.BufferGeometry[],
): THREE.Group {
  const boneGroup = new THREE.Group();
  const shaftGeo = new THREE.CylinderGeometry(radius * 0.82, radius * 0.88, length, 10);
  geometries.push(shaftGeo);
  const shaft = createStyledMesh(shaftGeo, lib.bone, lib);
  shaft.position.y = -length / 2;
  boneGroup.add(shaft);

  const knobGeo = new THREE.SphereGeometry(radius * 1.25, 10, 8);
  geometries.push(knobGeo);
  // Twin condyle knobs at top and bottom of bone
  [-radius * 0.45, radius * 0.45].forEach((ox) => {
    const topKnob = createStyledMesh(knobGeo, lib.bone, lib);
    topKnob.position.set(ox, -0.02, 0);
    boneGroup.add(topKnob);

    const botKnob = createStyledMesh(knobGeo, lib.bone, lib);
    botKnob.position.set(ox, -length + 0.02, 0);
    boneGroup.add(botKnob);
  });

  return boneGroup;
}

function createTatteredCapeGeometry(): THREE.BufferGeometry {
  // Multi-segmented draped plane with jagged tattered bottom hem matching reference cape
  const segX = 14;
  const segY = 18;
  const width = 0.92;
  const height = 1.48;
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  // Pivot at top collar
  geo.translate(0, -height / 2, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(-y / height, 0, 1); // 0 at shoulders, 1 at hem
    const nx = x / (width / 2); // -1 to 1

    // Flare wider as cape drapes down
    x *= 0.68 + t * 0.72;
    // Slight natural curve wrapping around shoulders and trailing backward
    z -= Math.pow(t, 1.3) * 0.32 + Math.cos(nx * Math.PI * 0.5) * 0.08 * (1 - t * 0.5);
    // Subtle vertical pleat folds
    z += Math.sin(nx * Math.PI * 3.0) * 0.035 * t;

    // Jagged tattered silhouette near the bottom edge
    if (t > 0.78) {
      const jag = Math.sin(nx * 14.5 + 0.8) * 0.085 + Math.cos(nx * 23.0) * 0.045;
      const edgeWeight = (t - 0.78) / 0.22;
      y += jag * edgeWeight;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function buildDreadguardCharacter(
  lib: CharacterMaterialLibrary,
  textures: ProceduralTextureSet,
): DreadguardRig {
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const flameMeshes: THREE.Mesh[] = [];

  const root = new THREE.Group();
  root.name = 'DreadguardRevenant';

  // Pelvis sits at y = 0.98 so legs reach cleanly to y = 0.0
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.98, 0);
  root.add(pelvis);

  // --- WAIST BELT & PELVIS CORE ---
  const pelvisGeo = new THREE.CylinderGeometry(0.24, 0.22, 0.22, 16);
  geometries.push(pelvisGeo);
  const pelvisMesh = createStyledMesh(pelvisGeo, lib.steelDark, lib);
  pelvis.add(pelvisMesh);

  const beltGeo = new THREE.CylinderGeometry(0.265, 0.265, 0.085, 18);
  geometries.push(beltGeo);
  const belt = createStyledMesh(beltGeo, lib.steel, lib);
  belt.position.y = 0.07;
  pelvis.add(belt);

  const buckleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.06);
  geometries.push(buckleGeo);
  const buckle = createStyledMesh(buckleGeo, lib.steel, lib);
  buckle.position.set(0, 0.07, 0.255);
  pelvis.add(buckle);

  // Armored hip tassets (left & right overlapping plates)
  const tassetShape = new THREE.Shape();
  tassetShape.moveTo(-0.14, 0.16);
  tassetShape.lineTo(0.14, 0.16);
  tassetShape.lineTo(0.17, -0.18);
  tassetShape.lineTo(0.0, -0.24);
  tassetShape.lineTo(-0.17, -0.18);
  tassetShape.closePath();
  const tassetGeo = new THREE.ExtrudeGeometry(tassetShape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  tassetGeo.center();
  geometries.push(tassetGeo);

  [-1, 1].forEach((side) => {
    const tasset = createStyledMesh(tassetGeo, lib.steel, lib);
    tasset.position.set(side * 0.23, -0.14, 0.08);
    tasset.rotation.y = side * 0.82;
    tasset.rotation.z = side * 0.14;
    pelvis.add(tasset);
  });

  // Royal-plum front tabard hanging between tassets (with subtle soul glow accent)
  const tabardPivot = new THREE.Group();
  tabardPivot.position.set(0, 0.02, 0.245);
  pelvis.add(tabardPivot);

  const tabardGeo = new THREE.PlaneGeometry(0.28, 0.56, 4, 8);
  tabardGeo.translate(0, -0.28, 0);
  const tPos = tabardGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const ty = -tPos.getY(i) / 0.56;
    const tx = tPos.getX(i);
    tPos.setX(i, tx * (0.85 + ty * 0.35));
    tPos.setZ(i, Math.sin(ty * Math.PI) * 0.04);
    if (ty > 0.82) {
      tPos.setY(i, tPos.getY(i) + Math.sin(tx * 28) * 0.035);
    }
  }
  tabardGeo.computeVertexNormals();
  geometries.push(tabardGeo);
  const tabardMesh = createStyledMesh(tabardGeo, lib.clothAccent, lib, { outline: true });
  tabardPivot.add(tabardMesh);

  // Subtle violet spirit flame wisp near lower tabard (matching reference)
  const tabardWisp = createCrossedFlameWisp(0.16, 0.28, lib.soulFlame, geometries);
  tabardWisp.position.set(0.06, -0.46, 0.04);
  tabardPivot.add(tabardWisp);
  tabardWisp.children.forEach((c) => flameMeshes.push(c as THREE.Mesh));

  // --- TORSO & CRACKED BREASTPLATE ---
  const torso = new THREE.Group();
  torso.position.set(0, 0.12, 0);
  pelvis.add(torso);

  // Sculpted armored cuirass using Lathe/Cylinder deformation with heroic V-taper
  const cuirassGeo = new THREE.CylinderGeometry(0.32, 0.23, 0.58, 20, 6);
  const cPos = cuirassGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    // Broaden chest laterally, sculpt angled breastplate ridge in front (+Z)
    const chestFactor = THREE.MathUtils.smoothstep(y, -0.25, 0.18);
    const frontRidge = z > 0 ? Math.max(0, 1 - Math.abs(x) * 3.5) * 0.055 * (0.4 + chestFactor * 0.6) : 0;
    cPos.setXYZ(i, x * 1.12, y, z * 0.84 + frontRidge);
  }
  cuirassGeo.computeVertexNormals();
  geometries.push(cuirassGeo);
  const cuirassMesh = createStyledMesh(cuirassGeo, lib.cuirass, lib);
  cuirassMesh.position.y = 0.29;
  torso.add(cuirassMesh);

  // 3D glowing violet crystal rifts protruding slightly from the 2 chest cracks for crisp HDR bloom!
  const riftGeo = new THREE.OctahedronGeometry(0.042, 0);
  riftGeo.scale(1.3, 0.65, 0.35);
  geometries.push(riftGeo);

  const rift1 = new THREE.Mesh(riftGeo, lib.soulEmissive);
  rift1.position.set(-0.085, 0.22, 0.255);
  rift1.rotation.z = 0.55;
  torso.add(rift1);

  const rift2 = new THREE.Mesh(riftGeo, lib.soulEmissive);
  rift2.position.set(0.115, 0.36, 0.26);
  rift2.scale.setScalar(0.75);
  rift2.rotation.z = -0.4;
  torso.add(rift2);

  // Thick royal-plum neck scarf / cowl wrapped around the collar (matching reference!)
  const scarfMainGeo = new THREE.TorusGeometry(0.245, 0.088, 12, 24);
  geometries.push(scarfMainGeo);
  const scarfMain = createStyledMesh(scarfMainGeo, lib.cloth, lib);
  scarfMain.rotation.x = Math.PI / 2 + 0.12;
  scarfMain.scale.set(1.12, 1.0, 0.92);
  scarfMain.position.set(0, 0.58, 0.01);
  torso.add(scarfMain);

  const scarfFoldGeo = new THREE.TorusGeometry(0.22, 0.062, 10, 22);
  geometries.push(scarfFoldGeo);
  const scarfFold = createStyledMesh(scarfFoldGeo, lib.clothAccent, lib);
  scarfFold.rotation.x = Math.PI / 2 - 0.14;
  scarfFold.position.set(0, 0.635, 0.02);
  torso.add(scarfFold);

  // --- TATTERED ROYAL-PLUM CAPE (BACK) ---
  const capeGeo = createTatteredCapeGeometry();
  geometries.push(capeGeo);
  const capeBasePositions = new Float32Array(capeGeo.attributes.position.array);
  const capeMesh = createStyledMesh(capeGeo, lib.cloth, lib, { outline: true });
  capeMesh.position.set(-0.04, 0.59, -0.22);
  torso.add(capeMesh);
  const capeCloth: CapeSegment = { mesh: capeMesh, basePositions: capeBasePositions };

  // --- HEAD & ICONIC CRUSADER GREAT HELM ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.66, 0.01);
  torso.add(headGroup);

  // Dark inner void core so T-visor slit looks deeply hollow
  const innerCoreGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.44, 20);
  geometries.push(innerCoreGeo);
  const innerCore = new THREE.Mesh(innerCoreGeo, lib.visorVoid);
  innerCore.position.y = 0.25;
  headGroup.add(innerCore);

  // Main cylindrical flat-top Great Helm shell (slightly narrower at chin, crisp top rim)
  const helmGeo = new THREE.CylinderGeometry(0.228, 0.222, 0.47, 24, 1, false);
  geometries.push(helmGeo);
  const helmMesh = createStyledMesh(helmGeo, lib.steel, lib);
  helmMesh.position.y = 0.26;
  headGroup.add(helmMesh);

  // Crown rim band & beveled top cap ring
  const crownRimGeo = new THREE.TorusGeometry(0.227, 0.02, 10, 24);
  geometries.push(crownRimGeo);
  const crownRim = createStyledMesh(crownRimGeo, lib.steelDark, lib);
  crownRim.rotation.x = Math.PI / 2;
  crownRim.position.y = 0.485;
  headGroup.add(crownRim);

  // Lower helm rim collar
  const chinRim = createStyledMesh(crownRimGeo, lib.steelDark, lib);
  chinRim.rotation.x = Math.PI / 2;
  chinRim.position.y = 0.04;
  headGroup.add(chinRim);

  // Brow plate band above visor
  const browBandGeo = new THREE.CylinderGeometry(0.238, 0.236, 0.06, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
  geometries.push(browBandGeo);
  const browBand = createStyledMesh(browBandGeo, lib.steel, lib);
  browBand.position.y = 0.33;
  headGroup.add(browBand);

  // Iconic T-Visor Slit (Horizontal eye visor + vertical central breathing slit)
  const eyeSlitGeo = new THREE.BoxGeometry(0.32, 0.068, 0.08);
  geometries.push(eyeSlitGeo);
  const eyeSlit = new THREE.Mesh(eyeSlitGeo, lib.visorVoid);
  eyeSlit.position.set(0, 0.265, 0.205);
  headGroup.add(eyeSlit);

  const vertSlitGeo = new THREE.BoxGeometry(0.056, 0.24, 0.085);
  geometries.push(vertSlitGeo);
  const vertSlit = new THREE.Mesh(vertSlitGeo, lib.visorVoid);
  vertSlit.position.set(0, 0.145, 0.205);
  headGroup.add(vertSlit);

  // Vertical metallic faceplate nose-bridge strips framing the vertical slit
  const ridgeGeo = new THREE.BoxGeometry(0.022, 0.24, 0.03);
  geometries.push(ridgeGeo);
  [-0.042, 0.042].forEach((rx) => {
    const ridge = createStyledMesh(ridgeGeo, lib.steel, lib, { outline: false });
    ridge.position.set(rx, 0.145, 0.228);
    headGroup.add(ridge);
  });

  // Lower cheek breathing perforations (matching the dots on the reference helmet!)
  const ventGeo = new THREE.BoxGeometry(0.016, 0.024, 0.024);
  geometries.push(ventGeo);
  [-1, 1].forEach((side) => {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 2; col++) {
        const angle = side * (0.34 + col * 0.2);
        const vent = new THREE.Mesh(ventGeo, lib.visorVoid);
        vent.position.set(Math.sin(angle) * 0.224, 0.18 - row * 0.042, Math.cos(angle) * 0.224);
        vent.rotation.y = angle;
        headGroup.add(vent);
      }
    }
  });

  // Glowing violet anime eyes peering out of the dark T-visor
  const eyeGlowGeo = new THREE.SphereGeometry(0.032, 12, 10);
  eyeGlowGeo.scale(1.45, 0.58, 0.6);
  geometries.push(eyeGlowGeo);
  [-0.088, 0.088].forEach((ex) => {
    const eyeGlow = new THREE.Mesh(eyeGlowGeo, lib.soulEmissive);
    eyeGlow.position.set(ex, 0.265, 0.225);
    eyeGlow.rotation.z = ex < 0 ? -0.18 : 0.18;
    headGroup.add(eyeGlow);
  });

  // Iconic curling violet flame wisps rising directly from the visor eye corners!
  [-1, 1].forEach((side) => {
    const eyeFlame = createCrossedFlameWisp(0.14, 0.34, lib.soulFlame, geometries);
    eyeFlame.position.set(side * 0.115, 0.25, 0.235);
    eyeFlame.rotation.z = -side * 0.26;
    headGroup.add(eyeFlame);
    eyeFlame.children.forEach((c) => flameMeshes.push(c as THREE.Mesh));
  });

  // --- RIGHT ARM (-X): PAULDRON + ICONIC EXPOSED SKELETAL ARM + VAMBRACE + BROADSWORD ---
  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-0.39, 0.52, 0.0);
  torso.add(rightShoulder);

  // Layered Dome Steel Pauldron
  const pauldronGeo = new THREE.SphereGeometry(0.215, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62);
  geometries.push(pauldronGeo);
  const rightPauldron = createStyledMesh(pauldronGeo, lib.steel, lib);
  rightPauldron.rotation.z = 0.28;
  rightPauldron.position.set(-0.02, 0.02, 0);
  rightShoulder.add(rightPauldron);

  // Lower pauldron trim ring
  const pauldronTrimGeo = new THREE.TorusGeometry(0.195, 0.022, 8, 20);
  geometries.push(pauldronTrimGeo);
  const rightPauldronTrim = createStyledMesh(pauldronTrimGeo, lib.steelDark, lib);
  rightPauldronTrim.rotation.x = Math.PI / 2;
  rightPauldronTrim.rotation.y = -0.28;
  rightPauldronTrim.position.set(-0.04, -0.05, 0);
  rightShoulder.add(rightPauldronTrim);

  // Glowing crack + rising violet spectral flame on Right Pauldron!
  const rightCrack = new THREE.Mesh(riftGeo, lib.soulEmissive);
  rightCrack.position.set(-0.08, 0.16, 0.09);
  rightCrack.scale.setScalar(0.85);
  rightShoulder.add(rightCrack);

  const rightShoulderFlame = createCrossedFlameWisp(0.24, 0.56, lib.soulFlame, geometries);
  rightShoulderFlame.position.set(-0.1, 0.15, 0.06);
  rightShoulderFlame.rotation.z = 0.18;
  rightShoulder.add(rightShoulderFlame);
  rightShoulderFlame.children.forEach((c) => flameMeshes.push(c as THREE.Mesh));

  // Exposed Ivory Skeletal Humerus (upper arm bone)
  const humerus = createSkeletalBoneSegment(0.32, 0.042, lib, geometries);
  humerus.position.set(-0.04, -0.04, 0);
  rightShoulder.add(humerus);

  // Right Elbow Pivot
  const rightElbow = new THREE.Group();
  rightElbow.position.set(-0.04, -0.36, 0);
  rightShoulder.add(rightElbow);

  // Twin forearm bones (radius & ulna) visible above the steel vambrace
  const radiusBone = createSkeletalBoneSegment(0.24, 0.026, lib, geometries);
  radiusBone.position.set(-0.022, 0, 0.012);
  rightElbow.add(radiusBone);

  const ulnaBone = createSkeletalBoneSegment(0.24, 0.024, lib, geometries);
  ulnaBone.position.set(0.022, 0, -0.012);
  rightElbow.add(ulnaBone);

  // Steel Vambrace / Gauntlet Cuff around lower forearm (matching reference!)
  const vambraceGeo = new THREE.CylinderGeometry(0.092, 0.078, 0.21, 14);
  geometries.push(vambraceGeo);
  const vambrace = createStyledMesh(vambraceGeo, lib.steel, lib);
  vambrace.position.set(0, -0.22, 0);
  rightElbow.add(vambrace);

  // Right Wrist & Bony Skeletal Hand gripping sword
  const rightWrist = new THREE.Group();
  rightWrist.position.set(0, -0.35, 0.02);
  rightElbow.add(rightWrist);

  const palmGeo = new THREE.BoxGeometry(0.09, 0.095, 0.065);
  geometries.push(palmGeo);
  const palm = createStyledMesh(palmGeo, lib.bone, lib);
  rightWrist.add(palm);

  // Articulated bony fingers wrapped around hilt
  const fingerGeo = new THREE.CapsuleGeometry(0.014, 0.055, 4, 8);
  geometries.push(fingerGeo);
  [-0.032, -0.01, 0.012, 0.034].forEach((fz) => {
    const finger = createStyledMesh(fingerGeo, lib.bone, lib, { outline: false });
    finger.position.set(0.032, -0.035, fz);
    finger.rotation.z = 0.65;
    rightWrist.add(finger);
  });

  // --- ICONIC BROADSWORD (Purple leather grip, glowing crossguard gem, beveled steel blade) ---
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.02, -0.02, 0.04);
  // Orient sword cleanly forward-right like the reference stance
  swordGroup.rotation.set(Math.PI * 0.44, 0.0, -0.18);
  rightWrist.add(swordGroup);

  // Purple-wrapped leather hilt
  const gripGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.34, 12);
  geometries.push(gripGeo);
  const grip = createStyledMesh(gripGeo, lib.purpleGrip, lib);
  grip.position.y = -0.1;
  swordGroup.add(grip);

  // Ribbed grip wraps
  const wrapRingGeo = new THREE.TorusGeometry(0.036, 0.008, 6, 14);
  geometries.push(wrapRingGeo);
  [-0.2, -0.13, -0.06, 0.01].forEach((wy) => {
    const ring = createStyledMesh(wrapRingGeo, lib.steelDark, lib, { outline: false });
    ring.rotation.x = Math.PI / 2;
    ring.position.y = wy;
    swordGroup.add(ring);
  });

  // Heavy spherical pommel with purple gem sheen
  const pommelGeo = new THREE.OctahedronGeometry(0.065, 1);
  geometries.push(pommelGeo);
  const pommel = createStyledMesh(pommelGeo, lib.purpleGrip, lib);
  pommel.position.y = -0.3;
  swordGroup.add(pommel);

  // Forged iron crossguard
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.22, 0.032);
  guardShape.lineTo(-0.08, 0.055);
  guardShape.lineTo(0.08, 0.055);
  guardShape.lineTo(0.22, 0.032);
  guardShape.lineTo(0.24, -0.018);
  guardShape.lineTo(0.08, -0.035);
  guardShape.lineTo(-0.08, -0.035);
  guardShape.lineTo(-0.24, -0.018);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  guardGeo.center();
  geometries.push(guardGeo);
  const crossguard = createStyledMesh(guardGeo, lib.steel, lib);
  crossguard.position.y = 0.095;
  swordGroup.add(crossguard);

  // Glowing purple soul gem inset in center of crossguard (matching reference!)
  const guardGemGeo = new THREE.OctahedronGeometry(0.042, 0);
  guardGemGeo.scale(0.85, 1.25, 0.95);
  geometries.push(guardGemGeo);
  const guardGem = new THREE.Mesh(guardGemGeo, lib.soulEmissive);
  guardGem.position.set(0, 0.095, 0);
  swordGroup.add(guardGem);

  // Sculpted double-edged beveled broadsword blade
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.082, 0);
  bladeShape.lineTo(0.082, 0);
  bladeShape.lineTo(0.064, 1.06);
  bladeShape.lineTo(0, 1.28);
  bladeShape.lineTo(-0.064, 1.06);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.01);
  // Map UVs cleanly along width/length for blade fuller sheen
  bladeGeo.computeBoundingBox();
  const bbb = bladeGeo.boundingBox!;
  const bPos = bladeGeo.attributes.position;
  const bUv = bladeGeo.attributes.uv;
  for (let i = 0; i < bPos.count; i++) {
    bUv.setXY(
      i,
      (bPos.getX(i) - bbb.min.x) / (bbb.max.x - bbb.min.x || 1),
      (bPos.getY(i) - bbb.min.y) / (bbb.max.y - bbb.min.y || 1),
    );
  }
  bUv.needsUpdate = true;
  geometries.push(bladeGeo);

  const bladeMesh = createStyledMesh(bladeGeo, lib.blade, lib);
  bladeMesh.position.y = 0.13;
  swordGroup.add(bladeMesh);

  // Dynamic Anime Sword Slash Crescent Trail (activated during Slash Combo)
  const trailGeo = new THREE.RingGeometry(0.88, 1.72, 32, 1, -Math.PI * 0.45, Math.PI * 1.15);
  geometries.push(trailGeo);
  const swordTrailMat = new THREE.MeshBasicMaterial({
    color: '#e879f9',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  localMaterials.push(swordTrailMat);
  const swordTrail = new THREE.Mesh(trailGeo, swordTrailMat);
  swordTrail.position.set(0, 1.32, 0.25);
  swordTrail.rotation.x = Math.PI / 2 - 0.25;
  root.add(swordTrail);

  // --- LEFT ARM (+X): PAULDRON + ARMORED ARM + ICONIC SKULL HEATER SHIELD ---
  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(0.39, 0.52, 0.0);
  torso.add(leftShoulder);

  const leftPauldron = createStyledMesh(pauldronGeo, lib.steel, lib);
  leftPauldron.rotation.z = -0.28;
  leftPauldron.position.set(0.02, 0.02, 0);
  leftShoulder.add(leftPauldron);

  const leftPauldronTrim = createStyledMesh(pauldronTrimGeo, lib.steelDark, lib);
  leftPauldronTrim.rotation.x = Math.PI / 2;
  leftPauldronTrim.rotation.y = 0.28;
  leftPauldronTrim.position.set(0.04, -0.05, 0);
  leftShoulder.add(leftPauldronTrim);

  // Glowing crack + rising violet spectral flame on Left Pauldron!
  const leftCrack = new THREE.Mesh(riftGeo, lib.soulEmissive);
  leftCrack.position.set(0.08, 0.16, 0.09);
  leftCrack.scale.setScalar(0.8);
  leftShoulder.add(leftCrack);

  const leftShoulderFlame = createCrossedFlameWisp(0.22, 0.52, lib.soulFlame, geometries);
  leftShoulderFlame.position.set(0.1, 0.15, 0.05);
  leftShoulderFlame.rotation.z = -0.2;
  leftShoulder.add(leftShoulderFlame);
  leftShoulderFlame.children.forEach((c) => flameMeshes.push(c as THREE.Mesh));

  // Left Upper Arm (armored)
  const upperArmGeo = new THREE.CylinderGeometry(0.088, 0.075, 0.32, 12);
  geometries.push(upperArmGeo);
  const leftUpperArm = createStyledMesh(upperArmGeo, lib.steelDark, lib);
  leftUpperArm.position.set(0.04, -0.18, 0);
  leftShoulder.add(leftUpperArm);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0.04, -0.35, 0);
  leftShoulder.add(leftElbow);

  const leftForearm = createStyledMesh(vambraceGeo, lib.steel, lib);
  leftForearm.position.set(0, -0.14, 0.04);
  leftForearm.rotation.x = -0.35;
  leftElbow.add(leftForearm);

  // --- ICONIC WOODEN HEATER SHIELD WITH STEEL RIM & 3D SKULL EMBLEM ---
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0.14, -0.16, 0.22);
  shieldGroup.rotation.set(0.08, 0.42, -0.06);
  leftElbow.add(shieldGroup);

  // Outer forged steel heater rim
  const shieldRimGeo = createExtrudedHeaterShield(0.76, 1.04, 0.048, 0.022);
  geometries.push(shieldRimGeo);
  const shieldRim = createStyledMesh(shieldRimGeo, lib.steel, lib);
  shieldGroup.add(shieldRim);

  // Inner weathered oak wooden plank body (slightly proud on front face)
  const shieldWoodGeo = createExtrudedHeaterShield(0.64, 0.91, 0.056, 0.01);
  geometries.push(shieldWoodGeo);
  const shieldWood = createStyledMesh(shieldWoodGeo, lib.wood, lib, { outline: false });
  shieldWood.position.z = 0.012;
  shieldGroup.add(shieldWood);

  // Corner iron rivets around steel rim
  const rivetGeo = new THREE.SphereGeometry(0.018, 8, 6);
  geometries.push(rivetGeo);
  [
    [-0.31, 0.39],
    [0, 0.45],
    [0.31, 0.39],
    [-0.33, 0.02],
    [0.33, 0.02],
    [-0.22, -0.28],
    [0.22, -0.28],
    [0, -0.45],
  ].forEach(([rx, ry]) => {
    const rivet = createStyledMesh(rivetGeo, lib.steelDark, lib, { outline: false, castShadow: false });
    rivet.position.set(rx, ry, 0.042);
    shieldGroup.add(rivet);
  });

  // Sculpted 3D Ivory Skull Emblem centered on the shield!
  const skullEmblem = createSkullEmblemGroup(lib, geometries);
  skullEmblem.position.set(0, 0.04, 0.046);
  shieldGroup.add(skullEmblem);

  // Arcane Hex Shield Barrier (activated during Shield Guard animation)
  const barrierGeo = new THREE.CylinderGeometry(0.92, 0.92, 0.04, 6);
  barrierGeo.rotateX(Math.PI / 2);
  geometries.push(barrierGeo);
  const shieldBarrierMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: lib.flameUniforms.uTime,
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float dist = length(p);
        float edge = smoothstep(0.55, 0.98, dist);
        float pulse = 0.7 + 0.3 * sin(uTime * 6.0 - dist * 8.0);
        float rings = smoothstep(0.04, 0.0, abs(fract(dist * 3.0 - uTime * 0.6) - 0.5));
        vec3 col = mix(vec3(0.58, 0.22, 0.92), vec3(0.95, 0.72, 1.0), edge + rings * 0.6);
        float alpha = (0.14 + edge * 0.48 + rings * 0.2) * pulse * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 0.95, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  localMaterials.push(shieldBarrierMat);
  const shieldBarrier = new THREE.Mesh(barrierGeo, shieldBarrierMat);
  shieldBarrier.position.set(0, 0.02, 0.24);
  shieldGroup.add(shieldBarrier);

  // --- ARMORED LEGS, KNEE POLEYNS, GREAVES & SABATONS (GROUNDED AT Y = 0) ---
  const thighGeo = new THREE.CylinderGeometry(0.115, 0.098, 0.42, 14);
  const kneeGeo = new THREE.SphereGeometry(0.112, 14, 12);
  const greaveGeo = new THREE.CylinderGeometry(0.105, 0.088, 0.44, 14);
  const footGeo = new THREE.BoxGeometry(0.165, 0.11, 0.29);
  const toeCapGeo = new THREE.SphereGeometry(0.085, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geometries.push(thighGeo, kneeGeo, greaveGeo, footGeo, toeCapGeo);

  const buildLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.165, -0.08, 0);
    pelvis.add(hip);

    const thigh = createStyledMesh(thighGeo, lib.steelDark, lib);
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    hip.add(knee);

    // Sculpted knee poleyn guard
    const kneeGuard = createStyledMesh(kneeGeo, lib.steel, lib);
    kneeGuard.scale.set(1.0, 1.05, 1.15);
    kneeGuard.position.set(0, 0, 0.03);
    knee.add(kneeGuard);

    // Greave shin armor
    const greave = createStyledMesh(greaveGeo, lib.steel, lib);
    greave.position.y = -0.22;
    knee.add(greave);

    // Armored Sabaton Boot resting cleanly at local y = -0.48 (world y = 0.98 - 0.08 - 0.42 - 0.48 = 0.0)
    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.425, 0.045);
    knee.add(footGroup);

    const bootBase = createStyledMesh(footGeo, lib.steelDark, lib);
    footGroup.add(bootBase);

    const toeCap = createStyledMesh(toeCapGeo, lib.steel, lib);
    toeCap.scale.set(0.95, 0.78, 1.25);
    toeCap.position.set(0, -0.02, 0.11);
    footGroup.add(toeCap);

    return { hip, knee };
  };

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // --- 4 FLOATING VIOLET-WHITE SOUL ORBS (Matching Reference Sprite!) ---
  const orbCoreGeo = new THREE.SphereGeometry(0.052, 12, 12);
  geometries.push(orbCoreGeo);
  const orbHaloMat = new THREE.SpriteMaterial({
    map: textures.glowSprite,
    color: '#c084fc',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  localMaterials.push(orbHaloMat);

  const soulOrbs: SoulOrb[] = [];
  const orbSpecs = [
    { angleOffset: 0.45, radius: 1.02, baseY: 1.58, speed: 0.55, bobSpeed: 2.1 },
    { angleOffset: 2.15, radius: 1.15, baseY: 0.92, speed: 0.42, bobSpeed: 2.6 },
    { angleOffset: 3.9, radius: 0.96, baseY: 1.28, speed: 0.62, bobSpeed: 1.9 },
    { angleOffset: 5.3, radius: 1.08, baseY: 0.62, speed: 0.48, bobSpeed: 2.4 },
  ];

  for (const spec of orbSpecs) {
    const orbGroup = new THREE.Group();
    const core = new THREE.Mesh(orbCoreGeo, lib.soulOrbCore);
    const halo = new THREE.Sprite(orbHaloMat);
    halo.scale.set(0.24, 0.24, 1);
    orbGroup.add(core, halo);
    root.add(orbGroup);
    soulOrbs.push({ group: orbGroup, ...spec });
  }

  // --- SOUL BURST ULTIMATE FX (Shockwave ring + Rising Arcane Pillar) ---
  const shockGeo = new THREE.RingGeometry(0.65, 1.05, 48);
  shockGeo.rotateX(-Math.PI / 2);
  geometries.push(shockGeo);
  const burstShockwaveMat = new THREE.MeshBasicMaterial({
    color: '#f0abfc',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  localMaterials.push(burstShockwaveMat);
  const burstShockwave = new THREE.Mesh(shockGeo, burstShockwaveMat);
  burstShockwave.position.y = 0.04;
  root.add(burstShockwave);

  const pillarGeo = new THREE.CylinderGeometry(1.15, 0.72, 3.6, 28, 1, true);
  pillarGeo.translate(0, 1.8, 0);
  geometries.push(pillarGeo);
  const burstPillarMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: lib.flameUniforms.uTime,
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float streak1 = sin(vUv.x * 37.699 + uTime * 5.0) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 62.831 - uTime * 7.2 + vUv.y * 5.0) * 0.5 + 0.5;
        float bands = pow(streak1 * 0.6 + streak2 * 0.4, 2.0);
        float fadeY = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        vec3 col = mix(vec3(0.55, 0.16, 0.92), vec3(0.98, 0.85, 1.0), bands);
        float alpha = bands * fadeY * uOpacity * 0.62;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.05, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  localMaterials.push(burstPillarMat);
  const burstPillar = new THREE.Mesh(pillarGeo, burstPillarMat);
  burstPillar.position.y = 0.02;
  root.add(burstPillar);

  return {
    root,
    pelvis,
    torso,
    headGroup,
    leftShoulder,
    leftElbow,
    shieldGroup,
    rightShoulder,
    rightElbow,
    rightWrist,
    swordGroup,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    capeCloth,
    tabardPivot,
    soulOrbs,
    swordTrail,
    swordTrailMat,
    shieldBarrier,
    shieldBarrierMat,
    burstShockwave,
    burstShockwaveMat,
    burstPillar,
    burstPillarMat,
    flameMeshes,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
