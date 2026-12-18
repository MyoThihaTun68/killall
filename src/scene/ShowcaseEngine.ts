import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  AnimationName,
  CameraPreset,
  CombatHudState,
  GameMode,
  LightingPreset,
  ShaderMode,
  ShowcaseConfig,
} from '../types';
import { createProceduralTextures } from './textures';
import { createCharacterMaterialLibrary } from './materials';
import { buildDreadguardCharacter } from './characterBuilder';
import { buildOpenWorld, OpenWorldEnvironment } from './openWorldBuilder';
import { createAnimationController, PlayActionType } from './animations';
import { createEnemySystem, EnemySystem } from './enemySystem';
import { soundEffects } from '../utils/audio';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [1.85, 1.95, 3.65], target: [0.0, 1.18, 0.0] },
  helm: { pos: [0.55, 2.02, 1.78], target: [0.0, 1.88, 0.04] },
  armaments: { pos: [-1.45, 1.28, 2.25], target: [0.05, 1.05, 0.18] },
  rear: { pos: [-2.15, 1.85, -3.15], target: [0.0, 1.22, -0.08] },
};

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _prevPlayerPos = new THREE.Vector3();
const _deltaPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export class ShowcaseEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private soulLight: THREE.PointLight;
  private envMap: THREE.Texture;
  private textures: ReturnType<typeof createProceduralTextures>;
  private materials: ReturnType<typeof createCharacterMaterialLibrary>;
  private rig: ReturnType<typeof buildDreadguardCharacter>;
  private world: OpenWorldEnvironment;
  private enemies: EnemySystem;
  private animController: ReturnType<typeof createAnimationController>;
  private playerShadow: THREE.Mesh;
  private playerShadowGeo: THREE.PlaneGeometry;
  private playerShadowMat: THREE.MeshBasicMaterial;

  // Mode & runtime state
  private mode: GameMode;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private cameraTransitionActive = false;
  private bloomEnabled = true;
  private soundEnabled = true;

  // Player Open-World Kinematics & Action Combat State
  private keys = new Set<string>();
  private playerPos = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private moveSpeed = 0;
  private hp = 120;
  private readonly maxHp = 120;
  private stamina = 100;
  private readonly maxStamina = 100;
  private kills = 0;
  private combo = 0;
  private comboResetTimer = 0;
  private isDead = false;
  private lastEventText = '';
  private eventTextTimer = 0;

  private activeAction: PlayActionType = 'none';
  private actionTimer = 0;
  private actionDuration = 0.4;
  private actionHitApplied = false;
  private nextSlashStep: 1 | 2 = 1;
  private comboWindowTimer = 0;
  private burstCooldown = 0;
  private readonly burstMaxCooldown = 7.5;
  private dashCooldown = 0;
  private invulnTimer = 0;
  private rightMouseDown = false;
  private guardButtonHeld = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private cameraShake = 0;

  private onHudUpdate: (state: CombatHudState) => void;
  private hudSyncAccumulator = 0;

  // Event listeners
  private resizeObserver: ResizeObserver;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onBlurBound: () => void;

  constructor(
    container: HTMLElement,
    initialConfig: ShowcaseConfig,
    onHudUpdate: (state: CombatHudState) => void,
  ) {
    this.container = container;
    this.mode = initialConfig.mode;
    this.bloomEnabled = initialConfig.bloomEnabled;
    this.soundEnabled = initialConfig.soundEnabled;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    const isMobileViewport = window.matchMedia('(pointer: coarse)').matches || width < 768;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileViewport ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // WebGL context resilience
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.onContextRestoredBound = () => {
      if (!this.disposed) this.startLoop();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);

    // Scene & Horizon Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#140d28');
    this.scene.fog = new THREE.FogExp2('#26174a', 0.0145);

    // Procedural Studio IBL Environment on every device
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmremGenerator.dispose();

    // Camera & OrbitControls (supports smooth chase follow in Play Mode + full 360° orbit!)
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 190);
    if (this.mode === 'play') {
      this.camera.position.set(0.0, 4.4, 7.6);
    } else {
      const startPreset = CAMERA_PRESETS[initialConfig.cameraPreset];
      this.camera.position.set(...startPreset.pos);
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.35, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = this.mode === 'inspect';
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 14.5;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.autoRotate = !this.isSoftwareGl && initialConfig.autoRotate && this.mode === 'inspect';
    this.controls.autoRotateSpeed = 1.15;
    this.controls.addEventListener('start', () => {
      this.cameraTransitionActive = false;
    });
    this.controls.update();

    // Balanced 3-Point Anime Lighting Rig (Key shadow follows player across the open world!)
    this.keyLight = new THREE.DirectionalLight('#fff4ea', 2.25);
    this.keyLight.position.set(12, 18, 12);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = isMobileViewport ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 52;
    const sd = 18;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.028;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.HemisphereLight('#9487cf', '#231c3a', 1.25);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight('#cbb4ee', 1.05);
    this.rimLight.position.set(-8, 7, -9);
    this.scene.add(this.rimLight);

    this.soulLight = new THREE.PointLight('#c084fc', 0.72, 4.8, 2.0);
    this.soulLight.position.set(0.0, 1.65, 0.72);
    this.scene.add(this.soulLight);

    // Procedural Textures, Materials, Open World, Character Rig & Enemies
    const maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = createProceduralTextures(maxAnisotropy);
    this.materials = createCharacterMaterialLibrary(this.textures);
    this.world = buildOpenWorld(this.textures);
    this.rig = buildDreadguardCharacter(this.materials, this.textures);
    this.enemies = createEnemySystem(
      this.textures,
      this.materials,
      this.world.groundHeightAt,
      this.world.obstacles,
      this.world.playableRadius,
    );
    this.animController = createAnimationController(this.rig, this.materials);

    // Dynamic grounding contact shadow directly beneath the knight on any hill
    this.playerShadowGeo = new THREE.PlaneGeometry(1.7, 1.7);
    this.playerShadowGeo.rotateX(-Math.PI / 2);
    this.playerShadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.playerShadow = new THREE.Mesh(this.playerShadowGeo, this.playerShadowMat);
    this.playerShadow.position.y = 0.025;

    this.scene.add(this.world.group);
    this.scene.add(this.playerShadow);
    this.scene.add(this.rig.root);
    this.scene.add(this.enemies.group);

    // Subtle Post-Processing Bloom Composer (restrained threshold so only tiny bright accents glow)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.14, 0.22, 1.12);
      this.bloomPass.enabled = this.bloomEnabled;
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Apply initial config
    this.setShaderMode(initialConfig.shaderMode);
    this.setOutlinesVisible(initialConfig.showOutlines);
    this.setLightingPreset(initialConfig.lightingPreset);
    this.setAnimation(initialConfig.animation);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Input Listeners for WASD Walk & Action Combat
    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keys.add(e.code);

      if (this.mode !== 'play') return;

      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        this.triggerSlash();
      } else if (e.code === 'KeyE' || e.code === 'KeyQ') {
        e.preventDefault();
        this.triggerSoulBurst();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        this.triggerDash();
      } else if (e.code === 'KeyR' && this.isDead) {
        this.respawnPlayer();
      }
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.onPointerDownBound = (e: PointerEvent) => {
      if (this.mode !== 'play') return;
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) {
        this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      } else if (e.button === 2) {
        this.rightMouseDown = true;
        if (this.soundEnabled) soundEffects.shieldGuard();
      }
    };

    this.onPointerUpBound = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) {
        this.rightMouseDown = false;
      }
      if (this.mode !== 'play') return;
      if (e.button === 0) {
        // Trigger sword slash on quick mouse click (not camera orbit drag!)
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        const dtMs = performance.now() - this.pointerDownPos.time;
        if (dist < 8 && dtMs < 260) {
          this.triggerSlash();
        }
      }
    };

    this.onContextMenuBound = (e: MouseEvent) => {
      if (this.mode === 'play') e.preventDefault();
    };

    this.onBlurBound = () => {
      this.keys.clear();
      this.rightMouseDown = false;
      this.guardButtonHeld = false;
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.pushHudState();
    this.startLoop();
  }

  public setMode(mode: GameMode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.keys.clear();
    this.rightMouseDown = false;
    this.guardButtonHeld = false;
    this.activeAction = 'none';

    if (mode === 'inspect') {
      this.controls.enablePan = true;
      this.controls.minDistance = 1.45;
      this.controls.maxDistance = 9.0;
      this.setCameraPreset('hero');
    } else {
      this.controls.enablePan = false;
      this.controls.autoRotate = false;
      this.controls.minDistance = 2.6;
      this.controls.maxDistance = 14.5;
      // Smoothly pull camera behind the knight for third-person action view
      const backX = this.playerPos.x - Math.sin(this.playerYaw) * 6.8;
      const backZ = this.playerPos.z - Math.cos(this.playerYaw) * 6.8;
      _targetCamPos.set(backX, this.playerPos.y + 4.2, backZ);
      _targetLookAt.set(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z);
      this.cameraTransitionActive = true;
    }
    this.pushHudState();
  }

  public setAnimation(name: AnimationName) {
    this.animController.setAnimation(name);
    if (this.soundEnabled && this.mode === 'inspect') {
      if (name === 'guard') soundEffects.shieldGuard();
      else if (name === 'burst') soundEffects.soulCharge();
    }
  }

  public setShaderMode(mode: ShaderMode) {
    this.materials.setShaderMode(mode);
  }

  public setOutlinesVisible(visible: boolean) {
    this.materials.setOutlinesVisible(visible);
  }

  public setBloomEnabled(enabled: boolean) {
    this.bloomEnabled = enabled;
    if (this.bloomPass) this.bloomPass.enabled = enabled;
  }

  public setAutoRotate(enabled: boolean) {
    this.controls.autoRotate = !this.isSoftwareGl && enabled && this.mode === 'inspect';
  }

  public setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  public setCameraPreset(preset: CameraPreset) {
    const cfg = CAMERA_PRESETS[preset];
    _targetCamPos.set(
      this.playerPos.x + cfg.pos[0],
      this.playerPos.y + cfg.pos[1],
      this.playerPos.z + cfg.pos[2],
    );
    _targetLookAt.set(
      this.playerPos.x + cfg.target[0],
      this.playerPos.y + cfg.target[1],
      this.playerPos.z + cfg.target[2],
    );
    this.cameraTransitionActive = true;
  }

  public setLightingPreset(preset: LightingPreset) {
    this.world.applyLightingPreset(preset);
    if (preset === 'twilight') {
      this.scene.fog = new THREE.FogExp2('#26174a', 0.0145);
      this.keyLight.color.set('#fff4ea');
      this.keyLight.intensity = 2.25;
      this.fillLight.color.set('#9487cf');
      this.fillLight.groundColor.set('#231c3a');
      this.fillLight.intensity = 1.25;
      this.rimLight.color.set('#cbb4ee');
      this.rimLight.intensity = 1.05;
      this.materials.rimUniforms.uRimColor.value.set('#cbb4ee');
      this.materials.rimUniforms.uRimStrength.value = 0.28;
    } else if (preset === 'moonlit') {
      this.scene.fog = new THREE.FogExp2('#15294c', 0.013);
      this.keyLight.color.set('#e6f4fe');
      this.keyLight.intensity = 2.3;
      this.fillLight.color.set('#84c8ec');
      this.fillLight.groundColor.set('#1a253d');
      this.fillLight.intensity = 1.3;
      this.rimLight.color.set('#a5d8f3');
      this.rimLight.intensity = 1.1;
      this.materials.rimUniforms.uRimColor.value.set('#93c5fd');
      this.materials.rimUniforms.uRimStrength.value = 0.32;
    } else {
      this.scene.fog = new THREE.FogExp2('#4d2948', 0.014);
      this.keyLight.color.set('#ffdcb0');
      this.keyLight.intensity = 2.45;
      this.fillLight.color.set('#e8a258');
      this.fillLight.groundColor.set('#2f1c38');
      this.fillLight.intensity = 1.2;
      this.rimLight.color.set('#f095b6');
      this.rimLight.intensity = 1.1;
      this.materials.rimUniforms.uRimColor.value.set('#fbbf24');
      this.materials.rimUniforms.uRimStrength.value = 0.3;
    }
  }

  public setVirtualMove(x: number, y: number) {
    this.virtualMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  // --- COMBAT ACTION TRIGGERS (Callable via Keyboard/Mouse OR HUD Buttons) ---
  public triggerSlash() {
    if (this.mode !== 'play' || this.isDead) return;
    if (this.activeAction === 'burst' || this.activeAction === 'dash') return;
    // Allow quick chaining once current slash passes 65%
    if ((this.activeAction === 'slash1' || this.activeAction === 'slash2') && this.actionTimer < this.actionDuration * 0.65) {
      return;
    }

    // Soft Genshin-style auto-face nearest enemy in melee range!
    const nearestAngle = this.enemies.getNearestEnemyDirection(this.playerPos, 5.2);
    if (nearestAngle !== null) {
      this.playerYaw = nearestAngle;
    }

    const step = this.comboWindowTimer > 0 ? this.nextSlashStep : 1;
    this.activeAction = step === 1 ? 'slash1' : 'slash2';
    this.nextSlashStep = step === 1 ? 2 : 1;
    this.actionDuration = step === 1 ? 0.36 : 0.4;
    this.actionTimer = 0;
    this.actionHitApplied = false;
    this.comboWindowTimer = 0.95;

    if (this.soundEnabled) soundEffects.swordSwing(step - 1);
  }

  public setGuardHeld(held: boolean) {
    if (held && !this.guardButtonHeld && this.soundEnabled) {
      soundEffects.shieldGuard();
    }
    this.guardButtonHeld = held;
  }

  public triggerDash() {
    if (this.mode !== 'play' || this.isDead) return;
    if (this.dashCooldown > 0 || this.stamina < 22 || this.activeAction === 'burst') return;

    this.stamina = Math.max(0, this.stamina - 22);
    this.dashCooldown = 0.72;
    this.invulnTimer = 0.34;
    this.activeAction = 'dash';
    this.actionDuration = 0.28;
    this.actionTimer = 0;
    this.actionHitApplied = true;

    this.enemies.spawnHitSparks(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, '#c084fc', 12);
    if (this.soundEnabled) soundEffects.dashWhoosh();
    this.pushHudState();
  }

  public triggerSoulBurst() {
    if (this.mode !== 'play' || this.isDead) return;
    if (this.burstCooldown > 0 || this.activeAction === 'burst') return;

    this.burstCooldown = this.burstMaxCooldown;
    this.invulnTimer = 0.9;
    this.activeAction = 'burst';
    this.actionDuration = 1.28;
    this.actionTimer = 0;
    this.actionHitApplied = false;
    this.setEventBanner('Abyssal Cataclysm!');

    if (this.soundEnabled) soundEffects.soulCharge();
    this.pushHudState();
  }

  public respawnPlayer() {
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.isDead = false;
    this.combo = 0;
    this.activeAction = 'none';
    this.burstCooldown = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 1.2;
    this.playerPos.set(0, this.world.groundHeightAt(0, 0), 0);
    this.playerYaw = 0;
    this.rig.root.position.copy(this.playerPos);
    this.rig.root.rotation.y = this.playerYaw;
    this.controls.target.set(0, 1.35, 0);
    this.camera.position.set(0, 4.4, 7.6);
    this.enemies.resetAll();
    this.setEventBanner('Returned to Sunken Shrine');
    if (this.soundEnabled) soundEffects.healChime();
    this.pushHudState();
  }

  private setEventBanner(text: string) {
    this.lastEventText = text;
    this.eventTextTimer = 2.0;
  }

  private isGuardingActive(): boolean {
    if (this.mode !== 'play' || this.isDead) return false;
    if (this.activeAction !== 'none') return false;
    return (this.rightMouseDown || this.guardButtonHeld || this.keys.has('KeyK')) && this.stamina > 4;
  }

  private pushHudState() {
    this.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      burstCooldown: Number(this.burstCooldown.toFixed(1)),
      burstMaxCooldown: this.burstMaxCooldown,
      dashCooldown: Number(this.dashCooldown.toFixed(1)),
      isGuarding: this.isGuardingActive(),
      kills: this.kills,
      combo: this.combo,
      enemiesAlive: 0, // updated in tick
      zoneName: this.world.getZoneNameAt(this.playerPos.x, this.playerPos.z),
      isDead: this.isDead,
      lastEventText: this.eventTextTimer > 0 ? this.lastEventText : '',
    });
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updatePlayMode(dt: number) {
    // Timers & stamina recovery
    this.burstCooldown = Math.max(0, this.burstCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
    if (this.eventTextTimer > 0) this.eventTextTimer = Math.max(0, this.eventTextTimer - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }

    const guarding = this.isGuardingActive();
    if (guarding) {
      this.stamina = Math.max(0, this.stamina - 14 * dt);
    } else if (this.activeAction !== 'dash') {
      this.stamina = Math.min(this.maxStamina, this.stamina + 24 * dt);
    }

    // Advance active combat action & resolve melee/AoE hit frames
    let actionProgress = 0;
    if (this.activeAction !== 'none') {
      this.actionTimer += dt;
      actionProgress = THREE.MathUtils.clamp(this.actionTimer / this.actionDuration, 0, 1);

      // Melee Slash Hitbox Frame
      if ((this.activeAction === 'slash1' || this.activeAction === 'slash2') && !this.actionHitApplied && actionProgress >= 0.34) {
        this.actionHitApplied = true;
        const dmg = this.activeAction === 'slash1' ? 32 : 42;
        const res = this.enemies.applyPlayerAttack(this.playerPos, this.playerYaw, 3.25, 0.05, dmg, 6.8);
        if (res.hits > 0) {
          this.combo += res.hits;
          this.comboResetTimer = 3.5;
          this.cameraShake = 0.14;
          if (this.soundEnabled) soundEffects.hitImpact();
        }
        if (res.kills > 0) {
          this.kills += res.kills;
          this.burstCooldown = Math.max(0, this.burstCooldown - 1.2 * res.kills);
          this.setEventBanner(res.kills > 1 ? `Double Vanquish!` : 'Sentinel Vanquished');
          if (this.soundEnabled) soundEffects.enemyDefeat();
        }
      }

      // Soul Burst AoE Slam Frame
      if (this.activeAction === 'burst' && !this.actionHitApplied && actionProgress >= 0.42) {
        this.actionHitApplied = true;
        this.cameraShake = 0.36;
        if (this.soundEnabled) soundEffects.soulBurstSlam();
        const res = this.enemies.applyPlayerAttack(this.playerPos, this.playerYaw, 7.2, -1.0, 95, 13.5);
        this.enemies.spawnHitSparks(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, '#f0abfc', 36);
        if (res.hits > 0) {
          this.combo += res.hits;
          this.comboResetTimer = 4.0;
        }
        if (res.kills > 0) {
          this.kills += res.kills;
          this.setEventBanner(`Cataclysm Vanquish ×${res.kills}`);
          if (this.soundEnabled) soundEffects.enemyDefeat();
        }
      }

      if (this.actionTimer >= this.actionDuration) {
        this.activeAction = 'none';
        this.actionTimer = 0;
        actionProgress = 0;
      }
    }

    // Compute camera-relative WASD / Arrow + Mobile Virtual Joystick movement
    _prevPlayerPos.copy(this.playerPos);
    _moveDir.set(0, 0, 0);
    let inputMag = 0;

    if (!this.isDead) {
      let inputForward = this.virtualMoveY;
      let inputRight = this.virtualMoveX;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

      const rawLen = Math.hypot(inputForward, inputRight);
      if (rawLen > 0.06) {
        inputMag = Math.min(1, rawLen);
        this.camera.getWorldDirection(_camForward);
        _camForward.y = 0;
        if (_camForward.lengthSq() < 0.0001) _camForward.set(0, 0, -1);
        _camForward.normalize();
        _camRight.crossVectors(_camForward, _upAxis).normalize();

        _moveDir
          .addScaledVector(_camForward, inputForward / rawLen)
          .addScaledVector(_camRight, inputRight / rawLen);
        if (_moveDir.lengthSq() > 0.0001) _moveDir.normalize();
      }
    }

    // Apply movement speed based on state (Dash / Run / Guard Walk / Attack Lunge)
    const maxRunSpeed = 7.4;
    if (this.activeAction === 'dash') {
      const dashSpd = 16.5;
      this.playerPos.x += Math.sin(this.playerYaw) * dashSpd * dt;
      this.playerPos.z += Math.cos(this.playerYaw) * dashSpd * dt;
      this.moveSpeed = dashSpd;
    } else if (this.activeAction === 'slash1' || this.activeAction === 'slash2') {
      // Slight forward combat lunge
      const lunge = actionProgress < 0.45 ? 3.2 : 0.4;
      this.playerPos.x += Math.sin(this.playerYaw) * lunge * dt;
      this.playerPos.z += Math.cos(this.playerYaw) * lunge * dt;
      this.moveSpeed = lunge;
    } else if (this.activeAction === 'burst' || this.isDead) {
      this.moveSpeed = 0;
    } else if (inputMag > 0.06 && _moveDir.lengthSq() > 0.001) {
      const targetSpd = (guarding ? 3.1 : maxRunSpeed) * inputMag;
      this.moveSpeed = THREE.MathUtils.damp(this.moveSpeed, targetSpd, 14, dt);
      this.playerPos.x += _moveDir.x * this.moveSpeed * dt;
      this.playerPos.z += _moveDir.z * this.moveSpeed * dt;

      const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
      this.playerYaw = dampAngle(this.playerYaw, targetYaw, 14, dt);
    } else {
      this.moveSpeed = THREE.MathUtils.damp(this.moveSpeed, 0, 14, dt);
    }

    // World obstacle collision & playable perimeter clamping
    const playerRadius = 0.65;
    for (const obs of this.world.obstacles) {
      const dx = this.playerPos.x - obs.x;
      const dz = this.playerPos.z - obs.z;
      const minD = obs.radius + playerRadius;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.0001 && dist < minD) {
        this.playerPos.x = obs.x + (dx / dist) * minD;
        this.playerPos.z = obs.z + (dz / dist) * minD;
      }
    }
    const rCenter = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (rCenter > this.world.playableRadius) {
      const clampScale = this.world.playableRadius / rCenter;
      this.playerPos.x *= clampScale;
      this.playerPos.z *= clampScale;
    }

    // Ground knight cleanly onto rolling terrain heightfield
    this.playerPos.y = this.world.groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.rig.root.position.copy(this.playerPos);
    this.rig.root.rotation.y = this.playerYaw;
    this.playerShadow.position.set(this.playerPos.x, this.playerPos.y + 0.025, this.playerPos.z);

    // Move OrbitControls & Camera together by exact player displacement so user can freely orbit 360° while walking!
    _deltaPos.subVectors(this.playerPos, _prevPlayerPos);
    if (!this.cameraTransitionActive) {
      this.camera.position.add(_deltaPos);
      this.controls.target.set(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z);
    }

    // Subtle impact screen shake decay
    if (this.cameraShake > 0.002) {
      this.controls.target.x += (Math.random() - 0.5) * this.cameraShake;
      this.controls.target.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= Math.exp(-16 * dt);
    } else {
      this.cameraShake = 0;
    }

    // Check Healing Ley-Line Crystals
    if (!this.isDead && this.hp < this.maxHp) {
      for (const hc of this.world.healingCrystals) {
        if (hc.cooldown > 0) continue;
        if (Math.hypot(this.playerPos.x - hc.x, this.playerPos.z - hc.z) < 2.2) {
          hc.cooldown = 16.0;
          this.hp = Math.min(this.maxHp, this.hp + 40);
          this.stamina = this.maxStamina;
          this.enemies.spawnHitSparks(hc.x, hc.baseY, hc.z, '#34d399', 24);
          this.setEventBanner('Ley-Line Crystal Restored +40 HP');
          if (this.soundEnabled) soundEffects.healChime();
          break;
        }
      }
    }

    // Update Knight Animations
    const { burstBoost } = this.animController.updatePlayable(dt, this.elapsed, {
      moveRatio: THREE.MathUtils.clamp(this.moveSpeed / maxRunSpeed, 0, 1),
      isGuarding: guarding,
      action: this.activeAction,
      actionProgress,
    });

    // Update Enemies & Resolve Incoming Hits
    const enemyRes = this.enemies.update(
      dt,
      this.elapsed,
      this.playerPos,
      !this.isDead,
      guarding,
      this.invulnTimer > 0,
      false,
    );

    if (enemyRes.playerHitDamage > 0 && !this.isDead) {
      this.hp = Math.max(0, this.hp - enemyRes.playerHitDamage);
      if (enemyRes.blockedHit) {
        this.cameraShake = 0.1;
        this.setEventBanner('Shield Ward Blocked!');
        if (this.soundEnabled) soundEffects.parryBlock();
      } else {
        this.cameraShake = 0.22;
        if (this.soundEnabled) soundEffects.playerHurt();
      }
      if (this.hp <= 0) {
        this.isDead = true;
        this.activeAction = 'none';
        this.setEventBanner('Fallen in Battle — Press R to Respawn');
      }
    }

    // Update HUD at ~15 Hz
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.065) {
      this.hudSyncAccumulator = 0;
      this.onHudUpdate({
        hp: Math.ceil(this.hp),
        maxHp: this.maxHp,
        stamina: Math.round(this.stamina),
        maxStamina: this.maxStamina,
        burstCooldown: Number(this.burstCooldown.toFixed(1)),
        burstMaxCooldown: this.burstMaxCooldown,
        dashCooldown: Number(this.dashCooldown.toFixed(1)),
        isGuarding: guarding,
        kills: this.kills,
        combo: this.combo,
        enemiesAlive: enemyRes.enemiesAlive,
        zoneName: this.world.getZoneNameAt(this.playerPos.x, this.playerPos.z),
        isDead: this.isDead,
        lastEventText: this.eventTextTimer > 0 ? this.lastEventText : '',
      });
    }

    return burstBoost;
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Smooth camera preset interpolation when active
    if (this.cameraTransitionActive) {
      const k = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(_targetCamPos, k);
      this.controls.target.lerp(_targetLookAt, k);
      if (
        this.camera.position.distanceToSquared(_targetCamPos) < 0.0009 &&
        this.controls.target.distanceToSquared(_targetLookAt) < 0.0009
      ) {
        this.camera.position.copy(_targetCamPos);
        this.controls.target.copy(_targetLookAt);
        this.cameraTransitionActive = false;
      }
    }

    let burstBoost = 0;
    if (this.mode === 'play') {
      burstBoost = this.updatePlayMode(dt);
    } else {
      const res = this.animController.updateInspector(dt, this.elapsed);
      burstBoost = res.burstBoost;
      if (this.soundEnabled) {
        if (res.slashEvent) soundEffects.swordSwing(0);
        if (res.burstSlamEvent) soundEffects.soulBurstSlam();
      }
      this.enemies.update(dt, this.elapsed, this.playerPos, false, false, true, true);
      this.playerShadow.position.set(this.playerPos.x, this.playerPos.y + 0.025, this.playerPos.z);
    }

    this.controls.update();
    this.world.update(this.elapsed, dt, this.playerPos, burstBoost);

    // Keep shadow frustum & soul point light centered cleanly on the knight anywhere in the open world!
    this.keyLight.position.set(this.playerPos.x + 12, this.playerPos.y + 18, this.playerPos.z + 12);
    this.keyLight.target.position.copy(this.playerPos);
    this.keyLight.target.updateMatrixWorld();

    this.soulLight.position.set(
      this.playerPos.x + Math.sin(this.playerYaw) * 0.6,
      this.playerPos.y + 1.65,
      this.playerPos.z + Math.cos(this.playerYaw) * 0.6,
    );
    this.soulLight.intensity = 0.68 + Math.sin(this.elapsed * 5.2) * 0.12 + burstBoost * 1.4;

    if (this.composer && this.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop() {
    this.clock.start();
    this.tick();
  }

  private stopLoop() {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  public dispose() {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.controls.dispose();
    this.rig.dispose();
    this.world.dispose();
    this.enemies.dispose();
    this.playerShadowGeo.dispose();
    this.playerShadowMat.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envMap.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
