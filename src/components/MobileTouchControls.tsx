import React, { useRef, useState } from 'react';
import { Swords, Shield, Wind, Zap } from 'lucide-react';
import { CombatHudState } from '../types';

interface MobileTouchControlsProps {
  combat: CombatHudState;
  onMove: (x: number, y: number) => void;
  onSlash: () => void;
  onGuardStart: () => void;
  onGuardEnd: () => void;
  onDash: () => void;
  onSoulBurst: () => void;
}

const STICK_RADIUS = 44;

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  combat,
  onMove,
  onSlash,
  onGuardStart,
  onGuardEnd,
  onDash,
  onSoulBurst,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    // Screen Y down = backward (-1), Y up = forward (+1)
    onMove(dx / STICK_RADIUS, -dy / STICK_RADIUS);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const burstReady = combat.burstCooldown <= 0;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex items-end justify-between px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] select-none">
      {/* Left Thumb: Smooth 360° Virtual Movement Joystick */}
      <div
        ref={padRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickEnd}
        onPointerCancel={handleStickEnd}
        aria-label="Movement Joystick"
        className={`pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border touch-none transition-colors ${
          active
            ? 'border-purple-400/60 bg-[#141026]/85'
            : 'border-white/15 bg-[#120e21]/70'
        }`}
      >
        {/* Subtle cardinal direction ticks */}
        <span className="pointer-events-none absolute top-2.5 h-1.5 w-1.5 rounded-full bg-white/25" />
        <span className="pointer-events-none absolute bottom-2.5 h-1.5 w-1.5 rounded-full bg-white/25" />
        <span className="pointer-events-none absolute left-2.5 h-1.5 w-1.5 rounded-full bg-white/25" />
        <span className="pointer-events-none absolute right-2.5 h-1.5 w-1.5 rounded-full bg-white/25" />

        {/* Thumb Knob */}
        <div
          className="pointer-events-none h-11 w-11 rounded-full border border-purple-300/60 bg-purple-600/85 shadow-lg"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right Thumb: Genshin-Style Ergonomic Combat Arc (All >= 48px touch targets) */}
      <div className="pointer-events-auto relative h-36 w-40 touch-none">
        {/* Soul Burst (Top-Right of arc) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSoulBurst();
          }}
          disabled={!burstReady}
          aria-label="Soul Burst"
          className={`absolute top-0 right-1 flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full border touch-none transition-transform active:scale-95 ${
            burstReady
              ? 'border-purple-300/70 bg-purple-600 text-white shadow-lg'
              : 'border-white/15 bg-[#141026]/85 text-slate-300'
          }`}
        >
          <Zap className="h-5 w-5" />
          {!burstReady && (
            <span className="font-mono-tabular text-[10px] leading-none">
              {combat.burstCooldown.toFixed(0)}s
            </span>
          )}
        </button>

        {/* Phantom Dash (Upper-Left of arc) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onDash();
          }}
          disabled={combat.dashCooldown > 0}
          aria-label="Phantom Dash"
          className="absolute top-6 left-4 flex h-[48px] w-[48px] items-center justify-center rounded-full border border-white/18 bg-[#141026]/90 text-emerald-300 touch-none transition-transform active:scale-95 disabled:opacity-50"
        >
          <Wind className="h-5 w-5" />
        </button>

        {/* Shield Guard Hold (Lower-Left of arc) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onGuardStart();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onGuardEnd();
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            onGuardEnd();
          }}
          aria-label="Shield Guard"
          className={`absolute bottom-1 left-0 flex h-[52px] w-[52px] items-center justify-center rounded-full border touch-none transition-transform active:scale-95 ${
            combat.isGuarding
              ? 'border-sky-300 bg-sky-600 text-white'
              : 'border-white/18 bg-[#141026]/90 text-sky-300'
          }`}
        >
          <Shield className="h-5 w-5" />
        </button>

        {/* Primary Sword Slash Button (Large Bottom-Right Thumb Anchor) */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSlash();
          }}
          aria-label="Sword Slash"
          className="absolute right-0 bottom-0 flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-purple-300/75 bg-purple-700/95 text-white shadow-xl touch-none transition-transform active:scale-95"
        >
          <Swords className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
};
