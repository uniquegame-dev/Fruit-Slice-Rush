/**
 * Cosmetic Blade Trail Renderer (Phase 06).
 * Preserves the exact seamless tapered ribbon polygon architecture across all
 * 6 blades while adding distinctive colorways and lightweight VFX-capped sparks.
 * Strictly cosmetic — never changes hitboxes or collision behavior.
 */

import { DEFAULT_BLADE_ID, type BladeId } from './cosmeticCatalog';
import type { TrailPoint } from './types';

export interface BladeStyle {
  outerStart: string;
  outerMid: string;
  outerTip: string;
  outerWidth: number;
  innerStart: string;
  innerMid: string;
  innerTip: string;
  innerWidth: number;
  tipColor: string;
  tipRadius: number;
  sparkColors: readonly string[];
  sparkChance: number;
}

export const BLADE_STYLES: Readonly<Record<BladeId, BladeStyle>> = {
  'blade-classic': {
    outerStart: 'rgba(255, 224, 178, 0)',
    outerMid: 'rgba(255, 232, 184, 0.26)',
    outerTip: 'rgba(255, 245, 220, 0.52)',
    outerWidth: 11.5,
    innerStart: 'rgba(255, 255, 255, 0)',
    innerMid: 'rgba(255, 255, 255, 0.65)',
    innerTip: 'rgba(255, 255, 255, 0.98)',
    innerWidth: 4.4,
    tipColor: 'rgba(255, 255, 255, 0.96)',
    tipRadius: 4.2,
    sparkColors: [],
    sparkChance: 0,
  },
  'blade-inferno': {
    outerStart: 'rgba(185, 28, 28, 0)',
    outerMid: 'rgba(234, 88, 12, 0.42)',
    outerTip: 'rgba(249, 115, 22, 0.72)',
    outerWidth: 13,
    innerStart: 'rgba(251, 146, 60, 0)',
    innerMid: 'rgba(253, 224, 71, 0.8)',
    innerTip: 'rgba(255, 251, 235, 0.98)',
    innerWidth: 4.8,
    tipColor: '#fef08a',
    tipRadius: 5.0,
    sparkColors: ['#f97316', '#ef4444', '#fef08a'],
    sparkChance: 0.42,
  },
  'blade-frostbite': {
    outerStart: 'rgba(2, 132, 199, 0)',
    outerMid: 'rgba(56, 189, 248, 0.4)',
    outerTip: 'rgba(125, 211, 252, 0.7)',
    outerWidth: 12.6,
    innerStart: 'rgba(186, 230, 253, 0)',
    innerMid: 'rgba(224, 242, 254, 0.84)',
    innerTip: 'rgba(255, 255, 255, 0.98)',
    innerWidth: 4.6,
    tipColor: '#e0f2fe',
    tipRadius: 4.8,
    sparkColors: ['#38bdf8', '#bae6fd', '#ffffff'],
    sparkChance: 0.32,
  },
  'blade-neon-pulse': {
    outerStart: 'rgba(147, 51, 234, 0)',
    outerMid: 'rgba(168, 85, 247, 0.46)',
    outerTip: 'rgba(34, 211, 238, 0.72)',
    outerWidth: 13.2,
    innerStart: 'rgba(34, 211, 238, 0)',
    innerMid: 'rgba(103, 232, 249, 0.82)',
    innerTip: 'rgba(240, 249, 255, 0.98)',
    innerWidth: 4.7,
    tipColor: '#67e8f9',
    tipRadius: 5.0,
    sparkColors: ['#c084fc', '#22d3ee', '#e0f2fe'],
    sparkChance: 0.28,
  },
  'blade-royal-gold': {
    outerStart: 'rgba(180, 83, 9, 0)',
    outerMid: 'rgba(245, 158, 11, 0.44)',
    outerTip: 'rgba(253, 224, 71, 0.72)',
    outerWidth: 13,
    innerStart: 'rgba(254, 240, 138, 0)',
    innerMid: 'rgba(254, 249, 195, 0.86)',
    innerTip: 'rgba(255, 255, 255, 0.98)',
    innerWidth: 4.8,
    tipColor: '#fef9c3',
    tipRadius: 5.2,
    sparkColors: ['#f59e0b', '#fde047', '#fffbeb'],
    sparkChance: 0.36,
  },
  'blade-cosmic-rift': {
    outerStart: 'rgba(76, 29, 149, 0)',
    outerMid: 'rgba(109, 40, 217, 0.48)',
    outerTip: 'rgba(59, 130, 246, 0.74)',
    outerWidth: 13.8,
    innerStart: 'rgba(129, 140, 248, 0)',
    innerMid: 'rgba(191, 219, 254, 0.85)',
    innerTip: 'rgba(255, 255, 255, 0.98)',
    innerWidth: 4.9,
    tipColor: '#e0e7ff',
    tipRadius: 5.2,
    sparkColors: ['#a78bfa', '#60a5fa', '#ffffff'],
    sparkChance: 0.38,
  },
};

export function getBladeStyle(bladeId: BladeId | undefined): BladeStyle {
  if (bladeId && bladeId in BLADE_STYLES) {
    return BLADE_STYLES[bladeId];
  }
  return BLADE_STYLES[DEFAULT_BLADE_ID];
}

const RIBBON_BUF_CAPACITY = 64;
let ribbonLeftX = new Float32Array(RIBBON_BUF_CAPACITY);
let ribbonLeftY = new Float32Array(RIBBON_BUF_CAPACITY);
let ribbonRightX = new Float32Array(RIBBON_BUF_CAPACITY);
let ribbonRightY = new Float32Array(RIBBON_BUF_CAPACITY);

function ensureRibbonBuffers(n: number): void {
  if (n <= ribbonLeftX.length) return;
  const nextCap = Math.max(n, ribbonLeftX.length * 2);
  ribbonLeftX = new Float32Array(nextCap);
  ribbonLeftY = new Float32Array(nextCap);
  ribbonRightX = new Float32Array(nextCap);
  ribbonRightY = new Float32Array(nextCap);
}

function buildRibbonPolygon(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  maxHalfWidth: number,
  scale: number
): void {
  const n = trail.length;
  if (n < 2) return;

  ensureRibbonBuffers(n);

  for (let i = 0; i < n; i++) {
    const p = trail[i];
    const prev = trail[Math.max(0, i - 1)];
    const next = trail[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;

    const nx = -dy;
    const ny = dx;

    const t = i / (n - 1);
    const life = Math.max(0, 1 - p.age / p.maxAge);
    const speedBoost = 0.78 + Math.min(0.48, p.speed / 2400);
    const taper = Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.88);
    const hw = maxHalfWidth * taper * life * speedBoost * scale;

    ribbonLeftX[i] = p.x + nx * hw;
    ribbonLeftY[i] = p.y + ny * hw;
    ribbonRightX[i] = p.x - nx * hw;
    ribbonRightY[i] = p.y - ny * hw;
  }

  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);
  for (let i = 1; i < n; i++) {
    const prev = i - 1;
    const midX = (ribbonLeftX[prev] + ribbonLeftX[i]) * 0.5;
    const midY = (ribbonLeftY[prev] + ribbonLeftY[i]) * 0.5;
    ctx.quadraticCurveTo(ribbonLeftX[prev], ribbonLeftY[prev], midX, midY);
  }
  const tip = trail[n - 1];
  ctx.lineTo(tip.x, tip.y);
  for (let i = n - 1; i >= 1; i--) {
    const midX = (ribbonRightX[i] + ribbonRightX[i - 1]) * 0.5;
    const midY = (ribbonRightY[i] + ribbonRightY[i - 1]) * 0.5;
    ctx.quadraticCurveTo(ribbonRightX[i], ribbonRightY[i], midX, midY);
  }
  ctx.closePath();
}

export function drawStyledBladeTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  scale: number,
  bladeId: BladeId = DEFAULT_BLADE_ID,
  enableGlow = true
): void {
  const n = trail.length;
  if (n < 2) return;

  const tail = trail[0];
  const tip = trail[n - 1];
  const tipLife = Math.max(0, 1 - tip.age / tip.maxAge);
  if (tipLife < 0.05) return;

  const style = getBladeStyle(bladeId);

  ctx.save();
  ctx.globalAlpha = tipLife;

  if (enableGlow) {
    const outerGrad = ctx.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
    outerGrad.addColorStop(0, style.outerStart);
    outerGrad.addColorStop(0.45, style.outerMid);
    outerGrad.addColorStop(1, style.outerTip);
    buildRibbonPolygon(ctx, trail, style.outerWidth, scale);
    ctx.fillStyle = outerGrad;
    ctx.fill();
  }

  const innerGrad = ctx.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
  innerGrad.addColorStop(0, style.innerStart);
  innerGrad.addColorStop(0.38, style.innerMid);
  innerGrad.addColorStop(1, style.innerTip);
  buildRibbonPolygon(ctx, trail, style.innerWidth, scale);
  ctx.fillStyle = innerGrad;
  ctx.fill();

  if (tipLife > 0.22) {
    const r = style.tipRadius * tipLife * scale;
    ctx.fillStyle = style.tipColor;
    ctx.globalAlpha = tipLife * 0.96;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point star glint for Cosmic Rift & Royal Gold (gated by VFX quality).
    if (enableGlow && (bladeId === 'blade-cosmic-rift' || bladeId === 'blade-royal-gold')) {
      const len = r * 2.4;
      ctx.strokeStyle = style.tipColor;
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.moveTo(tip.x - len, tip.y);
      ctx.lineTo(tip.x + len, tip.y);
      ctx.moveTo(tip.x, tip.y - len);
      ctx.lineTo(tip.x, tip.y + len);
      ctx.stroke();
    }
  }

  ctx.restore();
}
