import { drawProceduralBackground } from './backgroundRenderer';
import { drawStyledBladeTrail } from './bladeRenderer';
import { drawBomb } from './bombRenderer';
import {
  DEFAULT_BACKGROUND_ID,
  DEFAULT_BLADE_ID,
  type BackgroundId,
  type BladeId,
} from './cosmeticCatalog';
import { drawFruitHalf, drawWholeFruit } from './fruitRenderer';
import type { EffectsPool } from './particles';
import { drawPowerUp } from './powerUpRenderer';
import { getCachedSplatCanvas } from './splatCache';
import {
  WOOD_BOARD_IMAGE_PATH,
  type FruitEntity,
  type FruitHalf,
  type GameBounds,
  type TrailPoint,
} from './types';

export interface RenderState {
  fruits: FruitEntity[];
  halves: FruitHalf[];
  trail: TrailPoint[];
  effects: EffectsPool;
  bounds: GameBounds;
  shakeX: number;
  shakeY: number;
  missFlashAlpha: number;
  explosionFlashAlpha: number;
  criticalFlashAlpha: number;
  freezeActiveAlpha?: number;
  frenzyActiveAlpha?: number;
  shieldFlashAlpha?: number;
  enableEdgeGlow?: boolean;
  enableBladeGlow?: boolean;
  enableDropShadows?: boolean;
  bladeId?: BladeId;
  backgroundId?: BackgroundId;
}

type VignetteKind = 'freeze' | 'frenzy' | 'shield' | 'critical' | 'miss';

const VIGNETTE_SPECS: Readonly<
  Record<
    VignetteKind,
    { innerRatio: number; outerRatio: number; innerColor: string; outerColor: string }
  >
> = {
  freeze: {
    innerRatio: 0.22,
    outerRatio: 0.72,
    innerColor: 'rgba(56, 189, 248, 0.04)',
    outerColor: 'rgba(14, 165, 233, 0.28)',
  },
  frenzy: {
    innerRatio: 0.24,
    outerRatio: 0.72,
    innerColor: 'rgba(251, 146, 60, 0)',
    outerColor: 'rgba(251, 146, 60, 0.26)',
  },
  shield: {
    innerRatio: 0.25,
    outerRatio: 0.72,
    innerColor: 'rgba(52, 211, 153, 0)',
    outerColor: 'rgba(16, 185, 129, 0.34)',
  },
  critical: {
    innerRatio: 0.25,
    outerRatio: 0.72,
    innerColor: 'rgba(255, 189, 66, 0)',
    outerColor: 'rgba(255, 189, 66, 0.26)',
  },
  miss: {
    innerRatio: 0.28,
    outerRatio: 0.72,
    innerColor: 'rgba(220, 38, 38, 0)',
    outerColor: 'rgba(220, 38, 38, 0.48)',
  },
};

export class GameRenderer {
  private woodImage: HTMLImageElement | null = null;
  private woodLoaded = false;
  private bgCache: HTMLCanvasElement | null = null;
  private bgCacheKey = '';
  private vignetteCache = new Map<string, HTMLCanvasElement>();

  constructor() {
    this.loadWoodBackground();
  }

  private loadWoodBackground(): void {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.woodLoaded = true;
      this.bgCacheKey = '';
    };
    img.onerror = () => {
      this.woodLoaded = false;
    };
    img.src = WOOD_BOARD_IMAGE_PATH;
    this.woodImage = img;
  }

  render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { bounds, shakeX, shakeY } = state;
    const { width, height, dpr } = bounds;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. DPR-crisp cached backdrop for active cosmetic background.
    this.drawWoodBackdrop(ctx, width, height, dpr, state.backgroundId ?? DEFAULT_BACKGROUND_ID);

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 2. Lingering juice/rotten/scorch splatters on the wood board.
    this.drawWoodSplats(ctx, state.effects);

    // 3. Separated fruit halves rendered behind whole incoming items for depth.
    const dropShadows = state.enableDropShadows !== false;
    const cullPad = 48 * bounds.scale;
    for (let i = 0; i < state.halves.length; i++) {
      const h = state.halves[i];
      if (
        h.x + h.radius < -cullPad ||
        h.x - h.radius > width + cullPad ||
        h.y + h.radius < -cullPad ||
        h.y - h.radius > height + cullPad
      ) {
        continue;
      }
      drawFruitHalf(
        ctx,
        h.kind,
        h.side,
        h.x,
        h.y,
        h.radius,
        h.rotation,
        h.cutAngle,
        h.rotten,
        dropShadows
      );
    }

    // 4. Active whole fruits, rotten variants, bombs, and power-ups.
    for (let i = 0; i < state.fruits.length; i++) {
      const f = state.fruits[i];
      if (f.sliced || f.exploded) continue;
      if (
        f.x + f.radius < -cullPad ||
        f.x - f.radius > width + cullPad ||
        f.y + f.radius < -cullPad ||
        f.y - f.radius > height + cullPad
      ) {
        continue;
      }
      if (f.entityType === 'bomb') {
        drawBomb(ctx, f.x, f.y, f.radius, f.rotation, f.fusePhase);
      } else if (f.entityType === 'powerup' && f.powerUpKind) {
        drawPowerUp(ctx, f.powerUpKind, f.x, f.y, f.radius, f.rotation, f.fusePhase);
      } else {
        drawWholeFruit(
          ctx,
          f.kind,
          f.x,
          f.y,
          f.radius,
          f.rotation,
          dropShadows,
          f.entityType === 'rotten'
        );
      }
    }

    // 5. Shockwave rings (bomb blast & golden critical slice).
    this.drawShockwaves(ctx, state.effects);

    // 6. Crisp slice flash streaks.
    this.drawSlashStreaks(ctx, state.effects);

    // 7. Pooled particles (juice droplets, seeds, smoke, embers, sparks).
    this.drawParticles(ctx, state.effects);

    // 8. Smooth tapered cosmetic blade trail ribbon.
    drawStyledBladeTrail(
      ctx,
      state.trail,
      bounds.scale,
      state.bladeId ?? DEFAULT_BLADE_ID,
      state.enableBladeGlow !== false
    );

    // 9. Missed fruit crimson X markers at bottom edge.
    this.drawMissMarkers(ctx, state.effects, bounds.scale);

    // 10. Floating score, combo, critical, penalty, and high-score callouts.
    this.drawCallouts(ctx, state.effects);

    ctx.restore();

    // 11–15. Cached full-screen radial atmosphere vignettes (zero per-frame gradient rasterization).
    if ((state.freezeActiveAlpha ?? 0) > 0.01) {
      this.drawVignette(ctx, 'freeze', width, height, Math.min(1, state.freezeActiveAlpha ?? 0));
    }
    if ((state.frenzyActiveAlpha ?? 0) > 0.01) {
      this.drawVignette(ctx, 'frenzy', width, height, Math.min(1, state.frenzyActiveAlpha ?? 0));
    }
    if ((state.shieldFlashAlpha ?? 0) > 0.01) {
      this.drawVignette(ctx, 'shield', width, height, Math.min(1, state.shieldFlashAlpha ?? 0));
    }
    if (state.enableEdgeGlow !== false && state.criticalFlashAlpha > 0.01) {
      this.drawVignette(ctx, 'critical', width, height, Math.min(1, state.criticalFlashAlpha));
    }
    if (state.missFlashAlpha > 0.01) {
      this.drawVignette(ctx, 'miss', width, height, Math.min(1, state.missFlashAlpha));
    }

    // 16. Brief controlled warm-white explosion flash on fatal bomb hit.
    if (state.explosionFlashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 240, 200, ${state.explosionFlashAlpha * 0.72})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawVignette(
    ctx: CanvasRenderingContext2D,
    kind: VignetteKind,
    width: number,
    height: number,
    alpha: number
  ): void {
    // Low-res cached vignette scales smoothly with zero visible banding and minimal memory.
    const cacheW = Math.max(96, Math.min(256, Math.round(width * 0.5)));
    const cacheH = Math.max(96, Math.min(256, Math.round(height * 0.5)));
    const key = `${kind}:${cacheW}x${cacheH}`;
    let sprite = this.vignetteCache.get(key);
    if (!sprite) {
      if (this.vignetteCache.size >= 15) {
        const oldest = this.vignetteCache.keys().next().value;
        if (oldest) this.vignetteCache.delete(oldest);
      }
      sprite = document.createElement('canvas');
      sprite.width = cacheW;
      sprite.height = cacheH;
      const vctx = sprite.getContext('2d');
      if (vctx) {
        const spec = VIGNETTE_SPECS[kind];
        const grad = vctx.createRadialGradient(
          cacheW * 0.5,
          cacheH * 0.5,
          Math.min(cacheW, cacheH) * spec.innerRatio,
          cacheW * 0.5,
          cacheH * 0.5,
          Math.max(cacheW, cacheH) * spec.outerRatio
        );
        grad.addColorStop(0, spec.innerColor);
        grad.addColorStop(1, spec.outerColor);
        vctx.fillStyle = grad;
        vctx.fillRect(0, 0, cacheW, cacheH);
      }
      this.vignetteCache.set(key, sprite);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, 0, 0, width, height);
    ctx.restore();
  }

  getWoodImageState(): { image: HTMLImageElement | null; loaded: boolean } {
    return { image: this.woodImage, loaded: this.woodLoaded };
  }

  private drawWoodBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dpr: number,
    backgroundId: BackgroundId
  ): void {
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    const key = `${backgroundId}:${pw}x${ph}:${this.woodLoaded ? '1' : '0'}`;
    if (this.bgCacheKey !== key || !this.bgCache) {
      if (!this.bgCache) {
        this.bgCache = document.createElement('canvas');
      }
      this.bgCache.width = pw;
      this.bgCache.height = ph;
      const bctx = this.bgCache.getContext('2d');
      if (bctx) {
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawProceduralBackground(bctx, backgroundId, w, h, this.woodImage, this.woodLoaded);
        this.bgCacheKey = key;
      }
    }

    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, w, h);
    }
  }

  private drawWoodSplats(ctx: CanvasRenderingContext2D, effects: EffectsPool): void {
    for (let i = 0; i < effects.splats.length; i++) {
      const s = effects.splats[i];
      if (!s.active) continue;
      const lifeRatio = 1 - s.age / s.maxAge;
      const alpha = lifeRatio < 0.35 ? (lifeRatio / 0.35) * 0.85 : 0.85;
      const sprite = getCachedSplatCanvas(s.color, s.variant);
      const size = s.radius * 2.25;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, effects: EffectsPool): void {
    for (let i = 0; i < effects.shockwaves.length; i++) {
      const sw = effects.shockwaves[i];
      const alpha = Math.max(0, 1 - sw.age / sw.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = Math.max(1, sw.lineWidth * alpha);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSlashStreaks(ctx: CanvasRenderingContext2D, effects: EffectsPool): void {
    for (let i = 0; i < effects.slashes.length; i++) {
      const sl = effects.slashes[i];
      const progress = sl.age / sl.maxAge;
      const alpha = 1 - progress;
      const thickness = (1 - progress * 0.65) * (sl.critical ? 12 : 8);
      const halfLen = sl.length * (0.55 + progress * 0.25);

      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = alpha;

      ctx.fillStyle = sl.color;
      ctx.beginPath();
      ctx.moveTo(-halfLen, 0);
      ctx.quadraticCurveTo(0, -thickness, halfLen, 0);
      ctx.quadraticCurveTo(0, thickness, -halfLen, 0);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-halfLen * 0.88, 0);
      ctx.quadraticCurveTo(0, -thickness * 0.42, halfLen * 0.88, 0);
      ctx.quadraticCurveTo(0, thickness * 0.42, -halfLen * 0.88, 0);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, effects: EffectsPool): void {
    const prevAlpha = ctx.globalAlpha;
    for (let i = 0; i < effects.particles.length; i++) {
      const p = effects.particles[i];
      if (!p.active || p.alpha <= 0.01) continue;

      if (p.kind === 'seed') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.15, p.radius * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'drop') {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.25, p.radius * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Fast path: skip save/restore for circular spark, ember, and smoke particles.
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  private drawMissMarkers(
    ctx: CanvasRenderingContext2D,
    effects: EffectsPool,
    scale: number
  ): void {
    for (let i = 0; i < effects.missMarkers.length; i++) {
      const m = effects.missMarkers[i];
      const progress = m.age / m.maxAge;
      const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
      const size = (14 + Math.sin(Math.min(1, progress * 4) * Math.PI * 0.5) * 6) * scale;

      ctx.save();
      ctx.translate(m.x, m.y - progress * 24);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.lineCap = 'round';

      ctx.strokeStyle = 'rgba(28, 8, 6, 0.85)';
      ctx.lineWidth = 10 * scale;
      ctx.beginPath();
      ctx.moveTo(-size, -size);
      ctx.lineTo(size, size);
      ctx.moveTo(size, -size);
      ctx.lineTo(-size, size);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 5.5 * scale;
      ctx.beginPath();
      ctx.moveTo(-size, -size);
      ctx.lineTo(size, size);
      ctx.moveTo(size, -size);
      ctx.lineTo(-size, size);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, effects: EffectsPool): void {
    for (let i = 0; i < effects.callouts.length; i++) {
      const c = effects.callouts[i];
      const progress = c.age / c.maxAge;
      const alpha = progress < 0.65 ? 1 : 1 - (progress - 0.65) / 0.35;
      const popScale = progress < 0.14 ? 0.7 + (progress / 0.14) * 0.45 : 1.04;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(popScale * c.scale, popScale * c.scale);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '800 30px "Barlow Condensed", "DIN Condensed", "Arial Narrow", system-ui, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = 'rgba(24, 11, 5, 0.92)';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);

      if (c.subtext) {
        ctx.font = '700 13px "Nunito Sans", "Avenir Next", system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(c.subtext, 0, 23);
        ctx.fillStyle = '#fff0d6';
        ctx.fillText(c.subtext, 0, 23);
      }

      ctx.restore();
    }
  }
}
