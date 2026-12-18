import * as THREE from 'three';
import { AnimationName } from '../types';
import { DreadguardRig } from './characterBuilder';
import { CharacterMaterialLibrary } from './materials';

export type PlayActionType = 'none' | 'slash1' | 'slash2' | 'burst' | 'dash';

export interface PlayableAnimInput {
  moveRatio: number; // 0 = idle, 0..1 = walk/run speed factor
  isGuarding: boolean;
  action: PlayActionType;
  actionProgress: number; // 0..1
}

interface PoseTargets {
  pelvisY: number;
  pelvisRotY: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  lShoulderX: number;
  lShoulderY: number;
  lShoulderZ: number;
  lElbowX: number;
  shieldRotY: number;
  rShoulderX: number;
  rShoulderY: number;
  rShoulderZ: number;
  rElbowX: number;
  rWristX: number;
  rWristZ: number;
  lHipX: number;
  lHipZ: number;
  lKneeX: number;
  rHipX: number;
  rHipZ: number;
  rKneeX: number;
}

const TARGET: PoseTargets = {
  pelvisY: 0.98,
  pelvisRotY: 0,
  torsoRotX: 0,
  torsoRotY: 0,
  torsoRotZ: 0,
  headRotX: 0,
  headRotY: 0,
  lShoulderX: 0,
  lShoulderY: 0,
  lShoulderZ: 0,
  lElbowX: 0,
  shieldRotY: 0.42,
  rShoulderX: 0,
  rShoulderY: 0,
  rShoulderZ: 0,
  rElbowX: 0,
  rWristX: 0,
  rWristZ: 0,
  lHipX: 0,
  lHipZ: 0,
  lKneeX: 0,
  rHipX: 0,
  rHipZ: 0,
  rKneeX: 0,
};

export interface AnimationController {
  setAnimation: (name: AnimationName) => void;
  updateInspector: (dt: number, elapsed: number) => { burstBoost: number; slashEvent: boolean; burstSlamEvent: boolean };
  updatePlayable: (dt: number, elapsed: number, input: PlayableAnimInput) => { burstBoost: number };
}

function resetNeutralPose() {
  TARGET.pelvisY = 0.98;
  TARGET.pelvisRotY = 0.14;
  TARGET.torsoRotX = 0.04;
  TARGET.torsoRotY = -0.14;
  TARGET.torsoRotZ = 0;
  TARGET.headRotX = 0.03;
  TARGET.headRotY = 0.08;
  TARGET.lShoulderX = -0.22;
  TARGET.lShoulderY = 0.18;
  TARGET.lShoulderZ = 0.1;
  TARGET.lElbowX = -0.45;
  TARGET.shieldRotY = 0.42;
  TARGET.rShoulderX = -0.16;
  TARGET.rShoulderY = -0.12;
  TARGET.rShoulderZ = -0.18;
  TARGET.rElbowX = -0.42;
  TARGET.rWristX = 0.18;
  TARGET.rWristZ = -0.12;
  TARGET.lHipX = -0.06;
  TARGET.lHipZ = 0.05;
  TARGET.lKneeX = 0.1;
  TARGET.rHipX = 0.08;
  TARGET.rHipZ = -0.05;
  TARGET.rKneeX = 0.06;
}

export function createAnimationController(
  rig: DreadguardRig,
  materials: CharacterMaterialLibrary,
): AnimationController {
  let activeAnim: AnimationName = 'idle';
  let animTime = 0;
  let lastSlashCycle = -1;
  let lastBurstCycle = -1;
  let walkPhase = 0;

  const setAnimation = (name: AnimationName) => {
    if (activeAnim !== name) {
      activeAnim = name;
      animTime = 0;
      lastSlashCycle = -1;
      lastBurstCycle = -1;
    }
  };

  const applyPoseAndFX = (
    clampedDt: number,
    elapsed: number,
    dampSpeed: number,
    windBoost: number,
    burstBoost: number,
    trailOpacity: number,
    trailRotZ: number,
    barrierTarget: number,
    shockScale: number,
    shockOpacity: number,
    pillarOpacity: number,
  ) => {
    const d = (cur: number, tgt: number) => THREE.MathUtils.damp(cur, tgt, dampSpeed, clampedDt);

    rig.pelvis.position.y = d(rig.pelvis.position.y, TARGET.pelvisY);
    rig.pelvis.rotation.y = d(rig.pelvis.rotation.y, TARGET.pelvisRotY);
    rig.torso.rotation.x = d(rig.torso.rotation.x, TARGET.torsoRotX);
    rig.torso.rotation.y = d(rig.torso.rotation.y, TARGET.torsoRotY);
    rig.torso.rotation.z = d(rig.torso.rotation.z, TARGET.torsoRotZ);
    rig.headGroup.rotation.x = d(rig.headGroup.rotation.x, TARGET.headRotX);
    rig.headGroup.rotation.y = d(rig.headGroup.rotation.y, TARGET.headRotY);

    rig.leftShoulder.rotation.x = d(rig.leftShoulder.rotation.x, TARGET.lShoulderX);
    rig.leftShoulder.rotation.y = d(rig.leftShoulder.rotation.y, TARGET.lShoulderY);
    rig.leftShoulder.rotation.z = d(rig.leftShoulder.rotation.z, TARGET.lShoulderZ);
    rig.leftElbow.rotation.x = d(rig.leftElbow.rotation.x, TARGET.lElbowX);
    rig.shieldGroup.rotation.y = d(rig.shieldGroup.rotation.y, TARGET.shieldRotY);

    rig.rightShoulder.rotation.x = d(rig.rightShoulder.rotation.x, TARGET.rShoulderX);
    rig.rightShoulder.rotation.y = d(rig.rightShoulder.rotation.y, TARGET.rShoulderY);
    rig.rightShoulder.rotation.z = d(rig.rightShoulder.rotation.z, TARGET.rShoulderZ);
    rig.rightElbow.rotation.x = d(rig.rightElbow.rotation.x, TARGET.rElbowX);
    rig.rightWrist.rotation.x = d(rig.rightWrist.rotation.x, TARGET.rWristX);
    rig.rightWrist.rotation.z = d(rig.rightWrist.rotation.z, TARGET.rWristZ);

    rig.leftHip.rotation.x = d(rig.leftHip.rotation.x, TARGET.lHipX);
    rig.leftHip.rotation.z = d(rig.leftHip.rotation.z, TARGET.lHipZ);
    rig.leftKnee.rotation.x = d(rig.leftKnee.rotation.x, TARGET.lKneeX);
    rig.rightHip.rotation.x = d(rig.rightHip.rotation.x, TARGET.rHipX);
    rig.rightHip.rotation.z = d(rig.rightHip.rotation.z, TARGET.rHipZ);
    rig.rightKnee.rotation.x = d(rig.rightKnee.rotation.x, TARGET.rKneeX);

    rig.tabardPivot.rotation.x = d(
      rig.tabardPivot.rotation.x,
      -0.06 - Math.sin(elapsed * 3.1) * 0.05 * windBoost - burstBoost * 0.25,
    );

    // Procedural cloth simulation on tattered cape
    const capePos = rig.capeCloth.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const base = rig.capeCloth.basePositions;
    const clothFreq = 3.2 * (0.85 + windBoost * 0.24);
    for (let i = 0; i < capePos.count; i++) {
      const bx = base[i * 3];
      const by = base[i * 3 + 1];
      const bz = base[i * 3 + 2];
      const t = THREE.MathUtils.clamp(-by / 1.48, 0, 1);
      const flex = t * t;
      const waveZ =
        (Math.sin(elapsed * clothFreq + bx * 3.8 - t * 4.5) * 0.095 +
          Math.cos(elapsed * (clothFreq * 1.45) - bx * 5.2 - t * 6.0) * 0.045) *
        flex *
        windBoost;
      const billowBack = -flex * (0.08 * windBoost + burstBoost * 0.35);
      const swayX = Math.sin(elapsed * 2.2 - t * 2.8) * 0.065 * flex * windBoost;
      capePos.setXYZ(i, bx + swayX, by, bz + waveZ + billowBack);
    }
    capePos.needsUpdate = true;
    rig.capeCloth.mesh.geometry.computeVertexNormals();

    // Orbiting violet soul orbs
    for (const orb of rig.soulOrbs) {
      const a = orb.angleOffset + elapsed * orb.speed * (1 + burstBoost * 3.2);
      const r = orb.radius * (1 + burstBoost * 0.35);
      const y = orb.baseY + Math.sin(elapsed * orb.bobSpeed + orb.angleOffset) * 0.14 + burstBoost * 0.45;
      orb.group.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    }

    // Shader uniforms & combat FX meshes
    materials.flameUniforms.uTime.value = elapsed;
    materials.flameUniforms.uBoost.value = THREE.MathUtils.damp(
      materials.flameUniforms.uBoost.value,
      burstBoost,
      8,
      clampedDt,
    );

    rig.swordTrailMat.opacity = THREE.MathUtils.damp(rig.swordTrailMat.opacity, trailOpacity, 24, clampedDt);
    rig.swordTrail.rotation.z = trailRotZ;

    rig.shieldBarrierMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      rig.shieldBarrierMat.uniforms.uOpacity.value,
      barrierTarget,
      12,
      clampedDt,
    );

    rig.burstShockwave.scale.setScalar(shockScale);
    rig.burstShockwaveMat.opacity = shockOpacity;
    rig.burstPillarMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      rig.burstPillarMat.uniforms.uOpacity.value,
      pillarOpacity,
      12,
      clampedDt,
    );
  };

  const applyWalkPose = (phase: number, speedFactor: number) => {
    const stride = Math.sin(phase);
    const liftL = Math.max(0, Math.cos(phase));
    const liftR = Math.max(0, -Math.cos(phase));
    const amp = 0.35 + speedFactor * 0.25;
    TARGET.pelvisY = 0.96 + Math.abs(Math.cos(phase)) * (0.04 + speedFactor * 0.03);
    TARGET.pelvisRotY = stride * 0.1;
    TARGET.torsoRotX = 0.08 + speedFactor * 0.09;
    TARGET.torsoRotY = -stride * 0.16;
    TARGET.torsoRotZ = stride * 0.04;
    TARGET.headRotY = stride * 0.06;
    TARGET.lHipX = stride * amp;
    TARGET.lKneeX = 0.12 + liftL * (0.48 + speedFactor * 0.2);
    TARGET.rHipX = -stride * amp;
    TARGET.rKneeX = 0.12 + liftR * (0.48 + speedFactor * 0.2);
    TARGET.rShoulderX = -0.18 + stride * (0.34 + speedFactor * 0.12);
    TARGET.rElbowX = -0.35 - Math.max(0, stride) * 0.22;
    TARGET.lShoulderX = -0.25 - stride * 0.26;
    TARGET.lElbowX = -0.5;
  };

  const applyGuardPose = (elapsed: number) => {
    const pulse = Math.sin(elapsed * 3.4);
    TARGET.pelvisY = 0.87 + pulse * 0.01;
    TARGET.pelvisRotY = -0.25;
    TARGET.torsoRotX = 0.14;
    TARGET.torsoRotY = -0.32;
    TARGET.headRotX = -0.06;
    TARGET.headRotY = 0.45;
    TARGET.lShoulderX = -0.85;
    TARGET.lShoulderY = -0.52;
    TARGET.lShoulderZ = -0.12;
    TARGET.lElbowX = -0.78;
    TARGET.shieldRotY = -0.25;
    TARGET.rShoulderX = 0.25;
    TARGET.rShoulderZ = -0.35;
    TARGET.rElbowX = -0.68;
    TARGET.rWristX = 0.25;
    TARGET.lHipX = -0.35;
    TARGET.lKneeX = 0.56;
    TARGET.rHipX = 0.28;
    TARGET.rKneeX = 0.32;
  };

  const updateInspector = (dt: number, elapsed: number) => {
    const clampedDt = Math.min(dt, 0.05);
    animTime += clampedDt;
    resetNeutralPose();

    let burstBoost = 0;
    let trailOpacity = 0;
    let trailRotZ = 0;
    let barrierTarget = 0;
    let shockScale = 0.2;
    let shockOpacity = 0;
    let pillarOpacity = 0;
    let windBoost = 1.0;
    let slashEvent = false;
    let burstSlamEvent = false;

    if (activeAnim === 'idle') {
      const breath = Math.sin(elapsed * 2.1);
      const slow = Math.sin(elapsed * 1.05);
      TARGET.pelvisY = 0.98 + breath * 0.018;
      TARGET.torsoRotX = 0.04 + breath * 0.028;
      TARGET.torsoRotY = -0.14 + slow * 0.04;
      TARGET.headRotX = 0.03 - breath * 0.025;
      TARGET.headRotY = 0.1 + slow * 0.07;
      TARGET.rShoulderX = -0.16 + breath * 0.045;
      TARGET.rShoulderZ = -0.18 - breath * 0.02;
      TARGET.rElbowX = -0.42 + breath * 0.04;
      TARGET.lShoulderX = -0.22 - breath * 0.035;
      TARGET.lElbowX = -0.45 + breath * 0.03;
    } else if (activeAnim === 'slash') {
      const cycleDur = 2.4;
      const cycleIndex = Math.floor(animTime / cycleDur);
      const t = (animTime % cycleDur) / cycleDur;
      windBoost = 2.1;

      if (t < 0.22) {
        const p = t / 0.22;
        const ease = p * p * (3 - 2 * p);
        TARGET.pelvisY = 0.94;
        TARGET.torsoRotY = THREE.MathUtils.lerp(-0.14, -0.82, ease);
        TARGET.torsoRotX = 0.12 * ease;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.16, -1.55, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.18, -0.78, ease);
        TARGET.rElbowX = -0.25;
        TARGET.lShoulderX = -0.45;
        TARGET.lShoulderY = 0.55;
      } else if (t < 0.42) {
        if (lastSlashCycle !== cycleIndex * 2) {
          lastSlashCycle = cycleIndex * 2;
          slashEvent = true;
        }
        const p = (t - 0.22) / 0.2;
        const ease = 1 - Math.pow(1 - p, 3);
        TARGET.pelvisY = 0.92;
        TARGET.torsoRotY = THREE.MathUtils.lerp(-0.82, 0.78, ease);
        TARGET.torsoRotX = 0.18;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-1.55, -0.55, ease);
        TARGET.rShoulderY = THREE.MathUtils.lerp(-0.3, 1.05, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.78, 0.35, ease);
        TARGET.rElbowX = -0.15;
        TARGET.rWristX = 0.45;
        TARGET.lShoulderX = 0.15;
        TARGET.lShoulderY = -0.35;
        TARGET.rHipX = -0.24;
        TARGET.rKneeX = 0.34;
        TARGET.lHipX = 0.22;
        TARGET.lKneeX = 0.18;
        trailOpacity = Math.sin(p * Math.PI) * 0.92;
        trailRotZ = THREE.MathUtils.lerp(-1.1, 1.4, ease);
        rig.swordTrail.rotation.x = Math.PI / 2 - 0.32;
      } else if (t < 0.62) {
        if (lastSlashCycle !== cycleIndex * 2 + 1) {
          lastSlashCycle = cycleIndex * 2 + 1;
          slashEvent = true;
        }
        const p = (t - 0.42) / 0.2;
        const ease = 1 - Math.pow(1 - p, 3);
        TARGET.pelvisY = 0.93;
        TARGET.torsoRotY = THREE.MathUtils.lerp(0.78, -0.68, ease);
        TARGET.torsoRotX = 0.08;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.55, -1.15, ease);
        TARGET.rShoulderY = THREE.MathUtils.lerp(1.05, -0.62, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(0.35, -0.82, ease);
        TARGET.rElbowX = -0.2;
        TARGET.rWristX = 0.3;
        TARGET.lShoulderX = -0.55;
        TARGET.lShoulderY = 0.4;
        trailOpacity = Math.sin(p * Math.PI) * 0.85;
        trailRotZ = THREE.MathUtils.lerp(1.4, -1.2, ease);
        rig.swordTrail.rotation.x = Math.PI / 2 + 0.25;
      } else {
        const p = (t - 0.62) / 0.38;
        const ease = p * p * (3 - 2 * p);
        TARGET.pelvisY = THREE.MathUtils.lerp(0.93, 0.98, ease);
        TARGET.torsoRotY = THREE.MathUtils.lerp(-0.68, -0.14, ease);
        TARGET.rShoulderX = THREE.MathUtils.lerp(-1.15, -0.16, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.82, -0.18, ease);
      }
    } else if (activeAnim === 'guard') {
      applyGuardPose(elapsed);
      barrierTarget = 0.92;
      windBoost = 1.45;
    } else if (activeAnim === 'burst') {
      const cycleDur = 3.2;
      const cycleIndex = Math.floor(animTime / cycleDur);
      const t = (animTime % cycleDur) / cycleDur;
      windBoost = 3.0;

      if (t < 0.42) {
        const p = t / 0.42;
        const ease = p * p * (3 - 2 * p);
        burstBoost = ease;
        TARGET.pelvisY = 0.98 + ease * 0.08;
        TARGET.torsoRotX = -0.18 * ease;
        TARGET.torsoRotY = -0.2 * ease;
        TARGET.headRotX = -0.28 * ease;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.16, -2.72, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.18, -0.32, ease);
        TARGET.rElbowX = -0.15;
        TARGET.rWristX = -0.45 * ease;
        TARGET.lShoulderX = -0.35 - ease * 0.4;
        TARGET.lShoulderZ = 0.42 * ease;
        pillarOpacity = ease * 0.72;
      } else if (t < 0.58) {
        if (lastBurstCycle !== cycleIndex) {
          lastBurstCycle = cycleIndex;
          burstSlamEvent = true;
        }
        const p = (t - 0.42) / 0.16;
        const ease = 1 - Math.pow(1 - p, 3);
        burstBoost = 1.0;
        TARGET.pelvisY = THREE.MathUtils.lerp(1.06, 0.82, ease);
        TARGET.torsoRotX = THREE.MathUtils.lerp(-0.18, 0.34, ease);
        TARGET.headRotX = 0.15;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-2.72, -0.35, ease);
        TARGET.rShoulderZ = 0.12;
        TARGET.rElbowX = -0.15;
        TARGET.rWristX = 0.65;
        TARGET.lHipX = -0.32;
        TARGET.lKneeX = 0.52;
        TARGET.rHipX = 0.24;
        TARGET.rKneeX = 0.45;
        pillarOpacity = 1.0;
        shockScale = 0.6 + ease * 2.2;
        shockOpacity = 1.0;
      } else {
        const p = (t - 0.58) / 0.42;
        burstBoost = 1.0 - p;
        TARGET.pelvisY = THREE.MathUtils.lerp(0.82, 0.98, p);
        TARGET.torsoRotX = THREE.MathUtils.lerp(0.34, 0.04, p);
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.35, -0.16, p);
        TARGET.lHipX = THREE.MathUtils.lerp(-0.32, -0.06, p);
        TARGET.lKneeX = THREE.MathUtils.lerp(0.52, 0.1, p);
        TARGET.rHipX = THREE.MathUtils.lerp(0.24, 0.08, p);
        TARGET.rKneeX = THREE.MathUtils.lerp(0.45, 0.06, p);
        pillarOpacity = Math.max(0, 1.0 - p * 1.4);
        shockScale = 2.8 + p * 3.8;
        shockOpacity = Math.max(0, 1.0 - p * 1.25);
      }
    } else if (activeAnim === 'walk') {
      applyWalkPose(elapsed * 4.6, 0.7);
      windBoost = 1.65;
    }

    const dampSpeed = activeAnim === 'slash' || activeAnim === 'burst' ? 14 : 9;
    applyPoseAndFX(
      clampedDt,
      elapsed,
      dampSpeed,
      windBoost,
      burstBoost,
      trailOpacity,
      trailRotZ,
      barrierTarget,
      shockScale,
      shockOpacity,
      pillarOpacity,
    );

    return { burstBoost, slashEvent, burstSlamEvent };
  };

  const updatePlayable = (dt: number, elapsed: number, input: PlayableAnimInput) => {
    const clampedDt = Math.min(dt, 0.05);
    resetNeutralPose();

    let burstBoost = 0;
    let trailOpacity = 0;
    let trailRotZ = 0;
    let barrierTarget = 0;
    let shockScale = 0.2;
    let shockOpacity = 0;
    let pillarOpacity = 0;
    let windBoost = 1.0 + input.moveRatio * 1.25;
    let dampSpeed = 12;

    if (input.action === 'burst') {
      const t = input.actionProgress;
      dampSpeed = 16;
      windBoost = 3.2;
      if (t < 0.36) {
        const p = t / 0.36;
        const ease = p * p * (3 - 2 * p);
        burstBoost = ease;
        TARGET.pelvisY = 0.98 + ease * 0.1;
        TARGET.torsoRotX = -0.2 * ease;
        TARGET.headRotX = -0.28 * ease;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.16, -2.75, ease);
        TARGET.rShoulderZ = -0.32 * ease;
        TARGET.rElbowX = -0.15;
        TARGET.rWristX = -0.45 * ease;
        TARGET.lShoulderX = -0.4 - ease * 0.35;
        TARGET.lShoulderZ = 0.45 * ease;
        pillarOpacity = ease * 0.85;
      } else if (t < 0.56) {
        const p = (t - 0.36) / 0.2;
        const ease = 1 - Math.pow(1 - p, 3);
        burstBoost = 1.0;
        TARGET.pelvisY = THREE.MathUtils.lerp(1.08, 0.8, ease);
        TARGET.torsoRotX = THREE.MathUtils.lerp(-0.2, 0.38, ease);
        TARGET.headRotX = 0.16;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-2.75, -0.32, ease);
        TARGET.rShoulderZ = 0.14;
        TARGET.rElbowX = -0.12;
        TARGET.rWristX = 0.68;
        TARGET.lHipX = -0.34;
        TARGET.lKneeX = 0.54;
        TARGET.rHipX = 0.24;
        TARGET.rKneeX = 0.46;
        pillarOpacity = 1.0;
        shockScale = 0.8 + ease * 3.4;
        shockOpacity = 1.0;
      } else {
        const p = (t - 0.56) / 0.44;
        burstBoost = 1.0 - p;
        TARGET.pelvisY = THREE.MathUtils.lerp(0.8, 0.98, p);
        TARGET.torsoRotX = THREE.MathUtils.lerp(0.38, 0.04, p);
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.32, -0.16, p);
        pillarOpacity = Math.max(0, 1.0 - p * 1.5);
        shockScale = 4.2 + p * 4.5;
        shockOpacity = Math.max(0, 1.0 - p * 1.3);
      }
    } else if (input.action === 'slash1') {
      const t = input.actionProgress;
      dampSpeed = 20;
      windBoost = 2.4;
      if (t < 0.28) {
        const p = t / 0.28;
        TARGET.pelvisY = 0.93;
        TARGET.torsoRotY = THREE.MathUtils.lerp(-0.14, -0.88, p);
        TARGET.rShoulderX = THREE.MathUtils.lerp(-0.16, -1.6, p);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.18, -0.82, p);
        TARGET.rElbowX = -0.22;
      } else {
        const p = (t - 0.28) / 0.72;
        const ease = 1 - Math.pow(1 - p, 3);
        TARGET.pelvisY = 0.91;
        TARGET.torsoRotY = THREE.MathUtils.lerp(-0.88, 0.85, ease);
        TARGET.torsoRotX = 0.2;
        TARGET.rShoulderX = THREE.MathUtils.lerp(-1.6, -0.5, ease);
        TARGET.rShoulderY = THREE.MathUtils.lerp(-0.3, 1.12, ease);
        TARGET.rShoulderZ = THREE.MathUtils.lerp(-0.82, 0.38, ease);
        TARGET.rElbowX = -0.14;
        TARGET.rWristX = 0.48;
        TARGET.lShoulderX = 0.16;
        TARGET.lShoulderY = -0.35;
        TARGET.rHipX = -0.28;
        TARGET.rKneeX = 0.38;
        TARGET.lHipX = 0.24;
        TARGET.lKneeX = 0.2;
        trailOpacity = Math.sin(p * Math.PI) * 0.95;
        trailRotZ = THREE.MathUtils.lerp(-1.2, 1.45, ease);
        rig.swordTrail.rotation.x = Math.PI / 2 - 0.3;
      }
    } else if (input.action === 'slash2') {
      const t = input.actionProgress;
      dampSpeed = 20;
      windBoost = 2.5;
      const ease = 1 - Math.pow(1 - t, 3);
      TARGET.pelvisY = 0.92;
      TARGET.torsoRotY = THREE.MathUtils.lerp(0.85, -0.82, ease);
      TARGET.torsoRotX = 0.12;
      TARGET.rShoulderX = THREE.MathUtils.lerp(-0.5, -1.25, ease);
      TARGET.rShoulderY = THREE.MathUtils.lerp(1.12, -0.78, ease);
      TARGET.rShoulderZ = THREE.MathUtils.lerp(0.38, -0.92, ease);
      TARGET.rElbowX = -0.18;
      TARGET.rWristX = 0.35;
      TARGET.lShoulderX = -0.55;
      TARGET.lShoulderY = 0.45;
      trailOpacity = Math.sin(t * Math.PI) * 0.95;
      trailRotZ = THREE.MathUtils.lerp(1.45, -1.35, ease);
      rig.swordTrail.rotation.x = Math.PI / 2 + 0.24;
    } else if (input.action === 'dash') {
      dampSpeed = 18;
      windBoost = 3.4;
      TARGET.pelvisY = 0.86;
      TARGET.torsoRotX = 0.36;
      TARGET.headRotX = -0.22;
      TARGET.rShoulderX = 0.55;
      TARGET.rShoulderZ = -0.45;
      TARGET.lShoulderX = -0.55;
      TARGET.lElbowX = -0.65;
      TARGET.lHipX = -0.55;
      TARGET.lKneeX = 0.72;
      TARGET.rHipX = 0.48;
      TARGET.rKneeX = 0.35;
    } else if (input.isGuarding) {
      applyGuardPose(elapsed);
      barrierTarget = 0.95;
      windBoost = 1.5;
      dampSpeed = 15;
    } else if (input.moveRatio > 0.05) {
      walkPhase += clampedDt * (5.2 + input.moveRatio * 4.6);
      applyWalkPose(walkPhase, input.moveRatio);
      dampSpeed = 13;
    } else {
      const breath = Math.sin(elapsed * 2.1);
      const slow = Math.sin(elapsed * 1.05);
      TARGET.pelvisY = 0.98 + breath * 0.018;
      TARGET.torsoRotX = 0.04 + breath * 0.028;
      TARGET.torsoRotY = -0.14 + slow * 0.04;
      TARGET.headRotX = 0.03 - breath * 0.025;
      TARGET.headRotY = 0.1 + slow * 0.07;
      TARGET.rShoulderX = -0.16 + breath * 0.045;
      TARGET.lShoulderX = -0.22 - breath * 0.035;
      dampSpeed = 10;
    }

    applyPoseAndFX(
      clampedDt,
      elapsed,
      dampSpeed,
      windBoost,
      burstBoost,
      trailOpacity,
      trailRotZ,
      barrierTarget,
      shockScale,
      shockOpacity,
      pillarOpacity,
    );

    return { burstBoost };
  };

  return { setAnimation, updateInspector, updatePlayable };
}
