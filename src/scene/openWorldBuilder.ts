import * as THREE from 'three';
import { LightingPreset } from '../types';
import { ProceduralTextureSet } from './textures';

export interface WorldObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface HealingCrystalNode {
  group: THREE.Group;
  crystalMesh: THREE.Mesh;
  halo: THREE.Sprite;
  x: number;
  z: number;
  baseY: number;
  cooldown: number;
}

export interface OpenWorldEnvironment {
  group: THREE.Group;
  obstacles: WorldObstacle[];
  healingCrystals: HealingCrystalNode[];
  playableRadius: number;
  groundHeightAt: (x: number, z: number) => number;
  getZoneNameAt: (x: number, z: number) => string;
  applyLightingPreset: (preset: LightingPreset) => void;
  update: (elapsed: number, dt: number, playerPos: THREE.Vector3, burstBoost: number) => void;
  dispose: () => void;
}

export const PLAYABLE_RADIUS = 44;

// Deterministic smooth rolling highland heightfield (flat sanctuary at origin, natural cliff ring outside playable zone)
export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  // Flat shrine plaza around origin
  const plazaBlend = THREE.MathUtils.smoothstep(r, 7.2, 16.5);

  const hills =
    Math.sin(x * 0.085) * Math.cos(z * 0.085) * 1.35 +
    Math.sin(x * 0.17 + 1.2) * Math.sin(z * 0.14 - 0.5) * 0.55 +
    Math.cos((x + z) * 0.055) * 0.65;

  // Natural canyon rim rising outside playable perimeter
  const rim = THREE.MathUtils.smoothstep(r, 45.0, 74.0) * 11.5;
  const ridgeDetail =
    THREE.MathUtils.smoothstep(r, 43.0, 62.0) *
    (Math.sin(Math.atan2(z, x) * 9.0) * 1.9 + Math.cos(Math.atan2(z, x) * 15.0) * 0.9);

  return hills * plazaBlend + rim + ridgeDetail;
}

export function getZoneNameAt(x: number, z: number): string {
  const r = Math.hypot(x, z);
  if (r < 9.0) return 'Sunken Shrine Sanctuary';
  if (z < -14 && Math.abs(x) < 18) return 'Northern Obelisk Gate';
  if (x > 14 && Math.abs(z) < 18) return 'Amethyst Crystal Grove';
  if (z > 14 && Math.abs(x) < 18) return 'Fallen Vanguard Arch';
  if (x < -14 && Math.abs(z) < 18) return 'Twilight Watchtower';
  return 'Ashen Highland Meadows';
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildOpenWorld(textures: ProceduralTextureSet): OpenWorldEnvironment {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const obstacles: WorldObstacle[] = [];
  const healingCrystals: HealingCrystalNode[] = [];
  const rand = seededRand(42197);

  // --- CEL-SHADED ATMOSPHERIC SKY DOME ---
  const skyGeo = new THREE.SphereGeometry(125, 32, 24);
  geometries.push(skyGeo);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uZenithColor: { value: new THREE.Color('#0c0820') },
      uMidColor: { value: new THREE.Color('#23164a') },
      uHorizonColor: { value: new THREE.Color('#472a74') },
      uGlowColor: { value: new THREE.Color('#a855f7') },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGlowColor;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.2, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.28, h));
        col = mix(col, uZenithColor, smoothstep(0.24, 0.85, h));

        // Stylized horizon aurora ribbon
        float band = exp(-pow((dir.y - 0.12) * 5.2, 2.0));
        float wave = sin(atan(dir.z, dir.x) * 3.0 + uTime * 0.12) * 0.5 + 0.5;
        col += uGlowColor * band * (0.16 + wave * 0.14);

        // Stylized anime crescent moon glow
        vec3 moonDir = normalize(vec3(-0.48, 0.44, -0.75));
        float mDot = max(dot(dir, moonDir), 0.0);
        col += vec3(0.92, 0.88, 1.0) * smoothstep(0.996, 0.9985, mDot) * 0.95;
        col += uGlowColor * pow(mDot, 22.0) * 0.32;

        if (dir.y > 0.14) {
          vec2 starUv = floor(vec2(atan(dir.z, dir.x) * 44.0, dir.y * 62.0));
          float rnd = hash(starUv);
          if (rnd > 0.986) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + rnd * 90.0);
            col += vec3(0.95, 0.92, 1.0) * twinkle * smoothstep(0.14, 0.45, dir.y) * 0.85;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  materials.push(skyMaterial);
  group.add(new THREE.Mesh(skyGeo, skyMaterial));

  // --- ROLLING CEL-SHADED OPEN WORLD TERRAIN (160x160 extending beyond playable zone) ---
  const terrainGeo = new THREE.PlaneGeometry(164, 164, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const cMeadow = new THREE.Color('#3b5e63');
  const cShadow = new THREE.Color('#252f49');
  const cCliff = new THREE.Color('#28223d');
  const cTemp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const y = groundHeightAt(x, z);
    tPos.setY(i, y);

    const r = Math.hypot(x, z);
    const cliffWeight = THREE.MathUtils.smoothstep(r, 43, 58);
    const heightTint = THREE.MathUtils.clamp((y + 1.5) / 3.5, 0, 1);
    cTemp.copy(cShadow).lerp(cMeadow, heightTint).lerp(cCliff, cliffWeight);
    tColors[i * 3] = cTemp.r;
    tColors[i * 3 + 1] = cTemp.g;
    tColors[i * 3 + 2] = cTemp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();
  geometries.push(terrainGeo);

  const terrainMat = new THREE.MeshToonMaterial({
    map: textures.grassAlbedo,
    gradientMap: textures.toonGradient,
    vertexColors: true,
  });
  materials.push(terrainMat);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- SHARED CEL-SHADED STONE & RUNE MATERIALS ---
  const plazaStoneMat = new THREE.MeshToonMaterial({
    map: textures.stonePedestalAlbedo,
    gradientMap: textures.toonGradient,
    color: '#9b96ba',
  });
  const ruinStoneMat = new THREE.MeshToonMaterial({
    map: textures.stoneTileAlbedo,
    gradientMap: textures.toonGradient,
    color: '#827da3',
  });
  const ruinTrimMat = new THREE.MeshToonMaterial({
    color: '#5a527a',
    gradientMap: textures.toonGradient,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#d8b4fe',
    emissive: new THREE.Color('#a855f7'),
    emissiveIntensity: 0.45,
    roughness: 0.24,
    metalness: 0.25,
  });
  const runeStripMat = new THREE.MeshBasicMaterial({ color: '#9c78c8' });
  materials.push(plazaStoneMat, ruinStoneMat, ruinTrimMat, crystalMat, runeStripMat);

  // --- CENTRAL SUNKEN SHRINE SANCTUARY (Flush at y = 0.02 above terrain) ---
  const plazaGeo = new THREE.CylinderGeometry(6.8, 7.35, 0.22, 40);
  geometries.push(plazaGeo);
  const plaza = new THREE.Mesh(plazaGeo, plazaStoneMat);
  plaza.position.y = -0.09;
  plaza.receiveShadow = true;
  group.add(plaza);

  const plazaRimGeo = new THREE.TorusGeometry(6.85, 0.11, 10, 48);
  plazaRimGeo.rotateX(Math.PI / 2);
  geometries.push(plazaRimGeo);
  const plazaRim = new THREE.Mesh(plazaRimGeo, ruinTrimMat);
  plazaRim.position.y = 0.02;
  plazaRim.receiveShadow = true;
  group.add(plazaRim);

  // Rotating Arcane Rune Circle in sanctuary center
  const runeGeo = new THREE.PlaneGeometry(5.2, 5.2);
  runeGeo.rotateX(-Math.PI / 2);
  geometries.push(runeGeo);
  const runeMaterial = new THREE.MeshBasicMaterial({
    map: textures.runeCircleAlpha,
    color: '#c084fc',
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  materials.push(runeMaterial);
  const runeMesh = new THREE.Mesh(runeGeo, runeMaterial);
  runeMesh.position.y = 0.032;
  group.add(runeMesh);

  // 4 Carved Sanctuary Obelisks framing the central plaza (with obstacles)
  const obeliskGeo = new THREE.CylinderGeometry(0.32, 0.44, 3.2, 6);
  const obeliskCapGeo = new THREE.ConeGeometry(0.38, 0.55, 6);
  const obeliskStripGeo = new THREE.BoxGeometry(0.08, 2.2, 0.42);
  geometries.push(obeliskGeo, obeliskCapGeo, obeliskStripGeo);

  [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].forEach((ang) => {
    const ox = Math.cos(ang) * 6.9;
    const oz = Math.sin(ang) * 6.9;
    const oy = groundHeightAt(ox, oz);
    const obGroup = new THREE.Group();
    const body = new THREE.Mesh(obeliskGeo, ruinStoneMat);
    body.position.y = 1.6;
    body.castShadow = true;
    body.receiveShadow = true;
    const cap = new THREE.Mesh(obeliskCapGeo, ruinTrimMat);
    cap.position.y = 3.45;
    cap.castShadow = true;
    const strip = new THREE.Mesh(obeliskStripGeo, runeStripMat);
    strip.position.y = 1.65;
    obGroup.add(body, cap, strip);
    obGroup.position.set(ox, oy, oz);
    obGroup.rotation.y = -ang;
    group.add(obGroup);
    obstacles.push({ x: ox, z: oz, radius: 0.75 });
  });

  // --- 4 RADIATING ANCIENT FLAGSTONE ROADS (InstancedMesh following terrain height) ---
  const slabGeo = new THREE.BoxGeometry(1.5, 0.14, 1.15);
  geometries.push(slabGeo);
  const slabCoords: { x: number; z: number; rotY: number; scale: number }[] = [];
  const dirs = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 8.2; step <= 32; step += 2.35) {
      const jitter = (rand() - 0.5) * 0.65;
      const sx = dx * step + (dz !== 0 ? jitter : 0);
      const sz = dz * step + (dx !== 0 ? jitter : 0);
      slabCoords.push({
        x: sx,
        z: sz,
        rotY: Math.atan2(dx, dz) + (rand() - 0.5) * 0.28,
        scale: 0.85 + rand() * 0.35,
      });
    }
  }
  const slabInst = new THREE.InstancedMesh(slabGeo, ruinStoneMat, slabCoords.length);
  slabInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  slabCoords.forEach((s, idx) => {
    const y = groundHeightAt(s.x, s.z);
    dummy.position.set(s.x, y + 0.01, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.set(s.scale, 1, s.scale);
    dummy.updateMatrix();
    slabInst.setMatrixAt(idx, dummy.matrix);
  });
  slabInst.instanceMatrix.needsUpdate = true;
  slabInst.computeBoundingSphere();
  group.add(slabInst);

  // --- 4 OUTER LANDMARK RUIN ARCHWAYS ---
  const archColGeo = new THREE.BoxGeometry(1.05, 5.4, 1.05);
  const archLintelGeo = new THREE.BoxGeometry(5.6, 0.88, 1.25);
  geometries.push(archColGeo, archLintelGeo);

  const landmarks = [
    { x: 0, z: -26, rotY: 0 },
    { x: 26, z: 0, rotY: Math.PI / 2 },
    { x: 0, z: 26, rotY: Math.PI },
    { x: -26, z: 0, rotY: -Math.PI / 2 },
  ];
  landmarks.forEach((lm) => {
    const y = groundHeightAt(lm.x, lm.z);
    const archGroup = new THREE.Group();
    archGroup.position.set(lm.x, y - 0.2, lm.z);
    archGroup.rotation.y = lm.rotY;

    const leftCol = new THREE.Mesh(archColGeo, ruinStoneMat);
    leftCol.position.set(-2.1, 2.7, 0);
    leftCol.castShadow = true;
    leftCol.receiveShadow = true;
    const rightCol = new THREE.Mesh(archColGeo, ruinStoneMat);
    rightCol.position.set(2.1, 2.7, 0);
    rightCol.castShadow = true;
    rightCol.receiveShadow = true;
    const lintel = new THREE.Mesh(archLintelGeo, ruinTrimMat);
    lintel.position.set(0, 5.55, 0);
    lintel.castShadow = true;
    const runeBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 1.32), runeStripMat);
    runeBar.position.set(0, 5.55, 0);
    geometries.push(runeBar.geometry);

    archGroup.add(leftCol, rightCol, lintel, runeBar);
    group.add(archGroup);

    // Register column world-space obstacles
    const cos = Math.cos(lm.rotY);
    const sin = Math.sin(lm.rotY);
    [-2.1, 2.1].forEach((lx) => {
      obstacles.push({
        x: lm.x + lx * cos,
        z: lm.z - lx * sin,
        radius: 0.92,
      });
    });
  });

  // --- STYLIZED CEL-SHADED TREES (InstancedMesh trunks + 2-tier canopies with scale & color variation) ---
  const treePositions: { x: number; z: number; scale: number; rotY: number }[] = [];
  for (let attempt = 0; attempt < 240 && treePositions.length < 72; attempt++) {
    const angle = rand() * Math.PI * 2;
    const dist = 12.5 + rand() * 38;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Keep clear of the 4 cardinal flagstone paths and landmarks
    if (Math.abs(x) < 4.8 && Math.abs(z) < 34) continue;
    if (Math.abs(z) < 4.8 && Math.abs(x) < 34) continue;
    let tooClose = false;
    for (const tp of treePositions) {
      if (Math.hypot(tp.x - x, tp.z - z) < 4.0) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    treePositions.push({ x, z, scale: 0.85 + rand() * 0.35, rotY: rand() * Math.PI * 2 });
    if (dist < PLAYABLE_RADIUS + 2) {
      obstacles.push({ x, z, radius: 0.72 });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.2, 7);
  trunkGeo.translate(0, 1.1, 0);
  const canopyLowGeo = new THREE.ConeGeometry(1.55, 2.5, 7);
  canopyLowGeo.translate(0, 2.95, 0);
  const canopyHighGeo = new THREE.ConeGeometry(1.15, 2.1, 7);
  canopyHighGeo.translate(0, 4.35, 0);
  geometries.push(trunkGeo, canopyLowGeo, canopyHighGeo);

  const trunkMat = new THREE.MeshToonMaterial({ color: '#463348', gradientMap: textures.toonGradient });
  const canopyMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: textures.toonGradient });
  materials.push(trunkMat, canopyMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const canopyLowInst = new THREE.InstancedMesh(canopyLowGeo, canopyMat, treePositions.length);
  const canopyHighInst = new THREE.InstancedMesh(canopyHighGeo, canopyMat, treePositions.length);
  trunkInst.castShadow = true;
  canopyLowInst.castShadow = true;
  canopyHighInst.castShadow = true;
  canopyLowInst.receiveShadow = true;

  const paletteTrees = [
    new THREE.Color('#2d5a63'),
    new THREE.Color('#396b6d'),
    new THREE.Color('#4a3f78'),
    new THREE.Color('#5a3d7d'),
    new THREE.Color('#31516e'),
  ];

  treePositions.forEach((tp, idx) => {
    const y = groundHeightAt(tp.x, tp.z) - 0.15;
    dummy.position.set(tp.x, y, tp.z);
    dummy.rotation.set(0, tp.rotY, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    canopyLowInst.setMatrixAt(idx, dummy.matrix);
    canopyHighInst.setMatrixAt(idx, dummy.matrix);

    const col = paletteTrees[idx % paletteTrees.length];
    canopyLowInst.setColorAt(idx, col);
    canopyHighInst.setColorAt(idx, cTemp.copy(col).offsetHSL(0.015, 0.04, 0.06));
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyLowInst.instanceMatrix.needsUpdate = true;
  canopyHighInst.instanceMatrix.needsUpdate = true;
  if (canopyLowInst.instanceColor) canopyLowInst.instanceColor.needsUpdate = true;
  if (canopyHighInst.instanceColor) canopyHighInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyLowInst.computeBoundingSphere();
  canopyHighInst.computeBoundingSphere();
  group.add(trunkInst, canopyLowInst, canopyHighInst);

  // --- INSTANCED MOSSY BOULDERS & NATURAL CLIFF OUTCROPS ---
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  rockGeo.scale(1.15, 0.82, 0.95);
  geometries.push(rockGeo);
  const rockMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: textures.toonGradient });
  materials.push(rockMat);

  const rockCount = 54;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  const rockColors = [new THREE.Color('#3e3b59'), new THREE.Color('#4d4968'), new THREE.Color('#34334d')];

  for (let i = 0; i < rockCount; i++) {
    const isOuterCliff = i >= 30;
    const angle = isOuterCliff ? ((i - 30) / 24) * Math.PI * 2 + rand() * 0.2 : rand() * Math.PI * 2;
    const dist = isOuterCliff ? 46.5 + rand() * 5.0 : 11.0 + rand() * 31.0;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = groundHeightAt(x, z);
    const s = isOuterCliff ? 2.6 + rand() * 2.2 : 0.75 + rand() * 1.1;

    dummy.position.set(x, y + s * 0.35, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(s * (0.9 + rand() * 0.3), s * (0.75 + rand() * 0.45), s * (0.9 + rand() * 0.3));
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    rockInst.setColorAt(i, rockColors[i % rockColors.length]);

    if (!isOuterCliff && s > 1.15) {
      obstacles.push({ x, z, radius: s * 0.95 });
    }
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // --- GLOWING AMETHYST CRYSTAL SPIRES (Concentrated in Eastern Crystal Grove & Ruins) ---
  const spireGeo = new THREE.OctahedronGeometry(0.45, 0);
  spireGeo.scale(0.65, 2.2, 0.65);
  spireGeo.translate(0, 0.85, 0);
  geometries.push(spireGeo);
  const spireCount = 26;
  const spireInst = new THREE.InstancedMesh(spireGeo, crystalMat, spireCount);
  for (let i = 0; i < spireCount; i++) {
    const inGrove = i < 16;
    const x = inGrove ? 14 + rand() * 20 : (rand() - 0.5) * 68;
    const z = inGrove ? (rand() - 0.5) * 26 : (rand() - 0.5) * 68;
    if (Math.hypot(x, z) < 9.5) {
      dummy.position.set(18 + i, groundHeightAt(18 + i, 4), 4);
    } else {
      dummy.position.set(x, groundHeightAt(x, z) - 0.15, z);
    }
    dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
    dummy.scale.setScalar(0.65 + rand() * 1.1);
    dummy.updateMatrix();
    spireInst.setMatrixAt(i, dummy.matrix);
  }
  spireInst.instanceMatrix.needsUpdate = true;
  spireInst.computeBoundingSphere();
  group.add(spireInst);

  // --- INSTANCED STYLIZED GRASS TUFTS ACROSS THE MEADOWS ---
  const tuftGeo = new THREE.ConeGeometry(0.22, 0.52, 4);
  tuftGeo.translate(0, 0.24, 0);
  geometries.push(tuftGeo);
  const tuftMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: textures.toonGradient });
  materials.push(tuftMat);
  const tuftCount = 220;
  const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  const tuftPalette = [new THREE.Color('#447d74'), new THREE.Color('#539481'), new THREE.Color('#3b6572')];
  for (let i = 0; i < tuftCount; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 8.5 + rand() * 35;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    dummy.position.set(x, groundHeightAt(x, z) - 0.04, z);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    const sc = 0.75 + rand() * 0.65;
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.5), sc);
    dummy.updateMatrix();
    tuftInst.setMatrixAt(i, dummy.matrix);
    tuftInst.setColorAt(i, tuftPalette[i % tuftPalette.length]);
  }
  tuftInst.instanceMatrix.needsUpdate = true;
  if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
  tuftInst.computeBoundingSphere();
  group.add(tuftInst);

  // --- 5 INTERACTIVE HEALING LEY-LINE CRYSTALS ---
  const healGeo = new THREE.OctahedronGeometry(0.36, 0);
  healGeo.scale(0.75, 1.35, 0.75);
  geometries.push(healGeo);
  const healMat = new THREE.MeshStandardMaterial({
    color: '#a7f3d0',
    emissive: new THREE.Color('#10b981'),
    emissiveIntensity: 0.8,
    roughness: 0.2,
    metalness: 0.2,
  });
  const healHaloMat = new THREE.SpriteMaterial({
    map: textures.glowSprite,
    color: '#34d399',
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materials.push(healMat, healHaloMat);

  const healLocations = [
    [0, -18],
    [19, -5],
    [-19, 6],
    [8, 21],
    [-14, -20],
  ];
  for (const [hx, hz] of healLocations) {
    const baseY = groundHeightAt(hx, hz) + 1.05;
    const hGroup = new THREE.Group();
    hGroup.position.set(hx, baseY, hz);

    const mesh = new THREE.Mesh(healGeo, healMat);
    const halo = new THREE.Sprite(healHaloMat);
    halo.scale.set(1.35, 1.35, 1);
    hGroup.add(mesh, halo);
    group.add(hGroup);

    healingCrystals.push({
      group: hGroup,
      crystalMesh: mesh,
      halo,
      x: hx,
      z: hz,
      baseY,
      cooldown: 0,
    });
  }

  // --- FLOATING AMBIENT SPIRIT MOTES FOLLOWING PLAYER VICINITY ---
  const moteCount = 150;
  const moteOffsets = new Float32Array(moteCount * 3);
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const cViolet = new THREE.Color('#d8b4fe');
  const cMagenta = new THREE.Color('#e879f9');
  const cPale = new THREE.Color('#f5f3ff');

  for (let i = 0; i < moteCount; i++) {
    moteOffsets[i * 3] = (rand() - 0.5) * 32;
    moteOffsets[i * 3 + 1] = 0.2 + rand() * 5.8;
    moteOffsets[i * 3 + 2] = (rand() - 0.5) * 32;
    const pick = i % 3 === 0 ? cPale : i % 2 === 0 ? cViolet : cMagenta;
    moteColors[i * 3] = pick.r;
    moteColors[i * 3 + 1] = pick.g;
    moteColors[i * 3 + 2] = pick.b;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  geometries.push(moteGeo);

  const moteMat = new THREE.PointsMaterial({
    size: 0.14,
    map: textures.glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materials.push(moteMat);
  const ambientMotes = new THREE.Points(moteGeo, moteMat);
  ambientMotes.frustumCulled = false;
  group.add(ambientMotes);

  const applyLightingPreset = (preset: LightingPreset) => {
    if (preset === 'twilight') {
      skyMaterial.uniforms.uZenithColor.value.set('#0c0820');
      skyMaterial.uniforms.uMidColor.value.set('#23164a');
      skyMaterial.uniforms.uHorizonColor.value.set('#472a74');
      skyMaterial.uniforms.uGlowColor.value.set('#a855f7');
      runeMaterial.color.set('#c084fc');
    } else if (preset === 'moonlit') {
      skyMaterial.uniforms.uZenithColor.value.set('#071226');
      skyMaterial.uniforms.uMidColor.value.set('#14284b');
      skyMaterial.uniforms.uHorizonColor.value.set('#2b4f82');
      skyMaterial.uniforms.uGlowColor.value.set('#7dd3fc');
      runeMaterial.color.set('#a5b4fc');
    } else {
      skyMaterial.uniforms.uZenithColor.value.set('#19102e');
      skyMaterial.uniforms.uMidColor.value.set('#4f2648');
      skyMaterial.uniforms.uHorizonColor.value.set('#965148');
      skyMaterial.uniforms.uGlowColor.value.set('#f59e0b');
      runeMaterial.color.set('#e879f9');
    }
  };

  const update = (elapsed: number, dt: number, playerPos: THREE.Vector3, burstBoost: number) => {
    skyMaterial.uniforms.uTime.value = elapsed;
    runeMesh.rotation.z = elapsed * (0.12 + burstBoost * 0.65);
    runeMaterial.opacity = 0.32 + Math.sin(elapsed * 2.2) * 0.05 + burstBoost * 0.2;

    // Update healing ley-line crystals
    for (const hc of healingCrystals) {
      if (hc.cooldown > 0) {
        hc.cooldown = Math.max(0, hc.cooldown - dt);
        hc.group.visible = hc.cooldown === 0;
      } else {
        hc.group.visible = true;
        hc.crystalMesh.rotation.y = elapsed * 1.6;
        hc.group.position.y = hc.baseY + Math.sin(elapsed * 2.4 + hc.x) * 0.16;
      }
    }

    // Drift ambient motes around player's current world position
    const posAttr = ambientMotes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      const ox = moteOffsets[i * 3];
      const oy = moteOffsets[i * 3 + 1];
      const oz = moteOffsets[i * 3 + 2];
      const wx = playerPos.x + ox + Math.sin(elapsed * 0.7 + i) * 0.45;
      const wz = playerPos.z + oz + Math.cos(elapsed * 0.65 + i) * 0.45;
      const wy = groundHeightAt(wx, wz) + ((oy + elapsed * (0.28 + (i % 4) * 0.06)) % 5.8);
      posAttr.setXYZ(i, wx, wy, wz);
    }
    posAttr.needsUpdate = true;
  };

  return {
    group,
    obstacles,
    healingCrystals,
    playableRadius: PLAYABLE_RADIUS,
    groundHeightAt,
    getZoneNameAt,
    applyLightingPreset,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
