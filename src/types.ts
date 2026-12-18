export type AnimationName = 'idle' | 'slash' | 'guard' | 'burst' | 'walk';

export type ShaderMode = 'cel' | 'pbr' | 'metallic';

export type LightingPreset = 'twilight' | 'moonlit' | 'dusk';

export type CameraPreset = 'hero' | 'helm' | 'armaments' | 'rear';

export type GameMode = 'play' | 'inspect';

export interface ShowcaseConfig {
  mode: GameMode;
  animation: AnimationName;
  shaderMode: ShaderMode;
  lightingPreset: LightingPreset;
  cameraPreset: CameraPreset;
  showOutlines: boolean;
  autoRotate: boolean;
  bloomEnabled: boolean;
  soundEnabled: boolean;
}

export interface CombatHudState {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  burstCooldown: number;
  burstMaxCooldown: number;
  dashCooldown: number;
  isGuarding: boolean;
  kills: number;
  combo: number;
  enemiesAlive: number;
  zoneName: string;
  isDead: boolean;
  lastEventText: string;
}
