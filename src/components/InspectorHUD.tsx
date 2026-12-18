import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  RotateCw,
  BookOpen,
  X,
  Sparkles,
  Sun,
  Camera,
  Swords,
  Shield,
  Zap,
  Wind,
  Compass,
  Eye,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AnimationName,
  CameraPreset,
  CombatHudState,
  GameMode,
  LightingPreset,
  ShaderMode,
  ShowcaseConfig,
} from '../types';
import { MobileTouchControls } from './MobileTouchControls';

interface InspectorHUDProps {
  config: ShowcaseConfig;
  combat: CombatHudState;
  isMobile: boolean;
  dockOpen: boolean;
  onToggleDock: () => void;
  onChangeMode: (mode: GameMode) => void;
  onChangeAnimation: (anim: AnimationName) => void;
  onChangeShader: (mode: ShaderMode) => void;
  onChangeLighting: (preset: LightingPreset) => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onToggleOutlines: () => void;
  onToggleBloom: () => void;
  onToggleAutoRotate: () => void;
  onToggleSound: () => void;
  onVirtualMove: (x: number, y: number) => void;
  onSlash: () => void;
  onGuardStart: () => void;
  onGuardEnd: () => void;
  onDash: () => void;
  onSoulBurst: () => void;
  onRespawn: () => void;
}

type DockTab = 'action' | 'shading' | 'camera';

const ANIMATION_OPTIONS: { id: AnimationName; label: string }[] = [
  { id: 'idle', label: 'Idle Stance' },
  { id: 'slash', label: 'Slash Combo' },
  { id: 'guard', label: 'Shield Guard' },
  { id: 'burst', label: 'Soul Burst' },
  { id: 'walk', label: 'Vanguard Walk' },
];

const SHADER_OPTIONS: { id: ShaderMode; label: string }[] = [
  { id: 'cel', label: 'Cel Anime' },
  { id: 'pbr', label: 'Stylized PBR' },
  { id: 'metallic', label: 'Dark Metallic' },
];

const LIGHTING_OPTIONS: { id: LightingPreset; label: string; swatch: string }[] = [
  { id: 'twilight', label: 'Twilight', swatch: '#a855f7' },
  { id: 'moonlit', label: 'Moonlit', swatch: '#38bdf8' },
  { id: 'dusk', label: 'Golden Dusk', swatch: '#f59e0b' },
];

const CAMERA_OPTIONS: { id: CameraPreset; label: string }[] = [
  { id: 'hero', label: 'Hero 3/4' },
  { id: 'helm', label: 'Helm & Visor' },
  { id: 'armaments', label: 'Blade & Shield' },
  { id: 'rear', label: 'Cape & Back' },
];

const STATS = [
  { label: 'Vitality', value: '14,820', pct: 86 },
  { label: 'Attack', value: '1,145', pct: 82 },
  { label: 'Defense', value: '980', pct: 91 },
  { label: 'Soul Mastery', value: '342', pct: 78 },
];

export const InspectorHUD: React.FC<InspectorHUDProps> = ({
  config,
  combat,
  isMobile,
  dockOpen,
  onToggleDock,
  onChangeMode,
  onChangeAnimation,
  onChangeShader,
  onChangeLighting,
  onChangeCamera,
  onToggleOutlines,
  onToggleBloom,
  onToggleAutoRotate,
  onToggleSound,
  onVirtualMove,
  onSlash,
  onGuardStart,
  onGuardEnd,
  onDash,
  onSoulBurst,
  onRespawn,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('action');
  const [dossierOpen, setDossierOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const hpPct = Math.max(0, Math.min(100, (combat.hp / combat.maxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (combat.stamina / combat.maxStamina) * 100));
  const burstReady = combat.burstCooldown <= 0;
  const burstReadyPct = burstReady
    ? 100
    : Math.max(0, Math.min(100, ((combat.burstMaxCooldown - combat.burstCooldown) / combat.burstMaxCooldown) * 100));

  const showBottomDock = !isMobile || config.mode === 'inspect';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Top-Left Character & Combat Status Header */}
      <header className="pointer-events-auto fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3.5 sm:top-5 sm:left-6 flex flex-col gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="font-display text-base sm:text-2xl font-bold tracking-wide text-slate-50 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] whitespace-nowrap">
            Dreadguard Revenant
          </h1>

          {/* Desktop Mode Switcher & Lore */}
          {!isMobile && (
            <>
              <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-[#120e21]/95 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onChangeMode('play');
                    setActiveTab('action');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.mode === 'play'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Open World</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeMode('inspect');
                    setActiveTab('action');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.mode === 'inspect'
                      ? 'bg-purple-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>360° Showcase</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDossierOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#120e21]/95 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-purple-400/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-purple-300" />
                <span>Lore</span>
              </button>
            </>
          )}
        </div>

        {/* Clean Unboxed Metadata Line */}
        <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-300 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
          <span className="max-w-[140px] truncate sm:max-w-none">{combat.zoneName}</span>
          <span aria-hidden="true">·</span>
          {config.mode === 'play' ? (
            <>
              <span className="font-mono-tabular whitespace-nowrap">
                {isMobile ? `${combat.kills} KO` : `Vanquished: ${combat.kills}`}
              </span>
              {combat.combo > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular font-semibold text-purple-300 whitespace-nowrap">
                    {combat.combo}x
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="whitespace-nowrap">
              {isMobile ? 'Drag Orbit · Pinch Zoom' : 'Drag to Orbit · Scroll to Zoom'}
            </span>
          )}
        </div>

        {/* Compact HP & Stamina Bars (Play Mode Only) */}
        {config.mode === 'play' && (
          <div className="mt-0.5 flex w-40 sm:w-64 flex-col gap-1 sm:gap-1.5 rounded-xl border border-white/10 bg-[#110d1f]/88 px-2.5 py-1.5 sm:px-3 sm:py-2.5">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
              <span className="font-medium text-slate-300">HP</span>
              <span className="font-mono-tabular font-medium text-slate-100">
                {combat.hp}/{combat.maxHp}
              </span>
            </div>
            <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>

            <div className="h-1 sm:h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-100"
                style={{ width: `${stamPct}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {/* Compact Top-Right Mobile Action Controls (>=44px touch targets) */}
      {isMobile && (
        <div className="pointer-events-auto fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChangeMode(config.mode === 'play' ? 'inspect' : 'play');
              setActiveTab('action');
            }}
            aria-label={config.mode === 'play' ? 'Switch to 360 Showcase' : 'Switch to Open World'}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/14 bg-[#120e21]/92 px-3 text-xs font-semibold text-slate-100 active:scale-95 whitespace-nowrap"
          >
            {config.mode === 'play' ? (
              <>
                <Eye className="h-4 w-4 text-purple-300" />
                <span>360°</span>
              </>
            ) : (
              <>
                <Compass className="h-4 w-4 text-purple-300" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open visual and audio settings"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/14 bg-[#120e21]/92 text-slate-100 active:scale-95"
          >
            <SlidersHorizontal className="h-4 w-4 text-purple-300" />
          </button>
        </div>
      )}

      {/* Brief Combat Event Notification (Top Center, non-blocking) */}
      {config.mode === 'play' && combat.lastEventText && !combat.isDead && (
        <div className="pointer-events-none fixed top-[max(4.75rem,env(safe-area-inset-top))] sm:top-6 left-1/2 -translate-x-1/2">
          <div className="rounded-xl border border-purple-400/35 bg-[#120d22]/92 px-3.5 py-1 sm:px-4 sm:py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide text-purple-100 shadow-lg whitespace-nowrap">
            {combat.lastEventText}
          </div>
        </div>
      )}

      {/* Mobile Touch Thumbstick & Genshin-Style Combat Arc (Play Mode) */}
      {isMobile && config.mode === 'play' && !combat.isDead && (
        <MobileTouchControls
          combat={combat}
          onMove={onVirtualMove}
          onSlash={onSlash}
          onGuardStart={onGuardStart}
          onGuardEnd={onGuardEnd}
          onDash={onDash}
          onSoulBurst={onSoulBurst}
        />
      )}

      {/* Fallen Respawn Overlay */}
      {config.mode === 'play' && combat.isDead && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-black/65 p-6">
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-rose-500/35 bg-[#140e24] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-rose-200">Fallen in Battle</h2>
            <p className="text-sm text-slate-300">
              The ruined sentinels overwhelmed your guard. Return to the Sunken Shrine and continue the fight.
            </p>
            <button
              type="button"
              onClick={onRespawn}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-500 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isMobile ? 'Respawn at Shrine' : 'Respawn at Shrine (R)'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Desktop always; Mobile in 360° Showcase mode) */}
      {showBottomDock && (
      <div
        className={`pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-5 left-1/2 w-[min(900px,95vw)] -translate-x-1/2 transition-transform duration-300 ease-out ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%+28px)]'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={dockOpen}
            className="inline-flex items-center gap-1.5 rounded-t-xl border border-b-0 border-white/12 bg-[#110d1f]/95 px-4 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:text-white whitespace-nowrap cursor-pointer"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-purple-300" />
                <span>{isMobile ? 'Hide Controls' : 'Hide Controls (H)'}</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-purple-300" />
                <span>{isMobile ? 'Show Controls' : 'Show Controls (H)'}</span>
              </>
            )}
          </button>
        </div>

        {/* Main Horizontal Dock Surface (Solid dark obsidian surface, zero backdrop-blur over WebGL) */}
        <div className="rounded-2xl border border-white/12 bg-[#110d1f]/95 p-2.5 sm:p-3 shadow-[0_18px_48px_rgba(0,0,0,0.65)]">
          <div className="mb-2.5 sm:mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#1a1430] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('action')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'action' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Swords className="h-3.5 w-3.5" />
                <span>{config.mode === 'play' ? 'Combat & Controls' : 'Animations'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('shading')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'shading' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Shading &amp; FX</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('camera')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'camera' ? 'bg-purple-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{config.mode === 'play' ? 'World Lighting' : 'Lighting & Camera'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {config.mode === 'play' ? (
                <span className="hidden text-xs text-slate-400 sm:inline">
                  WASD Walk · Drag Mouse Orbit
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onToggleAutoRotate}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.autoRotate
                      ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                      : 'border-white/10 bg-[#1a1430] text-slate-300 hover:text-white'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Turntable</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleSound}
                aria-label={config.soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#1a1430] text-slate-200 transition-colors hover:border-purple-400/50 hover:text-white cursor-pointer"
              >
                {config.soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-purple-300" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-500" />
                )}
              </button>
            </div>
          </div>

          {/* Tab 1: Live Action Combat Bar (Play Mode) OR Animation Loop Switcher (Inspect Mode) */}
          {activeTab === 'action' && config.mode === 'play' && (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onSlash}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#1a1430] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-purple-400/60 hover:bg-[#241b42] whitespace-nowrap cursor-pointer"
              >
                <Swords className="h-4 w-4 text-purple-300" />
                <span>Sword Slash</span>
                <span className="font-mono-tabular text-[11px] text-slate-400">Click / Space</span>
              </button>

              <button
                type="button"
                onPointerDown={onGuardStart}
                onPointerUp={onGuardEnd}
                onPointerLeave={onGuardEnd}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  combat.isGuarding
                    ? 'border-purple-400 bg-purple-600 text-white'
                    : 'border-white/12 bg-[#1a1430] text-slate-100 hover:border-purple-400/60 hover:bg-[#241b42]'
                }`}
              >
                <Shield className="h-4 w-4 text-sky-300" />
                <span>Shield Guard</span>
                <span className="font-mono-tabular text-[11px] text-slate-400">RMB / K</span>
              </button>

              <button
                type="button"
                onClick={onDash}
                disabled={combat.dashCooldown > 0}
                className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#1a1430] px-4 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-purple-400/60 hover:bg-[#241b42] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Wind className="h-4 w-4 text-emerald-300" />
                <span>Phantom Dash</span>
                <span className="font-mono-tabular text-[11px] text-slate-400">Shift</span>
              </button>

              <button
                type="button"
                onClick={onSoulBurst}
                disabled={!burstReady}
                className={`relative overflow-hidden inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  burstReady
                    ? 'border-purple-400/70 bg-purple-600 text-white hover:bg-purple-500'
                    : 'border-white/10 bg-[#1a1430] text-slate-300'
                }`}
              >
                {!burstReady && (
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 bg-purple-600/35"
                    style={{ width: `${burstReadyPct}%` }}
                  />
                )}
                <Zap className="relative h-4 w-4 text-fuchsia-200" />
                <span className="relative">Soul Burst</span>
                <span className="relative font-mono-tabular text-[11px] text-purple-100/80">
                  {burstReady ? 'E / Q' : `${combat.burstCooldown.toFixed(1)}s`}
                </span>
              </button>
            </div>
          )}

          {activeTab === 'action' && config.mode === 'inspect' && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {ANIMATION_OPTIONS.map((anim) => {
                const active = config.animation === anim.id;
                return (
                  <button
                    key={anim.id}
                    type="button"
                    onClick={() => onChangeAnimation(anim.id)}
                    className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-purple-400/70 bg-purple-600 text-white'
                        : 'border-white/10 bg-[#1a1430] text-slate-200 hover:border-purple-400/40 hover:bg-[#231b40]'
                    }`}
                  >
                    {anim.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 2: Shading & FX */}
          {activeTab === 'shading' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400 whitespace-nowrap">Render Style</span>
                <div className="flex items-center gap-1 rounded-lg bg-[#1a1430] p-1">
                  {SHADER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeShader(opt.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.shaderMode === opt.id
                          ? 'bg-purple-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleOutlines}
                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.showOutlines
                      ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                      : 'border-white/10 bg-[#1a1430] text-slate-400 hover:text-white'
                  }`}
                >
                  Ink Outlines: {config.showOutlines ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onToggleBloom}
                  className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    config.bloomEnabled
                      ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                      : 'border-white/10 bg-[#1a1430] text-slate-400 hover:text-white'
                  }`}
                >
                  Soft Glow: {config.bloomEnabled ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: World Lighting & Camera Presets */}
          {activeTab === 'camera' && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sun className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <div className="flex items-center gap-1 rounded-lg bg-[#1a1430] p-1">
                  {LIGHTING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeLighting(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.lightingPreset === opt.id
                          ? 'bg-purple-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.swatch }}
                        aria-hidden="true"
                      />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {config.mode === 'inspect' && (
                <div className="flex items-center gap-1.5">
                  {CAMERA_OPTIONS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onChangeCamera(cam.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.cameraPreset === cam.id
                          ? 'border-purple-400/70 bg-purple-600 text-white'
                          : 'border-white/10 bg-[#1a1430] text-slate-300 hover:text-white'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {/* Collapsed Dock Restore Handle */}
      {showBottomDock && !dockOpen && (
        <button
          type="button"
          onClick={onToggleDock}
          className="pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:bottom-4 left-1/2 -translate-x-1/2 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#110d1f]/95 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-purple-400/50 hover:text-white whitespace-nowrap cursor-pointer"
        >
          <ChevronUp className="h-3.5 w-3.5 text-purple-300" />
          <span>{isMobile ? 'Show Controls' : 'Show Controls (H)'}</span>
        </button>
      )}

      {/* Mobile Settings & Style Bottom Sheet */}
      {mobileMenuOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-end justify-center bg-black/65 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/14 bg-[#120e21] p-4 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="font-display text-base font-bold text-white">Graphics &amp; Options</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close options"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#1a1430] text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3.5">
              {/* Render Style */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-400">Render Style</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {SHADER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeShader(opt.id)}
                      className={`min-h-[44px] rounded-xl border px-2 text-xs font-medium transition-colors ${
                        config.shaderMode === opt.id
                          ? 'border-purple-400/70 bg-purple-600 text-white'
                          : 'border-white/10 bg-[#1a1430] text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* World Lighting */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-400">World Lighting</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {LIGHTING_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeLighting(opt.id)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium transition-colors ${
                        config.lightingPreset === opt.id
                          ? 'border-purple-400/70 bg-purple-600 text-white'
                          : 'border-white/10 bg-[#1a1430] text-slate-300'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: opt.swatch }}
                        aria-hidden="true"
                      />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleOutlines}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium ${
                    config.showOutlines
                      ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                      : 'border-white/10 bg-[#1a1430] text-slate-400'
                  }`}
                >
                  Ink Outlines: {config.showOutlines ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onToggleBloom}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-medium ${
                    config.bloomEnabled
                      ? 'border-purple-400/60 bg-purple-600/25 text-purple-100'
                      : 'border-white/10 bg-[#1a1430] text-slate-400'
                  }`}
                >
                  Soft Glow: {config.bloomEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onToggleSound}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1a1430] px-3 text-xs font-medium text-slate-200"
                >
                  {config.soundEnabled ? (
                    <Volume2 className="h-4 w-4 text-purple-300" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-slate-500" />
                  )}
                  <span>Sound: {config.soundEnabled ? 'On' : 'Off'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setDossierOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1a1430] px-3 text-xs font-medium text-slate-200"
                >
                  <BookOpen className="h-4 w-4 text-purple-300" />
                  <span>Character Lore</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Optional On-Demand Lore & Reference Comparison Modal */}
      {dossierOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 sm:p-6"
          onClick={() => setDossierOpen(false)}
        >
          <div
            className="max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/12 bg-[#120e21] p-5 sm:p-6 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Dreadguard Revenant</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Oathbound Sentinel of the Sunken Shrine · Playable 3D Open-World Action Build
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDossierOpen(false)}
                aria-label="Close dossier"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 bg-[#1c1633] text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[160px_1fr]">
              <div className="mx-auto flex w-36 flex-col gap-2 sm:mx-0 sm:w-auto">
                <div className="overflow-hidden rounded-xl border border-white/12 bg-[#19142c] p-2">
                  <img
                    src="/assets/aistudio/image_04a2abf6.png"
                    alt="Original 2D knight reference sprite"
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full rounded-lg object-contain"
                  />
                </div>
                <span className="text-center text-[11px] text-slate-400">Original Reference Design</span>
              </div>

              <div className="flex flex-col justify-between gap-4">
                <p className="text-sm leading-relaxed text-slate-300">
                  {isMobile
                    ? 'Use the left thumbstick to explore the highland ruins, drag the screen to orbit the camera, and tap the right-hand combat arc to Slash, Guard, Dash, and unleash Soul Burst.'
                    : 'Explore the rolling highland ruins with WASD, chain melee sword slashes with Click or Space, raise your Skull Heater Shield with Right-Click or K to parry sentinels, phantom-dash with Shift, and unleash Abyssal Cataclysm with E or Q.'}
                </p>

                <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
                  {STATS.map((s) => (
                    <div key={s.label} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">{s.label}</span>
                        <span className="font-mono-tabular font-medium text-slate-100">{s.value}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-purple-500" style={{ width: `${s.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
