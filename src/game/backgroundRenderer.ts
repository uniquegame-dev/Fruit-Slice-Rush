/**
 * Procedural Background Renderer (Phase 06).
 * Generates original high-readability, muted-contrast backdrops cached once per
 * active background & viewport size (single active full-res canvas to avoid
 * excessive memory usage) plus lightweight thumbnail previews for Shop/Inventory.
 */

import { DEFAULT_BACKGROUND_ID, type BackgroundId } from './cosmeticCatalog';

const previewUrlCache = new Map<BackgroundId, string>();

function pseudoRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawKeyLighting(ctx: CanvasRenderingContext2D, w: number, h: number, vignetteAlpha = 0.62): void {
  const keyGlow = ctx.createRadialGradient(
    w * 0.36,
    h * 0.28,
    Math.min(w, h) * 0.08,
    w * 0.48,
    h * 0.44,
    Math.max(w, h) * 0.72
  );
  keyGlow.addColorStop(0, 'rgba(255, 228, 190, 0.08)');
  keyGlow.addColorStop(0.55, 'rgba(255, 200, 140, 0.015)');
  keyGlow.addColorStop(1, `rgba(4, 2, 6, ${vignetteAlpha})`);
  ctx.fillStyle = keyGlow;
  ctx.fillRect(0, 0, w, h);
}

function drawBambooGarden(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#102016');
  bg.addColorStop(0.5, '#193122');
  bg.addColorStop(1, '#0b160f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rand = pseudoRand(104729);
  const stalkCount = Math.max(7, Math.round(w / 48));
  const stalkW = w / stalkCount;

  for (let i = 0; i < stalkCount; i++) {
    const x = i * stalkW + (rand() - 0.5) * stalkW * 0.25;
    const sw = stalkW * (0.48 + rand() * 0.32);
    const shade = 0.68 + rand() * 0.35;

    const grad = ctx.createLinearGradient(x, 0, x + sw, 0);
    grad.addColorStop(0, `rgba(10, 24, 15, ${0.72})`);
    grad.addColorStop(0.32, `rgba(${Math.round(52 * shade)}, ${Math.round(98 * shade)}, ${Math.round(64 * shade)}, 0.55)`);
    grad.addColorStop(0.7, `rgba(${Math.round(36 * shade)}, ${Math.round(70 * shade)}, ${Math.round(45 * shade)}, 0.45)`);
    grad.addColorStop(1, 'rgba(8, 18, 11, 0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, sw, h);

    // Subtle segmented bamboo nodes.
    const nodeStep = 95 + rand() * 45;
    let ny = rand() * nodeStep;
    while (ny < h) {
      ctx.fillStyle = 'rgba(182, 224, 162, 0.12)';
      ctx.fillRect(x - 1, ny, sw + 2, 2.5);
      ctx.fillStyle = 'rgba(6, 14, 9, 0.42)';
      ctx.fillRect(x - 1, ny + 2.5, sw + 2, 3);
      ny += nodeStep;
    }
  }

  // Calm darkening veil so bright fruits, bombs, and rotten hues read clearly.
  ctx.fillStyle = 'rgba(8, 18, 12, 0.34)';
  ctx.fillRect(0, 0, w, h);
  drawKeyLighting(ctx, w, h, 0.64);
}

function drawVolcanicStone(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#171314');
  bg.addColorStop(0.55, '#251e1e');
  bg.addColorStop(1, '#120e0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rand = pseudoRand(22991);
  const rows = 9;
  const cols = 4;
  const tileH = h / rows;
  const tileW = w / cols;

  // Staggered dark basalt masonry blocks.
  for (let r = 0; r <= rows; r++) {
    const offset = r % 2 === 0 ? 0 : tileW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const tx = c * tileW + offset;
      const ty = r * tileH;
      const tone = 24 + Math.round(rand() * 20);
      ctx.fillStyle = `rgb(${tone + 4}, ${tone}, ${tone})`;
      ctx.fillRect(tx + 2, ty + 2, tileW - 4, tileH - 4);

      ctx.fillStyle = 'rgba(255, 220, 195, 0.035)';
      ctx.fillRect(tx + 2, ty + 2, tileW - 4, 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ctx.fillRect(tx + 2, ty + tileH - 4, tileW - 4, 2);

      // Subtle mineral speckles.
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.22)';
        ctx.fillRect(tx + rand() * tileW, ty + rand() * tileH, 2 + rand() * 3, 2);
      }
    }
  }

  // Muted ember glow rising very gently from the bottom seam.
  const ember = ctx.createLinearGradient(0, h, 0, h * 0.55);
  ember.addColorStop(0, 'rgba(234, 88, 12, 0.22)');
  ember.addColorStop(0.5, 'rgba(180, 50, 18, 0.07)');
  ember.addColorStop(1, 'rgba(180, 50, 18, 0)');
  ctx.fillStyle = ember;
  ctx.fillRect(0, 0, w, h);

  // Subtle glowing magma veins along deep lower seams.
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    let cx = rand() * w;
    let cy = h * (0.72 + rand() * 0.22);
    ctx.moveTo(cx, cy);
    for (let step = 0; step < 5; step++) {
      cx += (rand() - 0.5) * w * 0.16;
      cy += (rand() - 0.3) * 28;
      ctx.lineTo(cx, cy);
    }
  }
  ctx.stroke();

  drawKeyLighting(ctx, w, h, 0.66);
}

function drawNeonDistrict(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f1224');
  bg.addColorStop(0.52, '#171c36');
  bg.addColorStop(1, '#120f26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft perimeter neon ambient washes (center stays dark for crisp readability).
  const cyanWash = ctx.createRadialGradient(w * 0.08, h * 0.25, 10, w * 0.08, h * 0.25, Math.max(w, h) * 0.55);
  cyanWash.addColorStop(0, 'rgba(34, 211, 238, 0.2)');
  cyanWash.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = cyanWash;
  ctx.fillRect(0, 0, w, h);

  const plumWash = ctx.createRadialGradient(w * 0.94, h * 0.72, 10, w * 0.94, h * 0.72, Math.max(w, h) * 0.58);
  plumWash.addColorStop(0, 'rgba(192, 132, 252, 0.22)');
  plumWash.addColorStop(1, 'rgba(192, 132, 252, 0)');
  ctx.fillStyle = plumWash;
  ctx.fillRect(0, 0, w, h);

  // Architectural diagonal slat lines at very low alpha.
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1.2;
  const step = 42;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h * 0.4, h);
    ctx.stroke();
  }

  // Subtle architectural panel grid.
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
  ctx.lineWidth = 1;
  const rowStep = h / 7;
  for (let r = 1; r < 7; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rowStep);
    ctx.lineTo(w, r * rowStep);
    ctx.stroke();
  }

  drawKeyLighting(ctx, w, h, 0.6);
}

function drawMidnightLagoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#071c29');
  bg.addColorStop(0.5, '#0c3042');
  bg.addColorStop(1, '#05141e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Gentle moonlit sheen near upper center.
  const moon = ctx.createRadialGradient(w * 0.5, h * 0.16, 12, w * 0.5, h * 0.22, Math.max(w, h) * 0.58);
  moon.addColorStop(0, 'rgba(125, 211, 252, 0.16)');
  moon.addColorStop(0.5, 'rgba(20, 184, 166, 0.06)');
  moon.addColorStop(1, 'rgba(5, 20, 30, 0)');
  ctx.fillStyle = moon;
  ctx.fillRect(0, 0, w, h);

  const rand = pseudoRand(7741);
  // Calm horizontal caustic water bands.
  for (let i = 0; i < 18; i++) {
    const cy = (i / 18) * h + rand() * 24;
    const amp = 4 + rand() * 8;
    const freq = 0.012 + rand() * 0.01;
    const phase = rand() * Math.PI * 2;
    ctx.strokeStyle = `rgba(165, 243, 252, ${0.03 + rand() * 0.045})`;
    ctx.lineWidth = 1.5 + rand() * 2.5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 24) {
      const y = cy + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  drawKeyLighting(ctx, w, h, 0.62);
}

function drawCosmicVoid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090616');
  bg.addColorStop(0.5, '#130d2a');
  bg.addColorStop(1, '#070511');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft indigo & violet nebula washes.
  const neb1 = ctx.createRadialGradient(w * 0.28, h * 0.3, 12, w * 0.28, h * 0.3, Math.max(w, h) * 0.56);
  neb1.addColorStop(0, 'rgba(109, 40, 217, 0.24)');
  neb1.addColorStop(0.6, 'rgba(59, 130, 246, 0.08)');
  neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, w, h);

  const neb2 = ctx.createRadialGradient(w * 0.78, h * 0.72, 10, w * 0.78, h * 0.72, Math.max(w, h) * 0.52);
  neb2.addColorStop(0, 'rgba(37, 99, 235, 0.2)');
  neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, w, h);

  // Controlled starfield keeping contrast crisp behind fruits.
  const rand = pseudoRand(314159);
  const starCount = Math.min(130, Math.round((w * h) / 4200));
  for (let i = 0; i < starCount; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const sr = 0.6 + Math.pow(rand(), 3) * 1.8;
    const alpha = 0.18 + rand() * 0.55;
    ctx.fillStyle =
      i % 7 === 0
        ? `rgba(196, 181, 253, ${alpha})`
        : i % 11 === 0
          ? `rgba(147, 197, 253, ${alpha})`
          : `rgba(255, 250, 240, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  drawKeyLighting(ctx, w, h, 0.58);
}

export function drawProceduralBackground(
  ctx: CanvasRenderingContext2D,
  backgroundId: BackgroundId,
  w: number,
  h: number,
  woodImage: HTMLImageElement | null,
  woodLoaded: boolean
): void {
  switch (backgroundId) {
    case 'bg-bamboo-garden':
      drawBambooGarden(ctx, w, h);
      return;
    case 'bg-volcanic-stone':
      drawVolcanicStone(ctx, w, h);
      return;
    case 'bg-neon-district':
      drawNeonDistrict(ctx, w, h);
      return;
    case 'bg-midnight-lagoon':
      drawMidnightLagoon(ctx, w, h);
      return;
    case 'bg-cosmic-void':
      drawCosmicVoid(ctx, w, h);
      return;
    case 'bg-dark-walnut':
    default: {
      if (woodLoaded && woodImage && woodImage.naturalWidth > 0) {
        const iw = woodImage.naturalWidth;
        const ih = woodImage.naturalHeight;
        const scale = Math.max(w / iw, h / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (w - dw) * 0.5;
        const dy = (h - dh) * 0.5;
        ctx.drawImage(woodImage, dx, dy, dw, dh);
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#1e1109');
        bg.addColorStop(0.5, '#351f12');
        bg.addColorStop(1, '#180d07');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(12, 6, 3, 0.5)';
        ctx.lineWidth = 2;
        const plankH = h / 11;
        for (let i = 1; i < 11; i++) {
          ctx.beginPath();
          ctx.moveTo(0, i * plankH);
          ctx.lineTo(w, i * plankH);
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(20, 10, 5, 0.2)';
      ctx.fillRect(0, 0, w, h);
      drawKeyLighting(ctx, w, h, 0.64);
    }
  }
}

const widePreviewUrlCache = new Map<string, string>();

export function getBackgroundPreviewUrl(
  backgroundId: BackgroundId,
  woodImage: HTMLImageElement | null = null,
  woodLoaded = false,
  width = 144,
  height = 200
): string {
  if (typeof document === 'undefined') return '';
  const isDefaultSize = width === 144 && height === 200;
  const cacheKey = `${backgroundId}:${width}x${height}`;
  if (isDefaultSize) {
    if (backgroundId !== DEFAULT_BACKGROUND_ID || woodLoaded) {
      const cached = previewUrlCache.get(backgroundId);
      if (cached) return cached;
    }
  } else if (backgroundId !== DEFAULT_BACKGROUND_ID || woodLoaded) {
    const cached = widePreviewUrlCache.get(cacheKey);
    if (cached) return cached;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  drawProceduralBackground(ctx, backgroundId, canvas.width, canvas.height, woodImage, woodLoaded);
  const url = canvas.toDataURL('image/png');
  if (backgroundId !== DEFAULT_BACKGROUND_ID || woodLoaded) {
    if (isDefaultSize) {
      previewUrlCache.set(backgroundId, url);
    } else {
      if (widePreviewUrlCache.size >= 16) {
        const oldest = widePreviewUrlCache.keys().next().value;
        if (oldest !== undefined) widePreviewUrlCache.delete(oldest);
      }
      widePreviewUrlCache.set(cacheKey, url);
    }
  }
  return url;
}
