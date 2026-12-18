import * as THREE from 'three';
import { CharacterMaterialLibrary } from './materials';
import { ProceduralTextureSet } from './textures';
import { WorldObstacle } from './openWorldBuilder';

export type EnemyArchetype = 'sentinel' | 'champion';

interface EnemyInstance {
  id: number;
  archetype: EnemyArchetype;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  weaponArm: THREE.Group;
  offArm: THREE.Group;
  telegraphRing: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hpBarSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpCtx: CanvasRenderingContext2D;
  hpTexture: THREE.CanvasTexture;
  armorMat: THREE.MeshToonMaterial;
  coreMat: THREE.MeshStandardMaterial;
  homeX: number;
  homeZ: number;
  patrolAngle: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotY: number;
  hp: number;
  maxHp: number;
  radius: number;
  attackRange: number;
  attackDamage: number;
  moveSpeed: number;
  state: 'patrol' | 'chase' | 'windup' | 'strike' | 'recover' | 'dead';
  stateTimer: number;
  hitFlashTimer: number;
  hitDealtInStrike: boolean;
  respawnTimer: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

export interface EnemyUpdateResult {
  playerHitDamage: number;
  blockedHit: boolean;
  reflectedEnemyId: number | null;
  enemiesAlive: number;
}

export interface EnemySystem {
  group: THREE.Group;
  applyPlayerAttack: (
    playerPos: THREE.Vector3,
    playerYaw: number,
    range: number,
    arcDotThreshold: number,
    damage: number,
    knockback: number,
  ) => { hits: number; kills: number };
  spawnHitSparks: (x: number, y: number, z: number, colorHex: string, count: number) => void;
  getNearestEnemyDirection: (playerPos: THREE.Vector3, maxDist: number) => number | null;
  resetAll: () => void;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    playerGuarding: boolean,
    playerInvuln: boolean,
    paused: boolean,
  ) => EnemyUpdateResult;
  dispose: () => void;
}

const SPAWN_POINTS: { x: number; z: number; archetype: EnemyArchetype }[] = [
  { x: 0, z: -15.5, archetype: 'sentinel' },
  { x: -3.5, z: -23.5, archetype: 'sentinel' },
  { x: 3.5, z: -29.0, archetype: 'champion' },
  { x: 16.5, z: -3.0, archetype: 'sentinel' },
  { x: 23.0, z: 4.5, archetype: 'sentinel' },
  { x: 29.0, z: -1.5, archetype: 'champion' },
  { x: -16.5, z: 2.5, archetype: 'sentinel' },
  { x: -24.5, z: -4.0, archetype: 'champion' },
  { x: 4.0, z: 16.5, archetype: 'sentinel' },
  { x: -4.5, z: 24.5, archetype: 'sentinel' },
];

export function createEnemySystem(
  textures: ProceduralTextureSet,
  lib: CharacterMaterialLibrary,
  groundHeightAt: (x: number, z: number) => number,
  obstacles: WorldObstacle[],
  playableRadius: number,
): EnemySystem {
  const group = new THREE.Group();
  const sharedGeos: THREE.BufferGeometry[] = [];
  const sharedMats: THREE.Material[] = [];
  const enemies: EnemyInstance[] = [];

  // Shared procedural geometries for multi-part cel-shaded Abyssal Sentinels & Champions
  const torsoGeo = new THREE.CylinderGeometry(0.3, 0.19, 0.78, 12);
  const pauldronsGeo = new THREE.SphereGeometry(0.19, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65);
  const helmGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.36, 12);
  const hornGeo = new THREE.ConeGeometry(0.055, 0.34, 6);
  const visorGeo = new THREE.BoxGeometry(0.24, 0.055, 0.08);
  const coreGeo = new THREE.OctahedronGeometry(0.11, 0);
  const robeGeo = new THREE.ConeGeometry(0.36, 0.72, 10, 1, true);
  const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8);
  const poleGeo = new THREE.CylinderGeometry(0.028, 0.028, 1.55, 8);
  const axeBladeGeo = new THREE.BoxGeometry(0.36, 0.44, 0.045);
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const telegraphGeo = new THREE.RingGeometry(0.42, 0.96, 28);
  telegraphGeo.rotateX(-Math.PI / 2);

  sharedGeos.push(
    torsoGeo,
    pauldronsGeo,
    helmGeo,
    hornGeo,
    visorGeo,
    coreGeo,
    robeGeo,
    armGeo,
    poleGeo,
    axeBladeGeo,
    shadowGeo,
    telegraphGeo,
  );

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const darkMetalMat = new THREE.MeshToonMaterial({
    color: '#2c253d',
    gradientMap: textures.toonGradient,
  });
  const bladeCrimsonMat = new THREE.MeshToonMaterial({
    color: '#9f1239',
    emissive: new THREE.Color('#e11d48'),
    emissiveIntensity: 0.55,
    gradientMap: textures.toonGradient,
  });
  sharedMats.push(shadowMat, darkMetalMat, bladeCrimsonMat);

  const redrawHpBar = (e: EnemyInstance) => {
    const { hpCanvas, hpCtx, hpTexture, hp, maxHp, archetype } = e;
    const w = hpCanvas.width;
    const h = hpCanvas.height;
    hpCtx.clearRect(0, 0, w, h);

    const ratio = THREE.MathUtils.clamp(hp / maxHp, 0, 1);
    hpCtx.fillStyle = 'rgba(12, 8, 22, 0.85)';
    hpCtx.fillRect(4, 10, w - 8, h - 20);

    hpCtx.strokeStyle = archetype === 'champion' ? '#f59e0b' : 'rgba(255,255,255,0.28)';
    hpCtx.lineWidth = 3;
    hpCtx.strokeRect(4, 10, w - 8, h - 20);

    hpCtx.fillStyle = archetype === 'champion' ? '#fb7185' : '#ef4444';
    hpCtx.fillRect(8, 14, (w - 16) * ratio, h - 28);
    hpTexture.needsUpdate = true;
  };

  const addOutlined = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    const out = new THREE.Mesh(geo, lib.outlineMaterial);
    m.add(out);
    lib.outlineMeshes.push(out);
    parent.add(m);
    return m;
  };

  SPAWN_POINTS.forEach((sp, idx) => {
    const isChamp = sp.archetype === 'champion';
    const scale = isChamp ? 1.32 : 1.0;

    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    bodyGroup.scale.setScalar(scale);
    root.add(bodyGroup);

    const armorMat = new THREE.MeshToonMaterial({
      color: isChamp ? '#4c2544' : '#3a3352',
      gradientMap: textures.toonGradient,
      side: THREE.DoubleSide,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#fda4af',
      emissive: new THREE.Color(isChamp ? '#f97316' : '#f43f5e'),
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });

    // Lower spectral armored robe
    const robe = addOutlined(bodyGroup, robeGeo, armorMat);
    robe.position.y = 0.56;

    // Torso cuirass
    const torso = addOutlined(bodyGroup, torsoGeo, armorMat);
    torso.position.y = 1.15;

    // Glowing corrupted chest core
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.set(0, 1.18, 0.25);
    bodyGroup.add(core);

    // Horned Ruin Helm
    const helm = addOutlined(bodyGroup, helmGeo, armorMat);
    helm.position.y = 1.72;

    [-1, 1].forEach((side) => {
      const horn = addOutlined(bodyGroup, hornGeo, darkMetalMat);
      horn.position.set(side * 0.17, 1.93, 0);
      horn.rotation.z = -side * 0.48;
      horn.rotation.x = 0.18;

      const pauldron = addOutlined(bodyGroup, pauldronsGeo, darkMetalMat);
      pauldron.position.set(side * 0.36, 1.44, 0);
      pauldron.rotation.z = -side * 0.32;
    });

    // Glowing crimson visor slit
    const visor = new THREE.Mesh(visorGeo, coreMat);
    visor.position.set(0, 1.72, 0.18);
    bodyGroup.add(visor);

    // Right Weapon Arm + Crimson Halberd
    const weaponArm = new THREE.Group();
    weaponArm.position.set(-0.4, 1.4, 0);
    bodyGroup.add(weaponArm);

    const rArmMesh = addOutlined(weaponArm, armGeo, darkMetalMat);
    rArmMesh.position.y = -0.28;

    const halberdGroup = new THREE.Group();
    halberdGroup.position.set(0, -0.52, 0.08);
    halberdGroup.rotation.x = Math.PI * 0.38;
    weaponArm.add(halberdGroup);

    const pole = addOutlined(halberdGroup, poleGeo, darkMetalMat);
    pole.position.y = 0.35;
    const axe = addOutlined(halberdGroup, axeBladeGeo, bladeCrimsonMat);
    axe.position.set(0.14, 0.95, 0);

    // Left Shield/Claw Arm
    const offArm = new THREE.Group();
    offArm.position.set(0.4, 1.4, 0);
    bodyGroup.add(offArm);
    const lArmMesh = addOutlined(offArm, armGeo, darkMetalMat);
    lArmMesh.position.y = -0.28;

    // Grounded Contact Shadow
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.025;
    shadow.scale.setScalar(scale);
    root.add(shadow);

    // Attack Telegraph Ground Ring
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: '#fb7185',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const telegraphRing = new THREE.Mesh(telegraphGeo, telegraphMat);
    telegraphRing.position.y = 0.05;
    telegraphRing.scale.setScalar(scale);
    root.add(telegraphRing);

    // World-space HP Bar Sprite
    const hpCanvas = document.createElement('canvas');
    hpCanvas.width = 128;
    hpCanvas.height = 32;
    const hpCtx = hpCanvas.getContext('2d')!;
    const hpTexture = new THREE.CanvasTexture(hpCanvas);
    hpTexture.colorSpace = THREE.SRGBColorSpace;
    const hpSpriteMat = new THREE.SpriteMaterial({
      map: hpTexture,
      transparent: true,
      depthTest: false,
    });
    const hpBarSprite = new THREE.Sprite(hpSpriteMat);
    hpBarSprite.position.y = 2.38 * scale;
    hpBarSprite.scale.set(1.25 * scale, 0.31 * scale, 1);
    hpBarSprite.visible = false;
    root.add(hpBarSprite);

    const gy = groundHeightAt(sp.x, sp.z);
    root.position.set(sp.x, gy, sp.z);
    group.add(root);

    const enemy: EnemyInstance = {
      id: idx,
      archetype: sp.archetype,
      root,
      bodyGroup,
      weaponArm,
      offArm,
      telegraphRing,
      telegraphMat,
      hpBarSprite,
      hpCanvas,
      hpCtx,
      hpTexture,
      armorMat,
      coreMat,
      homeX: sp.x,
      homeZ: sp.z,
      patrolAngle: idx * 1.1,
      x: sp.x,
      z: sp.z,
      vx: 0,
      vz: 0,
      rotY: 0,
      hp: isChamp ? 165 : 85,
      maxHp: isChamp ? 165 : 85,
      radius: isChamp ? 0.95 : 0.72,
      attackRange: isChamp ? 2.85 : 2.35,
      attackDamage: isChamp ? 22 : 13,
      moveSpeed: isChamp ? 3.2 : 3.9,
      state: 'patrol',
      stateTimer: 0,
      hitFlashTimer: 0,
      hitDealtInStrike: false,
      respawnTimer: 0,
    };
    redrawHpBar(enemy);
    enemies.push(enemy);
  });

  // --- COMBAT HIT SPARK & SOUL SHATTER PARTICLE POOL ---
  const MAX_SPARKS = 220;
  const sparkPool: SparkParticle[] = Array.from({ length: MAX_SPARKS }, () => ({
    active: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.4,
    r: 1,
    g: 1,
    b: 1,
  }));
  const sparkPosArr = new Float32Array(MAX_SPARKS * 3);
  const sparkColArr = new Float32Array(MAX_SPARKS * 3);
  sparkPosArr.fill(-999);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPosArr, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColArr, 3));
  sharedGeos.push(sparkGeo);

  const sparkMat = new THREE.PointsMaterial({
    size: 0.36,
    map: textures.glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  sharedMats.push(sparkMat);
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  group.add(sparkPoints);

  const _tmpColor = new THREE.Color();
  let sparkCursor = 0;

  const spawnHitSparks = (x: number, y: number, z: number, colorHex: string, count: number) => {
    _tmpColor.set(colorHex);
    for (let i = 0; i < count; i++) {
      const p = sparkPool[sparkCursor];
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.2;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.35;
      p.y = y + (Math.random() - 0.5) * 0.45;
      p.z = z + (Math.random() - 0.5) * 0.35;
      p.vx = Math.cos(a) * spd;
      p.vy = 1.6 + Math.random() * 4.4;
      p.vz = Math.sin(a) * spd;
      p.maxLife = 0.32 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.r = _tmpColor.r;
      p.g = _tmpColor.g;
      p.b = _tmpColor.b;
    }
  };

  const applyPlayerAttack = (
    playerPos: THREE.Vector3,
    playerYaw: number,
    range: number,
    arcDotThreshold: number,
    damage: number,
    knockback: number,
  ) => {
    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);
    let hits = 0;
    let kills = 0;

    for (const e of enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - playerPos.x;
      const dz = e.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.radius) continue;

      if (arcDotThreshold > -0.99 && dist > 0.001) {
        const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
        if (dot < arcDotThreshold) continue;
      }

      hits++;
      e.hp = Math.max(0, e.hp - damage);
      e.hitFlashTimer = 0.14;
      e.hpBarSprite.visible = true;
      redrawHpBar(e);

      const invDist = dist > 0.001 ? 1 / dist : 1;
      e.vx += dx * invDist * knockback;
      e.vz += dz * invDist * knockback;

      const gy = groundHeightAt(e.x, e.z);
      spawnHitSparks(e.x, gy + 1.25, e.z, '#e879f9', 16);

      if (e.hp <= 0) {
        kills++;
        e.state = 'dead';
        e.respawnTimer = 14.0;
        e.root.visible = false;
        e.telegraphMat.opacity = 0;
        spawnHitSparks(e.x, gy + 1.2, e.z, '#c084fc', 34);
      } else if (e.state === 'patrol') {
        e.state = 'chase';
      }
    }

    return { hits, kills };
  };

  const getNearestEnemyDirection = (playerPos: THREE.Vector3, maxDist: number): number | null => {
    let bestDist = maxDist;
    let bestAngle: number | null = null;
    for (const e of enemies) {
      if (e.state === 'dead') continue;
      const dx = e.x - playerPos.x;
      const dz = e.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        bestAngle = Math.atan2(dx, dz);
      }
    }
    return bestAngle;
  };

  const resetAll = () => {
    enemies.forEach((e) => {
      e.x = e.homeX;
      e.z = e.homeZ;
      e.vx = 0;
      e.vz = 0;
      e.hp = e.maxHp;
      e.state = 'patrol';
      e.stateTimer = 0;
      e.hitFlashTimer = 0;
      e.respawnTimer = 0;
      e.root.visible = true;
      e.hpBarSprite.visible = false;
      e.telegraphMat.opacity = 0;
      e.root.position.set(e.x, groundHeightAt(e.x, e.z), e.z);
      redrawHpBar(e);
    });
  };

  const update = (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    playerGuarding: boolean,
    playerInvuln: boolean,
    paused: boolean,
  ): EnemyUpdateResult => {
    const clampedDt = Math.min(dt, 0.05);
    let playerHitDamage = 0;
    let blockedHit = false;
    let reflectedEnemyId: number | null = null;
    let enemiesAlive = 0;

    // Update combat sparks
    const sPos = sparkPoints.geometry.attributes.position as THREE.BufferAttribute;
    const sCol = sparkPoints.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = sparkPool[i];
      if (!p.active) continue;
      p.life -= clampedDt;
      if (p.life <= 0) {
        p.active = false;
        sPos.setXYZ(i, 0, -999, 0);
      } else {
        p.vy -= 9.5 * clampedDt;
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        p.z += p.vz * clampedDt;
        const fade = p.life / p.maxLife;
        sPos.setXYZ(i, p.x, p.y, p.z);
        sCol.setXYZ(i, p.r * fade, p.g * fade, p.b * fade);
      }
    }
    sPos.needsUpdate = true;
    sCol.needsUpdate = true;

    for (const e of enemies) {
      if (e.state === 'dead') {
        if (!paused) {
          e.respawnTimer -= clampedDt;
          if (e.respawnTimer <= 0) {
            e.x = e.homeX;
            e.z = e.homeZ;
            e.vx = 0;
            e.vz = 0;
            e.hp = e.maxHp;
            e.state = 'patrol';
            e.root.visible = true;
            e.hpBarSprite.visible = false;
            redrawHpBar(e);
            spawnHitSparks(e.x, groundHeightAt(e.x, e.z) + 1.2, e.z, '#f43f5e', 18);
          }
        }
        continue;
      }

      enemiesAlive++;
      if (paused) continue;

      // Hit flash recovery
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - clampedDt);
        e.armorMat.emissive.set(e.hitFlashTimer > 0 ? '#f0abfc' : '#000000');
        e.armorMat.emissiveIntensity = e.hitFlashTimer > 0 ? 0.7 : 0;
      }

      const dx = playerPos.x - e.x;
      const dz = playerPos.z - e.z;
      const distToPlayer = Math.hypot(dx, dz);

      // Gentle spectral hover bob
      e.bodyGroup.position.y = Math.sin(elapsed * 2.8 + e.id) * 0.08;

      // State Machine
      let targetArmX = -0.25;
      let telegraphOpacity = 0;

      if (e.state === 'patrol') {
        e.patrolAngle += clampedDt * 0.55;
        const tx = e.homeX + Math.cos(e.patrolAngle) * 3.4;
        const tz = e.homeZ + Math.sin(e.patrolAngle) * 3.4;
        const pdx = tx - e.x;
        const pdz = tz - e.z;
        const pd = Math.hypot(pdx, pdz);
        if (pd > 0.2) {
          e.x += (pdx / pd) * e.moveSpeed * 0.42 * clampedDt;
          e.z += (pdz / pd) * e.moveSpeed * 0.42 * clampedDt;
          e.rotY = Math.atan2(pdx, pdz);
        }
        if (playerAlive && distToPlayer < 13.5) {
          e.state = 'chase';
          e.hpBarSprite.visible = true;
        }
      } else if (e.state === 'chase') {
        if (!playerAlive || distToPlayer > 22) {
          e.state = 'patrol';
          if (e.hp === e.maxHp) e.hpBarSprite.visible = false;
        } else {
          e.rotY = Math.atan2(dx, dz);
          if (distToPlayer > e.attackRange * 0.85) {
            e.x += (dx / distToPlayer) * e.moveSpeed * clampedDt;
            e.z += (dz / distToPlayer) * e.moveSpeed * clampedDt;
          } else {
            e.state = 'windup';
            e.stateTimer = e.archetype === 'champion' ? 0.62 : 0.48;
            e.hitDealtInStrike = false;
          }
        }
      } else if (e.state === 'windup') {
        e.rotY = Math.atan2(dx, dz);
        e.stateTimer -= clampedDt;
        targetArmX = -2.35; // High overhead telegraph!
        telegraphOpacity = 0.72 + Math.sin(elapsed * 28) * 0.22;
        if (e.stateTimer <= 0) {
          e.state = 'strike';
          e.stateTimer = 0.24;
        }
      } else if (e.state === 'strike') {
        e.stateTimer -= clampedDt;
        targetArmX = 0.72; // Heavy downward cleave
        telegraphOpacity = 0.35;
        if (!e.hitDealtInStrike && e.stateTimer < 0.16) {
          e.hitDealtInStrike = true;
          if (playerAlive && distToPlayer < e.attackRange + 0.55 && !playerInvuln) {
            if (playerGuarding) {
              blockedHit = true;
              reflectedEnemyId = e.id;
              playerHitDamage += Math.round(e.attackDamage * 0.15);
              // Shield parry knocks enemy back and chips enemy HP!
              const inv = distToPlayer > 0.001 ? 1 / distToPlayer : 1;
              e.vx -= dx * inv * 6.5;
              e.vz -= dz * inv * 6.5;
              e.hp = Math.max(1, e.hp - 12);
              e.hitFlashTimer = 0.16;
              redrawHpBar(e);
              spawnHitSparks(playerPos.x, playerPos.y + 1.2, playerPos.z, '#a855f7', 16);
            } else {
              playerHitDamage += e.attackDamage;
              spawnHitSparks(playerPos.x, playerPos.y + 1.15, playerPos.z, '#fb7185', 14);
            }
          }
        }
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.archetype === 'champion' ? 0.95 : 0.72;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= clampedDt;
        targetArmX = -0.15;
        if (e.stateTimer <= 0) {
          e.state = playerAlive ? 'chase' : 'patrol';
        }
      }

      // Apply knockback velocity & friction
      e.x += e.vx * clampedDt;
      e.z += e.vz * clampedDt;
      const damp = Math.exp(-8.5 * clampedDt);
      e.vx *= damp;
      e.vz *= damp;

      // Soft separation between enemies
      for (const other of enemies) {
        if (other === e || other.state === 'dead') continue;
        const sdx = e.x - other.x;
        const sdz = e.z - other.z;
        const minSep = e.radius + other.radius + 0.35;
        const sd = Math.hypot(sdx, sdz);
        if (sd > 0.001 && sd < minSep) {
          const push = (minSep - sd) * 0.45;
          e.x += (sdx / sd) * push;
          e.z += (sdz / sd) * push;
        }
      }

      // World obstacle & perimeter containment
      for (const obs of obstacles) {
        const odx = e.x - obs.x;
        const odz = e.z - obs.z;
        const minD = obs.radius + e.radius;
        const od = Math.hypot(odx, odz);
        if (od > 0.001 && od < minD) {
          e.x = obs.x + (odx / od) * minD;
          e.z = obs.z + (odz / od) * minD;
        }
      }
      const rFromCenter = Math.hypot(e.x, e.z);
      if (rFromCenter > playableRadius - 1.5) {
        const s = (playableRadius - 1.5) / rFromCenter;
        e.x *= s;
        e.z *= s;
      }

      // Smoothly animate weapon arm, facing, and telegraph ring
      e.weaponArm.rotation.x = THREE.MathUtils.damp(e.weaponArm.rotation.x, targetArmX, 14, clampedDt);
      e.offArm.rotation.x = Math.sin(elapsed * 2.5 + e.id) * 0.14 - 0.25;
      e.telegraphMat.opacity = THREE.MathUtils.damp(e.telegraphMat.opacity, telegraphOpacity, 14, clampedDt);

      const gy = groundHeightAt(e.x, e.z);
      e.root.position.set(e.x, gy, e.z);
      e.root.rotation.y = e.rotY;
    }

    return { playerHitDamage, blockedHit, reflectedEnemyId, enemiesAlive };
  };

  return {
    group,
    applyPlayerAttack,
    spawnHitSparks,
    getNearestEnemyDirection,
    resetAll,
    update,
    dispose: () => {
      sharedGeos.forEach((g) => g.dispose());
      sharedMats.forEach((m) => m.dispose());
      enemies.forEach((e) => {
        e.armorMat.dispose();
        e.coreMat.dispose();
        e.telegraphMat.dispose();
        e.hpTexture.dispose();
        (e.hpBarSprite.material as THREE.SpriteMaterial).dispose();
      });
    },
  };
}
