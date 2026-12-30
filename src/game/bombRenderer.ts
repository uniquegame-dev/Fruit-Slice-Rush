import { getSoftShadowSprite } from './fruitSprites';
import type { FruitEntity } from './types';

const BOMB_SPRITE_SIZE = 200;
const BOMB_LOGICAL_RADIUS = 72;
const BOMB_CENTER = BOMB_SPRITE_SIZE * 0.5;

let cachedBombBody: HTMLCanvasElement | null = null;
let cachedEmberGlow: HTMLCanvasElement | null = null;

function getEmberGlowSprite(): HTMLCanvasElement {
  if (cachedEmberGlow) return cachedEmberGlow;
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
  grad.addColorStop(0, '#fffdf0');
  grad.addColorStop(0.28, '#fde047');
  grad.addColorStop(0.62, 'rgba(249, 115, 22, 0.72)');
  grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  cachedEmberGlow = c;
  return c;
}

/** Local fuse-tip offset relative to the bomb center (before rotation). */
export function getBombFuseTipLocal(radius: number): { x: number; y: number } {
  return {
    x: radius * 0.44,
    y: -radius * 1.4,
  };
}

/** World-space position of the bomb's burning fuse ember tip. */
export function getBombFuseTipWorld(bomb: FruitEntity): { x: number; y: number } {
  const local = getBombFuseTipLocal(bomb.radius);
  const cos = Math.cos(bomb.rotation);
  const sin = Math.sin(bomb.rotation);
  return {
    x: bomb.x + local.x * cos - local.y * sin,
    y: bomb.y + local.x * sin + local.y * cos,
  };
}

export function getBombBodySprite(): HTMLCanvasElement {
  if (cachedBombBody) return cachedBombBody;
  const c = document.createElement('canvas');
  c.width = BOMB_SPRITE_SIZE;
  c.height = BOMB_SPRITE_SIZE;
  const ctx = c.getContext('2d')!;
  const r = BOMB_LOGICAL_RADIUS;

  ctx.translate(BOMB_CENTER, BOMB_CENTER);

  // Braided curved fibrous fuse extending upward-right.
  ctx.strokeStyle = '#62482c';
  ctx.lineWidth = r * 0.145;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.bezierCurveTo(r * 0.04, -r * 1.24, r * 0.28, -r * 1.28, r * 0.44, -r * 1.4);
  ctx.stroke();

  ctx.strokeStyle = '#bfa074';
  ctx.lineWidth = r * 0.055;
  ctx.setLineDash([7, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Heavy forged brass-and-iron neck collar with subtle rivets.
  const collarGrad = ctx.createLinearGradient(-r * 0.28, 0, r * 0.28, 0);
  collarGrad.addColorStop(0, '#1e2430');
  collarGrad.addColorStop(0.35, '#475569');
  collarGrad.addColorStop(0.7, '#1e2430');
  collarGrad.addColorStop(1, '#0f131a');
  ctx.fillStyle = collarGrad;
  ctx.beginPath();
  ctx.roundRect(-r * 0.29, -r * 1.07, r * 0.58, r * 0.28, r * 0.06);
  ctx.fill();

  // Warm aged brass band.
  ctx.fillStyle = '#92400e';
  ctx.fillRect(-r * 0.26, -r * 0.97, r * 0.52, r * 0.075);
  ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
  ctx.fillRect(-r * 0.18, -r * 0.96, r * 0.18, r * 0.028);

  // Forged cast-iron metallic sphere with realistic key light and cool steel bounce.
  const body = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.06, 0, 0, r * 1.02);
  body.addColorStop(0, '#7e8ba0');
  body.addColorStop(0.18, '#3f4756');
  body.addColorStop(0.55, '#191d25');
  body.addColorStop(0.88, '#0b0d12');
  body.addColorStop(1, '#06070a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle brushed cast-iron seam ring.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  // Lower-right cool bounce light so bomb pops clearly off dark walnut wood.
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = r * 0.14;
  ctx.beginPath();
  ctx.arc(r * 0.04, r * 0.06, r * 0.96, 0.12, Math.PI * 0.72);
  ctx.stroke();

  // Soft cast-iron specular highlight.
  const spec = ctx.createRadialGradient(-r * 0.34, -r * 0.38, 2, -r * 0.34, -r * 0.38, r * 0.42);
  spec.addColorStop(0, 'rgba(241, 245, 249, 0.56)');
  spec.addColorStop(0.5, 'rgba(203, 213, 225, 0.18)');
  spec.addColorStop(1, 'rgba(203, 213, 225, 0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.34, r * 0.18, -0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Recessed hazard X insignia etched in muted crimson-steel on front face.
  ctx.save();
  ctx.translate(0, r * 0.12);
  const m = r * 0.25;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-m, -m);
  ctx.lineTo(m, m);
  ctx.moveTo(m, -m);
  ctx.lineTo(-m, m);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(220, 68, 68, 0.78)';
  ctx.lineWidth = r * 0.075;
  ctx.stroke();
  ctx.restore();

  // Subtle edge outline.
  ctx.strokeStyle = 'rgba(2, 4, 8, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  cachedBombBody = c;
  return c;
}

export function drawBomb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number,
  fusePhase: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(fusePhase * 13);
  const scale = radius / BOMB_LOGICAL_RADIUS;

  // Soft feathered shadow sprite matching consistent lower-right offset.
  const shadow = getSoftShadowSprite();
  const sSize = radius * 2.55;
  ctx.drawImage(shadow, x + radius * 0.24 - sSize * 0.5, y + radius * 0.32 - sSize * 0.5, sSize, sSize);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  // Blit cached forged cast-iron body.
  const body = getBombBodySprite();
  const drawSize = BOMB_SPRITE_SIZE * scale;
  ctx.drawImage(body, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);

  // Cached ember glow sprite pulsing at the burning fuse tip (zero per-frame gradient allocation).
  const tip = getBombFuseTipLocal(radius);
  const emberSize = radius * (0.92 + pulse * 0.52);
  ctx.drawImage(
    getEmberGlowSprite(),
    tip.x - emberSize * 0.5,
    tip.y - emberSize * 0.5,
    emberSize,
    emberSize
  );

  ctx.restore();
}
