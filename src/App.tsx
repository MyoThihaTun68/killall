import { useEffect, useRef, useState } from 'react';
import {
  AnimationName,
  CameraPreset,
  CombatHudState,
  GameMode,
  LightingPreset,
  ShaderMode,
  ShowcaseConfig,
} from './types';
import { ShowcaseEngine } from './scene/ShowcaseEngine';
import { InspectorHUD } from './components/InspectorHUD';

const INITIAL_CONFIG: ShowcaseConfig = {
  mode: 'play',
  animation: 'idle',
  shaderMode: 'cel',
  lightingPreset: 'twilight',
  cameraPreset: 'hero',
  showOutlines: true,
  autoRotate: false,
  bloomEnabled: false,
  soundEnabled: true,
};

const INITIAL_COMBAT: CombatHudState = {
  hp: 120,
  maxHp: 120,
  stamina: 100,
  maxStamina: 100,
  burstCooldown: 0,
  burstMaxCooldown: 7.5,
  dashCooldown: 0,
  isGuarding: false,
  kills: 0,
  combo: 0,
  enemiesAlive: 10,
  zoneName: 'Sunken Shrine Sanctuary',
  isDead: false,
  lastEventText: '',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ShowcaseEngine | null>(null);
  const modeRef = useRef<GameMode>(INITIAL_CONFIG.mode);

  const [config, setConfig] = useState<ShowcaseConfig>(INITIAL_CONFIG);
  const [combat, setCombat] = useState<CombatHudState>(INITIAL_COMBAT);
  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
  });

  useEffect(() => {
    modeRef.current = config.mode;
  }, [config.mode]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);
    };
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Mount Three.js Open-World & Showcase Engine once into isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    try {
      const engine = new ShowcaseEngine(container, INITIAL_CONFIG, (nextHud) => {
        setCombat(nextHud);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError('WebGL2 is unavailable in this browser environment.');
      return undefined;
    }
  }, []);

  // Keyboard shortcuts: H hides/shows dock, 1-5 trigger animations in 360° Showcase mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (modeRef.current === 'inspect') {
        if (e.key === '1') handleChangeAnimation('idle');
        else if (e.key === '2') handleChangeAnimation('slash');
        else if (e.key === '3') handleChangeAnimation('guard');
        else if (e.key === '4') handleChangeAnimation('burst');
        else if (e.key === '5') handleChangeAnimation('walk');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleChangeMode = (mode: GameMode) => {
    setConfig((prev) => ({ ...prev, mode }));
    engineRef.current?.setMode(mode);
  };

  const handleChangeAnimation = (animation: AnimationName) => {
    setConfig((prev) => ({ ...prev, animation }));
    engineRef.current?.setAnimation(animation);
  };

  const handleChangeShader = (shaderMode: ShaderMode) => {
    setConfig((prev) => ({ ...prev, shaderMode }));
    engineRef.current?.setShaderMode(shaderMode);
  };

  const handleChangeLighting = (lightingPreset: LightingPreset) => {
    setConfig((prev) => ({ ...prev, lightingPreset }));
    engineRef.current?.setLightingPreset(lightingPreset);
  };

  const handleChangeCamera = (cameraPreset: CameraPreset) => {
    setConfig((prev) => ({ ...prev, cameraPreset }));
    engineRef.current?.setCameraPreset(cameraPreset);
  };

  const handleToggleOutlines = () => {
    setConfig((prev) => {
      const next = !prev.showOutlines;
      engineRef.current?.setOutlinesVisible(next);
      return { ...prev, showOutlines: next };
    });
  };

  const handleToggleBloom = () => {
    setConfig((prev) => {
      const next = !prev.bloomEnabled;
      engineRef.current?.setBloomEnabled(next);
      return { ...prev, bloomEnabled: next };
    });
  };

  const handleToggleAutoRotate = () => {
    setConfig((prev) => {
      const next = !prev.autoRotate;
      engineRef.current?.setAutoRotate(next);
      return { ...prev, autoRotate: next };
    });
  };

  const handleToggleSound = () => {
    setConfig((prev) => {
      const next = !prev.soundEnabled;
      engineRef.current?.setSoundEnabled(next);
      return { ...prev, soundEnabled: next };
    });
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0b0914] touch-none">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Graceful Fallback if WebGL fails */}
      {webglError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0e0b1a] p-6 text-center">
          <img
            src="/assets/aistudio/image_04a2abf6.png"
            alt="Dreadguard Revenant"
            referrerPolicy="no-referrer"
            className="h-44 w-44 rounded-2xl border border-white/10 object-contain"
          />
          <p className="text-sm text-slate-300">{webglError}</p>
        </div>
      )}

      {/* Open-World Action & 360° Inspector HUD */}
      {!webglError && (
        <InspectorHUD
          config={config}
          combat={combat}
          isMobile={isMobile}
          dockOpen={dockOpen}
          onToggleDock={() => setDockOpen((prev) => !prev)}
          onChangeMode={handleChangeMode}
          onChangeAnimation={handleChangeAnimation}
          onChangeShader={handleChangeShader}
          onChangeLighting={handleChangeLighting}
          onChangeCamera={handleChangeCamera}
          onToggleOutlines={handleToggleOutlines}
          onToggleBloom={handleToggleBloom}
          onToggleAutoRotate={handleToggleAutoRotate}
          onToggleSound={handleToggleSound}
          onVirtualMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
          onSlash={() => engineRef.current?.triggerSlash()}
          onGuardStart={() => engineRef.current?.setGuardHeld(true)}
          onGuardEnd={() => engineRef.current?.setGuardHeld(false)}
          onDash={() => engineRef.current?.triggerDash()}
          onSoulBurst={() => engineRef.current?.triggerSoulBurst()}
          onRespawn={() => engineRef.current?.respawnPlayer()}
        />
      )}
    </main>
  );
}
