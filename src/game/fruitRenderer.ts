import {
  SPRITE_META,
  getFruitSprites,
  getSoftShadowSprite,
  getWholeDrawScale,
} from './fruitSprites';
import type { FruitKind } from './types';

/**
 * Draw a cached semi-realistic stylized 3D fruit with consistent soft
 * upper-left key lighting and a feathered lower-right drop shadow.
 */
export function drawWholeFruit(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  withShadow = true,
  rotten = false
): void {
  if (withShadow) {
    const shadow = getSoftShadowSprite();
    const sw = radius * (kind === 'lemon' ? 2.75 : 2.5);
    const sh = radius * (kind === 'kiwi' ? 2.25 : 2.45);
    ctx.drawImage(
      shadow,
      x + radius * 0.22 - sw * 0.5,
      y + radius * 0.3 - sh * 0.5,
      sw,
      sh
    );
  }

  const { whole } = getFruitSprites(kind, rotten);
  const drawSize = SPRITE_META.canvasSize * getWholeDrawScale(radius);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(whole, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
  ctx.restore();
}

/**
 * Draw an independent sliced half using the exact same cached whole fruit sprite
 * clipped along `cutAngle`, paired with a foreshortened cached interior cross-section
 * slab aligned seamlessly along the cut seam (zero gaps or detached faces).
 */
export function drawFruitHalf(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind,
  side: 'left' | 'right',
  x: number,
  y: number,
  radius: number,
  rotation: number,
  cutAngle: number,
  rotten = false,
  withShadow = true
): void {
  const { whole, interior } = getFruitSprites(kind, rotten);
  const drawSize = SPRITE_META.canvasSize * getWholeDrawScale(radius);

  // Soft directional half-shadow (no expensive shadowBlur).
  if (withShadow) {
    const shadow = getSoftShadowSprite();
    const sSize = radius * 2.1;
    ctx.save();
    ctx.translate(x + radius * 0.2, y + radius * 0.28);
    ctx.rotate(rotation + cutAngle);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(
      shadow,
      -sSize * 0.5,
      side === 'left' ? -sSize * 0.62 : -sSize * 0.38,
      sSize,
      sSize
    );
    ctx.restore();
  }

  // Clip the exact outer shell half along cutAngle.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation + cutAngle);

  ctx.save();
  ctx.beginPath();
  if (side === 'left') {
    ctx.rect(-radius * 1.55, -radius * 1.55, radius * 3.1, radius * 1.55);
  } else {
    ctx.rect(-radius * 1.55, 0, radius * 3.1, radius * 1.55);
  }
  ctx.clip();
  ctx.rotate(-cutAngle);
  ctx.drawImage(whole, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
  ctx.restore();

  // Foreshortened cached cross-section interior slab welded directly onto the cut seam.
  const rx = kind === 'lemon' ? radius * 1.04 : kind === 'kiwi' ? radius * 0.99 : radius * 0.96;
  const ry = radius * 0.31;
  const faceW = rx * 2.02;
  const faceH = ry * 2.02;

  ctx.save();
  // Slight seam offset ensures crisp edge overlap with zero hairline gap.
  ctx.translate(0, side === 'left' ? -0.5 : 0.5);
  ctx.drawImage(interior, -faceW * 0.5, -faceH * 0.5, faceW, faceH);

  // Subtle ambient rim shading uniting cut plane with rounded fruit half.
  ctx.strokeStyle = rotten ? 'rgba(32, 22, 10, 0.42)' : 'rgba(18, 10, 4, 0.24)';
  ctx.lineWidth = Math.max(1.2, radius * 0.032);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.99, ry * 0.99, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
