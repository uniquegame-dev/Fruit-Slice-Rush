import { getSoftShadowSprite } from './fruitSprites';
import type { PowerUpKind } from './types';

/**
 * Original cached procedural 2D Canvas sprites for all five Arcade power-ups.
 * Styled to match Phase 03 semi-realistic directional lighting (top-left key light,
 * soft rim sheen, cast drop shadow, zero emojis or external assets).
 */

const SPRITE_SIZE = 184;
const CENTER = SPRITE_SIZE * 0.5;
const LOGICAL_R = 64;

const spriteCache = new Map<PowerUpKind, HTMLCanvasElement>();

function createCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function drawTokenRing(
  ctx: CanvasRenderingContext2D,
  r: number,
  outerTop: string,
  outerBot: string,
  innerTop: string,
  innerBot: string
): void {
  // Subtle ambient halo baked softly into the token silhouette.
  const rim = ctx.createLinearGradient(-r, -r, r, r);
  rim.addColorStop(0, outerTop);
  rim.addColorStop(1, outerBot);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  const inner = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r * 0.88);
  inner.addColorStop(0, innerTop);
  inner.addColorStop(1, innerBot);
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.fill();

  // Subtle etched inner bevel ring.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Soft top-left specular arc.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.91, -Math.PI * 0.88, -Math.PI * 0.42);
  ctx.stroke();
}

function renderFreezeSprite(): HTMLCanvasElement {
  const [c, ctx] = createCanvas();
  const r = LOGICAL_R;
  ctx.translate(CENTER, CENTER);

  // Outer frosted halo glow.
  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
  halo.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
  halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Faceted hexagonal ice crystal body.
  const drawHex = (scale: number, rot = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = rot + (i / 6) * Math.PI * 2 - Math.PI * 0.5;
      const vx = Math.cos(a) * r * scale;
      const vy = Math.sin(a) * r * scale;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  };

  const base = ctx.createLinearGradient(-r, -r, r, r);
  base.addColorStop(0, '#bae6fd');
  base.addColorStop(0.42, '#0ea5e9');
  base.addColorStop(1, '#0c4a6e');
  drawHex(0.98);
  ctx.fillStyle = base;
  ctx.fill();

  // Crystal specular facets.
  ctx.save();
  drawHex(0.98);
  ctx.clip();
  ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-r, -r * 0.6);
  ctx.lineTo(0, -r * 1.1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(3, 105, 161, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r, r * 0.6);
  ctx.lineTo(0, r * 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp inner snowflake emblem.
  ctx.strokeStyle = '#f0f9ff';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI * 0.5;
    const tx = Math.cos(a) * r * 0.58;
    const ty = Math.sin(a) * r * 0.58;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    const bx = Math.cos(a) * r * 0.36;
    const by = Math.sin(a) * r * 0.36;
    const b1 = a + 0.58;
    const b2 = a - 0.58;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(b1) * r * 0.16, by + Math.sin(b1) * r * 0.16);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(b2) * r * 0.16, by + Math.sin(b2) * r * 0.16);
    ctx.stroke();
    ctx.lineWidth = 5.5;
  }

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function renderFrenzySprite(): HTMLCanvasElement {
  const [c, ctx] = createCanvas();
  const r = LOGICAL_R;
  ctx.translate(CENTER, CENTER);

  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
  halo.addColorStop(0, 'rgba(251, 146, 60, 0.42)');
  halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  drawTokenRing(ctx, r * 0.96, '#fde68a', '#b45309', '#f97316', '#7c2d12');

  // Bold beveled lightning bolt emblem.
  const boltGrad = ctx.createLinearGradient(-r * 0.3, -r * 0.65, r * 0.3, r * 0.65);
  boltGrad.addColorStop(0, '#fffbeb');
  boltGrad.addColorStop(0.55, '#fde047');
  boltGrad.addColorStop(1, '#f59e0b');

  ctx.beginPath();
  ctx.moveTo(r * 0.14, -r * 0.62);
  ctx.lineTo(-r * 0.4, r * 0.06);
  ctx.lineTo(r * 0.02, r * 0.06);
  ctx.lineTo(-r * 0.18, r * 0.64);
  ctx.lineTo(r * 0.42, -r * 0.12);
  ctx.lineTo(r * 0.0, -r * 0.12);
  ctx.closePath();

  ctx.fillStyle = 'rgba(67, 20, 7, 0.52)';
  ctx.save();
  ctx.translate(2, 4);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = boltGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();

  return c;
}

function renderDoubleScoreSprite(): HTMLCanvasElement {
  const [c, ctx] = createCanvas();
  const r = LOGICAL_R;
  ctx.translate(CENTER, CENTER);

  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
  halo.addColorStop(0, 'rgba(255, 189, 66, 0.44)');
  halo.addColorStop(1, 'rgba(255, 189, 66, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  drawTokenRing(ctx, r * 0.96, '#fef9c3', '#92400e', '#ffbd42', '#b45309');

  // Subtle decorative coin notches.
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.4)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp engraved "2×" mark.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 58px "Barlow Condensed", "DIN Condensed", "Arial Narrow", system-ui, sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(84, 38, 6, 0.88)';
  ctx.strokeText('2×', 0, 4);
  ctx.fillStyle = '#fffbeb';
  ctx.fillText('2×', 0, 4);

  return c;
}

function renderShieldSprite(): HTMLCanvasElement {
  const [c, ctx] = createCanvas();
  const r = LOGICAL_R;
  ctx.translate(CENTER, CENTER);

  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
  halo.addColorStop(0, 'rgba(52, 211, 153, 0.42)');
  halo.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Outer sculpted kite shield silhouette.
  const drawShieldPath = (s: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94 * s);
    ctx.quadraticCurveTo(r * 0.56 * s, -r * 0.76 * s, r * 0.84 * s, -r * 0.62 * s);
    ctx.quadraticCurveTo(r * 0.82 * s, r * 0.34 * s, 0, r * 0.98 * s);
    ctx.quadraticCurveTo(-r * 0.82 * s, r * 0.34 * s, -r * 0.84 * s, -r * 0.62 * s);
    ctx.quadraticCurveTo(-r * 0.56 * s, -r * 0.76 * s, 0, -r * 0.94 * s);
    ctx.closePath();
  };

  const rim = ctx.createLinearGradient(-r, -r, r, r);
  rim.addColorStop(0, '#a7f3d0');
  rim.addColorStop(0.5, '#10b981');
  rim.addColorStop(1, '#064e3b');
  drawShieldPath(1.0);
  ctx.fillStyle = rim;
  ctx.fill();

  const inner = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.08, 0, 0, r * 0.96);
  inner.addColorStop(0, '#6ee7b7');
  inner.addColorStop(0.55, '#059669');
  inner.addColorStop(1, '#064e3b');
  drawShieldPath(0.8);
  ctx.fillStyle = inner;
  ctx.fill();

  // Split bevel highlight on left half.
  ctx.save();
  drawShieldPath(0.8);
  ctx.clip();
  ctx.fillStyle = 'rgba(236, 253, 245, 0.24)';
  ctx.fillRect(-r, -r, r, r * 2);
  ctx.restore();

  // Crisp inner check/chevron emblem.
  ctx.strokeStyle = '#ecfdf5';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, r * 0.02);
  ctx.lineTo(-r * 0.04, r * 0.26);
  ctx.lineTo(r * 0.32, -r * 0.2);
  ctx.stroke();

  return c;
}

function renderExtraTimeSprite(): HTMLCanvasElement {
  const [c, ctx] = createCanvas();
  const r = LOGICAL_R;
  ctx.translate(CENTER, CENTER + 6);

  const halo = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.38);
  halo.addColorStop(0, 'rgba(192, 132, 252, 0.44)');
  halo.addColorStop(1, 'rgba(192, 132, 252, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Brass stopwatch crown button & stem.
  ctx.fillStyle = '#d8b4fe';
  ctx.fillRect(-r * 0.14, -r * 1.06, r * 0.28, r * 0.2);
  ctx.fillStyle = '#f5d0fe';
  ctx.beginPath();
  ctx.roundRect(-r * 0.24, -r * 1.18, r * 0.48, r * 0.16, 6);
  ctx.fill();

  // Side pusher button.
  ctx.save();
  ctx.rotate(0.68);
  ctx.fillStyle = '#d8b4fe';
  ctx.beginPath();
  ctx.roundRect(-r * 0.1, -r * 1.06, r * 0.2, r * 0.18, 4);
  ctx.fill();
  ctx.restore();

  drawTokenRing(ctx, r * 0.88, '#f3e8ff', '#581c87', '#9333ea', '#3b0764');

  // Crisp inner clock face.
  ctx.fillStyle = '#2e1065';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
  ctx.fill();

  // Minimal outer bezel tick marks clear of the centered "+10" label.
  ctx.strokeStyle = 'rgba(243, 232, 255, 0.55)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const innerR = i % 3 === 0 ? r * 0.55 : r * 0.58;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
    ctx.lineTo(Math.cos(a) * r * 0.61, Math.sin(a) * r * 0.61);
    ctx.stroke();
  }

  // Prominent "+10" dial text so it reads instantly mid-flight.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 32px "Barlow Condensed", "DIN Condensed", "Arial Narrow", system-ui, sans-serif';
  ctx.fillStyle = '#faf5ff';
  ctx.fillText('+10', 0, 2);

  return c;
}

export function getPowerUpSprite(kind: PowerUpKind): HTMLCanvasElement {
  const cached = spriteCache.get(kind);
  if (cached) return cached;

  let canvas: HTMLCanvasElement;
  switch (kind) {
    case 'freeze':
      canvas = renderFreezeSprite();
      break;
    case 'frenzy':
      canvas = renderFrenzySprite();
      break;
    case 'double-score':
      canvas = renderDoubleScoreSprite();
      break;
    case 'shield':
      canvas = renderShieldSprite();
      break;
    case 'extra-time':
      canvas = renderExtraTimeSprite();
      break;
  }
  spriteCache.set(kind, canvas);
  return canvas;
}

export function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  kind: PowerUpKind,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  pulsePhase: number
): void {
  const pulse = 1 + Math.sin(pulsePhase * 5.2) * 0.05;
  const scale = (radius / LOGICAL_R) * pulse;

  // Consistent lower-right feathered drop shadow.
  const shadow = getSoftShadowSprite();
  const sSize = radius * 2.5;
  ctx.drawImage(shadow, x + radius * 0.22 - sSize * 0.5, y + radius * 0.3 - sSize * 0.5, sSize, sSize);

  const sprite = getPowerUpSprite(kind);
  const drawSize = SPRITE_SIZE * scale;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
  ctx.restore();
}
