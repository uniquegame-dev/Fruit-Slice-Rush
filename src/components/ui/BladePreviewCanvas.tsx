import React, { useEffect, useRef } from 'react';
import { drawStyledBladeTrail, getBladeStyle } from '../../game/bladeRenderer';
import { getCosmeticById, type BladeId } from '../../game/cosmeticCatalog';
import type { TrailPoint } from '../../game/types';

interface BladePreviewCanvasProps {
  bladeId: BladeId;
  reducedMotion: boolean;
  className?: string;
}

interface PreviewSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  age: number;
  maxAge: number;
}

/**
 * Interactive swipe preview canvas for the Blade Shop.
 * Runs purely locally, never mutates gameplay stats or rewards, and cancels
 * its requestAnimationFrame loop immediately on unmount.
 */
export const BladePreviewCanvas: React.FC<BladePreviewCanvasProps> = ({
  bladeId,
  reducedMotion,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    bladeId,
    reducedMotion,
    pointerActive: false,
    lastUserSwipeMs: 0,
    seedHoldUntilMs: 0,
    demoTime: 0,
    trail: [] as TrailPoint[],
    sparks: [] as PreviewSpark[],
    lastX: 0,
    lastY: 0,
    sparkAccum: 0,
  });

  useEffect(() => {
    stateRef.current.bladeId = bladeId;
    stateRef.current.reducedMotion = reducedMotion;
    stateRef.current.sparks = [];
    stateRef.current.pointerActive = false;
    stateRef.current.demoTime = 0;
    const now = performance.now();
    // Hold the seeded showcase ribbon cleanly so switching blades never flashes blank.
    stateRef.current.seedHoldUntilMs = now + 750;
    stateRef.current.lastUserSwipeMs = now - 1150;
    const canvas = canvasRef.current;
    if (canvas) {
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 132;
      stateRef.current.trail = buildStaticShowcaseTrail(w, h);
    }
  }, [bladeId, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(120, canvas.clientWidth || 300);
      const h = Math.max(96, canvas.clientHeight || 136);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (stateRef.current.trail.length === 0) {
        stateRef.current.trail = buildStaticShowcaseTrail(w, h);
      }
    };
    resize();

    const pushPoint = (x: number, y: number, speed: number, maxAge = 0.34) => {
      const st = stateRef.current;
      st.trail.push({ x, y, age: 0, maxAge, speed });
      if (st.trail.length > 26) st.trail.shift();

      if (!st.reducedMotion && speed > 180) {
        const meta = getCosmeticById(st.bladeId);
        const style = getBladeStyle(st.bladeId);
        if (meta?.particleKind && meta.particleKind !== 'none' && style.sparkColors.length > 0) {
          if (st.sparks.length < 28 && Math.random() < style.sparkChance * 0.6) {
            st.sparks.push({
              x,
              y,
              vx: (Math.random() - 0.5) * 48,
              vy: (Math.random() - 0.5) * 42 - (meta.particleKind === 'ember' ? 28 : 0),
              r: 1.8 + Math.random() * 1.8,
              color: style.sparkColors[Math.floor(Math.random() * style.sparkColors.length)],
              age: 0,
              maxAge: 0.36,
            });
          }
        }
      }
    };

    const getLocalPos = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onDown = (e: PointerEvent) => {
      const pos = getLocalPos(e);
      stateRef.current.pointerActive = true;
      stateRef.current.seedHoldUntilMs = 0;
      stateRef.current.lastUserSwipeMs = performance.now();
      stateRef.current.lastX = pos.x;
      stateRef.current.lastY = pos.y;
      stateRef.current.trail = [];
      pushPoint(pos.x, pos.y, 450);
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      if (!stateRef.current.pointerActive) return;
      const pos = getLocalPos(e);
      const dist = Math.hypot(pos.x - stateRef.current.lastX, pos.y - stateRef.current.lastY);
      if (dist > 3) {
        stateRef.current.lastUserSwipeMs = performance.now();
        pushPoint(pos.x, pos.y, Math.min(2600, dist * 55));
        stateRef.current.lastX = pos.x;
        stateRef.current.lastY = pos.y;
      }
    };

    const onUp = () => {
      stateRef.current.pointerActive = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    let rafId = 0;
    let lastMs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;
      const st = stateRef.current;
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 136;

      // Subtle background board swatch.
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.72);
      bg.addColorStop(0, '#362318');
      bg.addColorStop(1, '#180f0a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Gentle grid sheen for depth.
      ctx.strokeStyle = 'rgba(255, 240, 214, 0.05)';
      ctx.lineWidth = 1;
      for (let y = 26; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      if (st.reducedMotion) {
        // Static high-clarity ribbon when reduced motion is enabled.
        const showcase = st.trail.length >= 2 ? st.trail : buildStaticShowcaseTrail(w, h);
        drawStyledBladeTrail(ctx, showcase, 1.0, st.bladeId);
      } else {
        // Gentle auto-sweep when idle > 1.8s so players immediately see blade character.
        const idleMs = now - st.lastUserSwipeMs;
        if (!st.pointerActive && idleMs > 1800 && now >= st.seedHoldUntilMs) {
          st.demoTime += dt * 1.35;
          const phase = st.demoTime % (Math.PI * 2);
          const norm = (phase % 2.4) / 2.4;
          if (norm < 0.72) {
            const p = norm / 0.72;
            const eased = p * p * (3 - 2 * p);
            const sx = w * (0.14 + eased * 0.72);
            const sy = h * (0.72 - Math.sin(eased * Math.PI) * 0.34 - eased * 0.24);
            pushPoint(sx, sy, 900, 0.46);
          }
        }

        if (now >= st.seedHoldUntilMs) {
          for (let i = st.trail.length - 1; i >= 0; i--) {
            st.trail[i].age += dt;
            if (st.trail[i].age >= st.trail[i].maxAge) {
              st.trail.splice(i, 1);
            }
          }
        }

        for (let i = st.sparks.length - 1; i >= 0; i--) {
          const sp = st.sparks[i];
          sp.age += dt;
          if (sp.age >= sp.maxAge) {
            st.sparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - sp.age / sp.maxAge);
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        drawStyledBladeTrail(ctx, st.trail, 1.05, st.bladeId);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <div className={`relative rounded-[14px] overflow-hidden border border-[#fff0d6]/16 ${className}`}>
      <canvas
        ref={canvasRef}
        aria-label="Interactive blade trail preview. Swipe to test blade."
        className="w-full h-[132px] block cursor-crosshair touch-none"
      />
      <span className="pointer-events-none absolute bottom-1.5 right-2.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#fff0d6]/62 hud-text-shadow">
        Swipe to test
      </span>
    </div>
  );
};

function buildStaticShowcaseTrail(w: number, h: number): TrailPoint[] {
  const count = 18;
  const pts: TrailPoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = w * (0.14 + t * 0.72);
    const y = h * (0.76 - Math.sin(t * Math.PI * 0.92) * 0.34 - t * 0.18);
    pts.push({
      x,
      y,
      age: (1 - t) * 0.14,
      maxAge: 0.48,
      speed: 900 + t * 400,
    });
  }
  return pts;
}
