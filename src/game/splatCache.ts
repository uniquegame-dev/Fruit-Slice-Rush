/**
 * Pre-rendered organic irregular splatter silhouette masks cached once and tinted
 * per fruit color, replacing simple geometric ellipses on the walnut board.
 */

const SPLAT_SIZE = 160;
const SPLAT_CENTER = SPLAT_SIZE * 0.5;
const NUM_VARIANTS = 6;

const tintedCache = new Map<string, HTMLCanvasElement>();
const maskCache: HTMLCanvasElement[] = [];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildMask(variant: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SPLAT_SIZE;
  c.height = SPLAT_SIZE;
  const ctx = c.getContext('2d')!;
  const rng = mulberry32(4219 + variant * 1337);

  ctx.translate(SPLAT_CENTER, SPLAT_CENTER);
  ctx.fillStyle = '#ffffff';

  // Irregular wavy central puddle polygon.
  const lobes = 14;
  ctx.beginPath();
  for (let i = 0; i <= lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const rad = 22 + rng() * 14 + Math.sin(a * 3 + variant) * 6;
    const px = Math.cos(a) * rad * 1.15;
    const py = Math.sin(a) * rad * 0.88;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      const prevA = ((i - 1) / lobes) * Math.PI * 2;
      const midA = (prevA + a) * 0.5;
      const ctrlR = 26 + rng() * 18;
      ctx.quadraticCurveTo(
        Math.cos(midA) * ctrlR * 1.15,
        Math.sin(midA) * ctrlR * 0.88,
        px,
        py
      );
    }
  }
  ctx.closePath();
  ctx.fill();

  // Organic radial splash rays tapering into droplets.
  const rays = 8 + Math.floor(rng() * 4);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const len = 34 + rng() * 34;
    const width = 4 + rng() * 6;

    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(12, -width);
    ctx.quadraticCurveTo(len * 0.65, -width * 0.35, len, 0);
    ctx.quadraticCurveTo(len * 0.65, width * 0.35, 12, width);
    ctx.closePath();
    ctx.fill();

    // Rounded droplet bead at end of splash arm.
    ctx.beginPath();
    ctx.ellipse(len + 4 + rng() * 8, (rng() - 0.5) * 4, 3 + rng() * 4.5, 2.5 + rng() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Scattered fine mist droplets outside main body.
  for (let i = 0; i < 11; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 36 + rng() * 36;
    const dr = 1.6 + rng() * 3.6;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

function getMask(variant: number): HTMLCanvasElement {
  const idx = Math.abs(Math.floor(variant)) % NUM_VARIANTS;
  if (!maskCache[idx]) {
    maskCache[idx] = buildMask(idx);
  }
  return maskCache[idx];
}

/** Return a cached tinted organic splatter canvas for (color, variant). */
export function getCachedSplatCanvas(color: string, variant: number): HTMLCanvasElement {
  const idx = Math.abs(Math.floor(variant)) % NUM_VARIANTS;
  const key = `${idx}:${color}`;
  const existing = tintedCache.get(key);
  if (existing) return existing;

  const mask = getMask(idx);
  const c = document.createElement('canvas');
  c.width = SPLAT_SIZE;
  c.height = SPLAT_SIZE;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, SPLAT_SIZE, SPLAT_SIZE);
  ctx.globalCompositeOperation = 'source-over';

  // Cap cache growth defensively.
  if (tintedCache.size > 48) {
    tintedCache.clear();
  }
  tintedCache.set(key, c);
  return c;
}

export function warmupSplatMask(variant: number): void {
  getMask(variant);
}

export const SPLAT_VARIANT_COUNT = NUM_VARIANTS;
export const SPLAT_CANVAS_SIZE = SPLAT_SIZE;
