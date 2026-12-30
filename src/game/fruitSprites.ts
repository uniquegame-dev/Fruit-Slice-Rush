import type { FruitKind } from './types';

/**
 * Offscreen cached procedural sprite atlas for semi-realistic stylized 3D fruits,
 * rotten variants, detailed cross-section interiors, and soft drop shadows.
 * Zero expensive gradients or texture loops run during active gameplay frames.
 */

export const SPRITE_LOGICAL_RADIUS = 72;
const SPRITE_PADDING = 28; // Room for stems, leaves, and soft rim glow.
const SPRITE_CANVAS_SIZE = (SPRITE_LOGICAL_RADIUS + SPRITE_PADDING) * 2; // 200×200
const SPRITE_CENTER = SPRITE_CANVAS_SIZE * 0.5;

const INTERIOR_CANVAS_SIZE = 164;
const INTERIOR_CENTER = INTERIOR_CANVAS_SIZE * 0.5;
const INTERIOR_RADIUS = 72;

export interface FruitSpriteEntry {
  whole: HTMLCanvasElement;
  interior: HTMLCanvasElement;
}

const spriteCache = new Map<string, FruitSpriteEntry>();
let shadowSpriteCache: HTMLCanvasElement | null = null;
let noisePatternCanvas: HTMLCanvasElement | null = null;

/** Deterministic PRNG so fruit surface speckles & textures never flicker. */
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

function getMicroNoiseCanvas(): HTMLCanvasElement {
  if (noisePatternCanvas) return noisePatternCanvas;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const rng = mulberry32(9137);
    for (let i = 0; i < 420; i++) {
      const x = rng() * 64;
      const y = rng() * 64;
      const light = rng() > 0.5;
      ctx.fillStyle = light
        ? `rgba(255,255,255,${0.025 + rng() * 0.04})`
        : `rgba(0,0,0,${0.03 + rng() * 0.05})`;
      ctx.fillRect(x, y, 1 + rng() * 1.4, 1 + rng() * 1.4);
    }
  }
  noisePatternCanvas = c;
  return c;
}

export function traceFruitSilhouette(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind,
  r: number
): void {
  ctx.beginPath();
  switch (kind) {
    case 'watermelon':
    case 'orange':
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    case 'lemon':
      ctx.moveTo(-r * 1.14, 0);
      ctx.bezierCurveTo(-r * 1.0, -r * 0.34, -r * 0.62, -r * 0.84, 0, -r * 0.85);
      ctx.bezierCurveTo(r * 0.62, -r * 0.84, r * 1.0, -r * 0.34, r * 1.14, 0);
      ctx.bezierCurveTo(r * 1.0, r * 0.34, r * 0.62, r * 0.84, 0, r * 0.85);
      ctx.bezierCurveTo(-r * 0.62, r * 0.84, -r * 1.0, r * 0.34, -r * 1.14, 0);
      ctx.closePath();
      break;
    case 'kiwi':
      ctx.ellipse(0, 0, r * 1.05, r * 0.89, 0, 0, Math.PI * 2);
      break;
    case 'strawberry':
      ctx.moveTo(0, r * 1.05);
      ctx.bezierCurveTo(r * 0.64, r * 0.72, r * 1.02, -r * 0.05, r * 0.76, -r * 0.66);
      ctx.bezierCurveTo(r * 0.52, -r * 0.99, r * 0.16, -r * 0.94, 0, -r * 0.8);
      ctx.bezierCurveTo(-r * 0.16, -r * 0.94, -r * 0.52, -r * 0.99, -r * 0.76, -r * 0.66);
      ctx.bezierCurveTo(-r * 1.02, -r * 0.05, -r * 0.64, r * 0.72, 0, r * 1.05);
      ctx.closePath();
      break;
    case 'apple':
      ctx.moveTo(0, -r * 0.74);
      ctx.bezierCurveTo(r * 0.34, -r * 1.04, r * 1.04, -r * 0.82, r * 0.98, -r * 0.06);
      ctx.bezierCurveTo(r * 0.94, r * 0.68, r * 0.46, r * 1.04, r * 0.14, r * 0.92);
      ctx.quadraticCurveTo(0, r * 0.82, -r * 0.14, r * 0.92);
      ctx.bezierCurveTo(-r * 0.46, r * 1.04, -r * 0.94, r * 0.68, -r * 0.98, -r * 0.06);
      ctx.bezierCurveTo(-r * 1.04, -r * 0.82, -r * 0.34, -r * 1.04, 0, -r * 0.74);
      ctx.closePath();
      break;
  }
}

/** Shared warm directional rim + soft ambient bounce lighting pass. */
function applyVolumeLighting(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind,
  r: number,
  warmRimColor: string,
  aoColor: string,
  glossStrength: number,
  rotten: boolean
): void {
  ctx.save();
  traceFruitSilhouette(ctx, kind, r);
  ctx.clip();

  // Soft lower-right ambient shadow crescent (matches upper-left key light).
  const ao = ctx.createRadialGradient(-r * 0.36, -r * 0.38, r * 0.3, r * 0.15, r * 0.15, r * 1.32);
  ao.addColorStop(0, 'rgba(0,0,0,0)');
  ao.addColorStop(0.58, 'rgba(0,0,0,0.06)');
  ao.addColorStop(1, aoColor);
  ctx.fillStyle = ao;
  ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);

  // Warm subtle bounce rim on lower-right curve so silhouettes separate cleanly from dark walnut wood.
  if (!rotten) {
    ctx.strokeStyle = warmRimColor;
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.arc(r * 0.04, r * 0.05, r * 0.98, 0.1, Math.PI * 0.72);
    ctx.stroke();

    // Crisp subtle top-left key specular (restrained, waxy natural sheen — not plastic!).
    const specGrad = ctx.createRadialGradient(-r * 0.36, -r * 0.38, r * 0.02, -r * 0.34, -r * 0.34, r * 0.44);
    specGrad.addColorStop(0, `rgba(255, 252, 240, ${glossStrength})`);
    specGrad.addColorStop(0.45, `rgba(255, 250, 235, ${glossStrength * 0.36})`);
    specGrad.addColorStop(1, 'rgba(255, 250, 235, 0)');
    ctx.fillStyle = specGrad;
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.38, r * 0.2, -0.58, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle surface micro-grain so skins never look digitally flat.
  const pat = ctx.createPattern(getMicroNoiseCanvas(), 'repeat');
  if (pat) {
    ctx.globalAlpha = rotten ? 0.85 : 0.55;
    ctx.fillStyle = pat;
    ctx.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6);
  }

  ctx.restore();
}

function drawRealisticLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  rotten: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, -wid, len, wid);
  if (rotten) {
    grad.addColorStop(0, '#5a5426');
    grad.addColorStop(0.55, '#463b18');
    grad.addColorStop(1, '#2b200e');
  } else {
    grad.addColorStop(0, '#a3e635');
    grad.addColorStop(0.45, '#4d7c0f');
    grad.addColorStop(1, '#1a3808');
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.48, -wid * 1.28, len, 0);
  ctx.quadraticCurveTo(len * 0.48, wid * 1.12, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Central vein & subtle ribs.
  ctx.strokeStyle = rotten ? 'rgba(130, 118, 64, 0.35)' : 'rgba(217, 249, 157, 0.52)';
  ctx.lineWidth = Math.max(1, wid * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(len * 0.08, 0);
  ctx.quadraticCurveTo(len * 0.5, -wid * 0.08, len * 0.88, 0);
  ctx.stroke();

  ctx.strokeStyle = rotten ? 'rgba(30, 22, 10, 0.65)' : 'rgba(22, 42, 6, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.48, -wid * 1.28, len, 0);
  ctx.quadraticCurveTo(len * 0.48, wid * 1.12, 0, 0);
  ctx.stroke();

  ctx.restore();
}

function drawRottenDecayPatches(
  ctx: CanvasRenderingContext2D,
  kind: FruitKind,
  r: number
): void {
  const rng = mulberry32(kind.charCodeAt(0) * 197 + 41);
  ctx.save();
  traceFruitSilhouette(ctx, kind, r);
  ctx.clip();

  // Natural desaturating olive-umber wash over fruit skin.
  ctx.fillStyle = 'rgba(62, 52, 24, 0.48)';
  ctx.fillRect(-r * 1.35, -r * 1.35, r * 2.7, r * 2.7);

  // Soft sunken bruised rot patches with pale fuzzy mold rims.
  const patches = [
    { x: -0.28, y: -0.18, rad: 0.34 },
    { x: 0.32, y: 0.16, rad: 0.38 },
    { x: -0.05, y: 0.44, rad: 0.26 },
    { x: 0.22, y: -0.38, rad: 0.2 },
  ];

  for (const p of patches) {
    const px = p.x * r;
    const py = p.y * r;
    const pr = p.rad * r;

    const halo = ctx.createRadialGradient(px, py, pr * 0.2, px, py, pr * 1.15);
    halo.addColorStop(0, 'rgba(34, 22, 10, 0.92)');
    halo.addColorStop(0.55, 'rgba(62, 46, 20, 0.72)');
    halo.addColorStop(0.82, 'rgba(148, 146, 104, 0.32)');
    halo.addColorStop(1, 'rgba(62, 46, 20, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, pr * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Irregular inner decayed speckling.
    for (let s = 0; s < 6; s++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * pr * 0.65;
      ctx.fillStyle = s % 2 === 0 ? 'rgba(24, 15, 6, 0.65)' : 'rgba(168, 166, 122, 0.36)';
      ctx.beginPath();
      ctx.ellipse(
        px + Math.cos(a) * d,
        py + Math.sin(a) * d,
        pr * (0.1 + rng() * 0.14),
        pr * (0.07 + rng() * 0.1),
        rng() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

function renderWholeSprite(kind: FruitKind, rotten: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_CANVAS_SIZE;
  canvas.height = SPRITE_CANVAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  const r = SPRITE_LOGICAL_RADIUS;
  const rng = mulberry32(kind.charCodeAt(0) * 31 + (rotten ? 777 : 13));

  ctx.translate(SPRITE_CENTER, SPRITE_CENTER);

  switch (kind) {
    case 'watermelon': {
      const base = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.08, 0, 0, r * 1.04);
      if (rotten) {
        base.addColorStop(0, '#6a7542');
        base.addColorStop(0.55, '#3b4a26');
        base.addColorStop(1, '#1d2413');
      } else {
        base.addColorStop(0, '#58b357');
        base.addColorStop(0.45, '#257c3a');
        base.addColorStop(1, '#0e3c1b');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Organic wavy tiger stripes converging toward top/bottom poles.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      for (let s = -3; s <= 3; s++) {
        const xSpread = s * r * 0.3;
        ctx.strokeStyle = rotten ? 'rgba(28, 28, 12, 0.58)' : 'rgba(10, 44, 18, 0.68)';
        ctx.lineWidth = r * (0.11 + Math.abs(s) * 0.008);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(xSpread * 0.16, -r * 1.08);
        ctx.bezierCurveTo(
          xSpread * 1.15 + r * 0.08,
          -r * 0.36,
          xSpread * 1.15 - r * 0.08,
          r * 0.36,
          xSpread * 0.16,
          r * 1.08
        );
        ctx.stroke();

        // Thin soft marbled pale-jade vein along stripe edge.
        ctx.strokeStyle = rotten ? 'rgba(128, 126, 78, 0.16)' : 'rgba(154, 230, 140, 0.22)';
        ctx.lineWidth = r * 0.032;
        ctx.stroke();
      }
      // Subtle field-spot warm patch.
      const field = ctx.createRadialGradient(r * 0.24, r * 0.42, 0, r * 0.24, r * 0.42, r * 0.34);
      field.addColorStop(0, rotten ? 'rgba(92, 72, 34, 0.45)' : 'rgba(234, 234, 152, 0.2)');
      field.addColorStop(1, 'rgba(234, 234, 152, 0)');
      ctx.fillStyle = field;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();

      // Tiny recessed stem scar at top pole.
      ctx.fillStyle = rotten ? '#2d2010' : '#3d2814';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.88, r * 0.1, r * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(163, 230, 153, 0.26)', 'rgba(6, 20, 10, 0.56)', 0.32, rotten);
      break;
    }

    case 'orange': {
      const base = ctx.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.08, 0, 0, r * 1.05);
      if (rotten) {
        base.addColorStop(0, '#96703c');
        base.addColorStop(0.55, '#6b4820');
        base.addColorStop(1, '#38230e');
      } else {
        base.addColorStop(0, '#ffc46a');
        base.addColorStop(0.38, '#ee7814');
        base.addColorStop(0.84, '#b84208');
        base.addColorStop(1, '#782605');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Fine dimpled citrus oil glands.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      for (let i = 0; i < 65; i++) {
        const angle = i * 2.39996 + rng() * 0.18;
        const dist = Math.sqrt(i / 65) * r * 0.94;
        const px = Math.cos(angle) * dist;
        const py = Math.sin(angle) * dist;
        ctx.fillStyle = rotten ? 'rgba(38, 24, 10, 0.32)' : 'rgba(110, 32, 4, 0.24)';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.024, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rotten ? 'rgba(180, 160, 110, 0.14)' : 'rgba(255, 224, 178, 0.18)';
        ctx.beginPath();
        ctx.arc(px - 1, py - 1, r * 0.015, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Detailed calyx button at stem top.
      ctx.fillStyle = rotten ? '#3a2c16' : '#3d5a14';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(
          Math.cos(a) * r * 0.07,
          -r * 0.78 + Math.sin(a) * r * 0.04,
          r * 0.07,
          r * 0.036,
          a,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.fillStyle = '#5c4028';
      ctx.beginPath();
      ctx.arc(0, -r * 0.78, r * 0.045, 0, Math.PI * 2);
      ctx.fill();

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(255, 196, 120, 0.28)', 'rgba(54, 16, 4, 0.5)', 0.36, rotten);
      break;
    }

    case 'lemon': {
      const base = ctx.createRadialGradient(-r * 0.25, -r * 0.32, r * 0.08, 0, 0, r * 1.15);
      if (rotten) {
        base.addColorStop(0, '#a39754');
        base.addColorStop(0.55, '#6d6229');
        base.addColorStop(1, '#3b3214');
      } else {
        base.addColorStop(0, '#fff29c');
        base.addColorStop(0.42, '#ecc01c');
        base.addColorStop(0.85, '#b68308');
        base.addColorStop(1, '#785004');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Subtle citrus peel pores & warm nub shading.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      for (let i = 0; i < 48; i++) {
        const angle = i * 2.39996;
        const dist = Math.sqrt(i / 48) * r * 0.88;
        const px = Math.cos(angle) * dist * 1.08;
        const py = Math.sin(angle) * dist * 0.8;
        ctx.fillStyle = rotten ? 'rgba(52, 42, 16, 0.28)' : 'rgba(146, 92, 6, 0.2)';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle shading on left & right tapered tips.
      ctx.fillStyle = rotten ? 'rgba(38, 30, 12, 0.28)' : 'rgba(116, 78, 6, 0.24)';
      ctx.beginPath();
      ctx.arc(-r * 1.06, 0, r * 0.22, 0, Math.PI * 2);
      ctx.arc(r * 1.06, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crisp natural leaf attached at left stem.
      drawRealisticLeaf(ctx, -r * 1.04, -r * 0.04, r * 0.56, r * 0.2, -2.55, rotten);

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(254, 240, 138, 0.34)', 'rgba(68, 42, 4, 0.44)', 0.42, rotten);
      break;
    }

    case 'kiwi': {
      const base = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.08, 0, 0, r * 1.08);
      if (rotten) {
        base.addColorStop(0, '#6c5a3f');
        base.addColorStop(0.55, '#463622');
        base.addColorStop(1, '#22180e');
      } else {
        base.addColorStop(0, '#c0905e');
        base.addColorStop(0.45, '#86582f');
        base.addColorStop(1, '#442913');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Fine tactile fuzzy hair strokes wrapping the brown skin.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      for (let i = 0; i < 85; i++) {
        const a = rng() * Math.PI * 2;
        const rad = Math.sqrt(rng()) * r * 0.94;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad * 0.84;
        const strokeAngle = a + (rng() - 0.5) * 0.5;
        ctx.strokeStyle =
          i % 3 === 0
            ? rotten
              ? 'rgba(130, 118, 88, 0.22)'
              : 'rgba(245, 222, 179, 0.28)'
            : 'rgba(42, 22, 8, 0.32)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(strokeAngle) * 3.5, py - Math.sin(strokeAngle) * 3.5);
        ctx.lineTo(px + Math.cos(strokeAngle) * 3.5, py + Math.sin(strokeAngle) * 3.5);
        ctx.stroke();
      }
      ctx.restore();

      // Small woody stem dimple at end.
      ctx.fillStyle = '#2d1c0d';
      ctx.beginPath();
      ctx.ellipse(-r * 0.9, 0, r * 0.08, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(218, 176, 128, 0.2)', 'rgba(28, 14, 5, 0.56)', 0.14, rotten);
      break;
    }

    case 'strawberry': {
      const base = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.08, 0, 0, r * 1.12);
      if (rotten) {
        base.addColorStop(0, '#854442');
        base.addColorStop(0.55, '#592825');
        base.addColorStop(1, '#2d1311');
      } else {
        base.addColorStop(0, '#ff6a7a');
        base.addColorStop(0.35, '#d61d3a');
        base.addColorStop(0.84, '#8f0f26');
        base.addColorStop(1, '#590816');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Recessed golden achenes (seeds) with subtle shadow pits.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      const rows = [
        { y: -0.42, xs: [-0.54, -0.18, 0.18, 0.54] },
        { y: -0.1, xs: [-0.62, -0.28, 0, 0.28, 0.62] },
        { y: 0.24, xs: [-0.46, -0.15, 0.15, 0.46] },
        { y: 0.54, xs: [-0.26, 0, 0.26] },
        { y: 0.78, xs: [-0.08, 0.08] },
      ];
      for (const row of rows) {
        for (const sx of row.xs) {
          const px = sx * r;
          const py = row.y * r;
          const ang = sx * 0.36;
          // Pit recess.
          ctx.fillStyle = rotten ? 'rgba(30, 14, 12, 0.5)' : 'rgba(92, 6, 20, 0.45)';
          ctx.beginPath();
          ctx.ellipse(px, py + 1.5, r * 0.048, r * 0.072, ang, 0, Math.PI * 2);
          ctx.fill();
          // Seed kernel.
          ctx.fillStyle = rotten ? '#8d7f46' : '#f4d35e';
          ctx.beginPath();
          ctx.ellipse(px, py, r * 0.036, r * 0.06, ang, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(255, 168, 178, 0.28)', 'rgba(54, 4, 14, 0.5)', 0.4, rotten);

      // Sculpted leafy calyx crown overlapping the berry shoulders.
      drawRealisticLeaf(ctx, 0, -r * 0.76, r * 0.54, r * 0.2, -0.35, rotten);
      drawRealisticLeaf(ctx, 0, -r * 0.76, r * 0.54, r * 0.2, Math.PI + 0.35, rotten);
      drawRealisticLeaf(ctx, 0, -r * 0.78, r * 0.44, r * 0.16, -0.95, rotten);
      drawRealisticLeaf(ctx, 0, -r * 0.78, r * 0.44, r * 0.16, -Math.PI + 0.95, rotten);
      drawRealisticLeaf(ctx, 0, -r * 0.8, r * 0.38, r * 0.16, -Math.PI * 0.5 + 0.18, rotten);

      // Tiny stem nub.
      ctx.strokeStyle = rotten ? '#382914' : '#4a3519';
      ctx.lineWidth = r * 0.07;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.quadraticCurveTo(r * 0.04, -r * 1.0, r * 0.14, -r * 1.08);
      ctx.stroke();
      break;
    }

    case 'apple': {
      const base = ctx.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.08, 0, 0, r * 1.08);
      if (rotten) {
        base.addColorStop(0, '#858547');
        base.addColorStop(0.55, '#59582a');
        base.addColorStop(1, '#2f2e15');
      } else {
        base.addColorStop(0, '#c7ec66');
        base.addColorStop(0.42, '#7ab826');
        base.addColorStop(0.84, '#416f14');
        base.addColorStop(1, '#224008');
      }
      ctx.fillStyle = base;
      traceFruitSilhouette(ctx, kind, r);
      ctx.fill();

      // Natural golden-yellow cheek blush & tiny pale skin lenticels.
      ctx.save();
      traceFruitSilhouette(ctx, kind, r);
      ctx.clip();
      const blush = ctx.createRadialGradient(r * 0.28, r * 0.16, 0, r * 0.28, r * 0.16, r * 0.72);
      blush.addColorStop(0, rotten ? 'rgba(110, 88, 36, 0.34)' : 'rgba(250, 232, 128, 0.28)');
      blush.addColorStop(1, 'rgba(250, 232, 128, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Subtle lenticel specks characteristic of Granny Smith apples.
      for (let i = 0; i < 34; i++) {
        const px = (rng() - 0.5) * r * 1.6;
        const py = (rng() - 0.5) * r * 1.6;
        ctx.fillStyle = rotten ? 'rgba(130, 120, 68, 0.24)' : 'rgba(242, 255, 210, 0.28)';
        ctx.beginPath();
        ctx.arc(px, py, 1.3 + rng() * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft shadowed concave stem hollow at top.
      const hollow = ctx.createRadialGradient(0, -r * 0.68, 2, 0, -r * 0.72, r * 0.36);
      hollow.addColorStop(0, 'rgba(22, 34, 6, 0.62)');
      hollow.addColorStop(1, 'rgba(22, 34, 6, 0)');
      ctx.fillStyle = hollow;
      ctx.fillRect(-r * 0.5, -r * 1.1, r, r * 0.7);
      ctx.restore();

      if (rotten) drawRottenDecayPatches(ctx, kind, r);
      applyVolumeLighting(ctx, kind, r, 'rgba(217, 249, 157, 0.28)', 'rgba(18, 34, 6, 0.48)', 0.42, rotten);

      // Curved woody stem + realistic veined green leaf.
      ctx.strokeStyle = rotten ? '#2d1c0c' : '#4a2b12';
      ctx.lineWidth = r * 0.085;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.68);
      ctx.quadraticCurveTo(r * 0.04, -r * 1.0, r * 0.16, -r * 1.15);
      ctx.stroke();
      drawRealisticLeaf(ctx, r * 0.05, -r * 0.9, r * 0.54, r * 0.22, -0.42, rotten);
      break;
    }
  }

  // Ultra-subtle dark edge definition (anti-aliased separation, NO thick black cartoon outline).
  ctx.save();
  ctx.strokeStyle = rotten ? 'rgba(24, 18, 8, 0.5)' : 'rgba(14, 8, 4, 0.38)';
  ctx.lineWidth = 2.0;
  traceFruitSilhouette(ctx, kind, r - 0.5);
  ctx.stroke();
  ctx.restore();

  return canvas;
}

/** Render a detailed, luscious circular interior cross-section texture for cut faces. */
function renderInteriorDisc(kind: FruitKind, rotten: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = INTERIOR_CANVAS_SIZE;
  canvas.height = INTERIOR_CANVAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  const r = INTERIOR_RADIUS;

  ctx.translate(INTERIOR_CENTER, INTERIOR_CENTER);

  switch (kind) {
    case 'watermelon': {
      // Green outer rind -> pale cream-green pith -> rich crimson fibrous flesh.
      ctx.fillStyle = rotten ? '#2c361a' : '#1b6e32';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rotten ? '#8d8759' : '#e8f5c8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.91, 0, Math.PI * 2);
      ctx.fill();

      const flesh = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.84);
      if (rotten) {
        flesh.addColorStop(0, '#6e4532');
        flesh.addColorStop(0.7, '#4f2d21');
        flesh.addColorStop(1, '#3b2618');
      } else {
        flesh.addColorStop(0, '#f03e5a');
        flesh.addColorStop(0.65, '#d62442');
        flesh.addColorStop(1, '#b61932');
      }
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.fill();

      // Subtle radiating watery veins.
      ctx.strokeStyle = rotten ? 'rgba(130, 108, 66, 0.25)' : 'rgba(255, 190, 200, 0.18)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a + 0.25) * r * 0.4, Math.sin(a + 0.25) * r * 0.4, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
        ctx.stroke();
      }

      // Teardrop glossy black seeds arranged organically.
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const dist = i % 2 === 0 ? r * 0.48 : r * 0.34;
        ctx.save();
        ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
        ctx.rotate(a);
        ctx.fillStyle = rotten ? '#2d241b' : '#1b1411';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.068, r * 0.036, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'orange':
    case 'lemon': {
      const isOrange = kind === 'orange';
      ctx.fillStyle = rotten
        ? isOrange
          ? '#61411d'
          : '#685f27'
        : isOrange
          ? '#d86612'
          : '#d6ac14';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Natural crisp white pith ring.
      ctx.fillStyle = rotten ? '#9b9168' : '#f7f1e1';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
      ctx.fill();

      // 8 translucent radial citrus wedges with fine pulp grain.
      const segments = 8;
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2 + 0.055;
        const a1 = ((i + 1) / segments) * Math.PI * 2 - 0.055;
        const midA = (a0 + a1) * 0.5;
        const segGrad = ctx.createRadialGradient(
          Math.cos(midA) * r * 0.25,
          Math.sin(midA) * r * 0.25,
          2,
          Math.cos(midA) * r * 0.5,
          Math.sin(midA) * r * 0.5,
          r * 0.72
        );
        if (rotten) {
          segGrad.addColorStop(0, '#78683a');
          segGrad.addColorStop(1, '#4f4321');
        } else if (isOrange) {
          segGrad.addColorStop(0, '#f59e0b');
          segGrad.addColorStop(0.55, '#ef7b12');
          segGrad.addColorStop(1, '#c84d08');
        } else {
          segGrad.addColorStop(0, '#fef08a');
          segGrad.addColorStop(0.55, '#f2ca24');
          segGrad.addColorStop(1, '#ca9608');
        }

        ctx.fillStyle = segGrad;
        ctx.beginPath();
        ctx.moveTo(Math.cos(midA) * r * 0.14, Math.sin(midA) * r * 0.14);
        ctx.arc(0, 0, r * 0.82, a0, a1);
        ctx.closePath();
        ctx.fill();
      }

      // Central creamy pith hub.
      ctx.fillStyle = rotten ? '#9b9168' : '#faf5e8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'kiwi': {
      ctx.fillStyle = rotten ? '#3e301c' : '#6c4524';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      const green = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 0.94);
      if (rotten) {
        green.addColorStop(0, '#7f7848');
        green.addColorStop(0.6, '#565127');
        green.addColorStop(1, '#363218');
      } else {
        green.addColorStop(0, '#c8ef66');
        green.addColorStop(0.52, '#78b820');
        green.addColorStop(1, '#4c7c12');
      }
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // Radiating pale core filaments + creamy star core.
      ctx.fillStyle = rotten ? '#a69d72' : '#f1f7d8';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.3, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dense ring of tiny black seeds.
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        const dist = r * (0.4 + (i % 2) * 0.08);
        ctx.save();
        ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
        ctx.rotate(a);
        ctx.fillStyle = '#181410';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.042, r * 0.024, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'strawberry': {
      const flesh = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
      if (rotten) {
        flesh.addColorStop(0, '#8d7b54');
        flesh.addColorStop(0.45, '#5f3e2e');
        flesh.addColorStop(1, '#3e211b');
      } else {
        flesh.addColorStop(0, '#ffe4e6');
        flesh.addColorStop(0.32, '#f97082');
        flesh.addColorStop(0.75, '#dc1f3c');
        flesh.addColorStop(1, '#9e0f28');
      }
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Characteristic pale radiating inner veins.
      ctx.strokeStyle = rotten ? 'rgba(155, 140, 100, 0.35)' : 'rgba(255, 240, 244, 0.45)';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
        ctx.stroke();
      }
      break;
    }

    case 'apple': {
      ctx.fillStyle = rotten ? '#454322' : '#588c1e';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      const flesh = ctx.createRadialGradient(0, 0, r * 0.14, 0, 0, r * 0.93);
      if (rotten) {
        flesh.addColorStop(0, '#786135');
        flesh.addColorStop(0.7, '#998756');
        flesh.addColorStop(1, '#75693d');
      } else {
        flesh.addColorStop(0, '#faf5d7');
        flesh.addColorStop(0.78, '#f0e9c2');
        flesh.addColorStop(1, '#d6cf9e');
      }
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // Subtle star-shaped seed core pocket + dark brown pips.
      ctx.fillStyle = rotten ? 'rgba(72, 48, 22, 0.5)' : 'rgba(176, 154, 102, 0.42)';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.24, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#3d1e0a';
      for (const sx of [-1, 1]) {
        ctx.save();
        ctx.translate(sx * r * 0.12, 0);
        ctx.rotate(sx * 0.28);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.048, r * 0.088, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
  }

  // Wet juicy specular arc across the freshly sliced face.
  if (!rotten) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, -Math.PI * 0.85, -Math.PI * 0.25);
    ctx.stroke();
  }

  return canvas;
}

export function getFruitSprites(kind: FruitKind, rotten: boolean): FruitSpriteEntry {
  const key = `${kind}:${rotten ? 'rotten' : 'fresh'}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const entry: FruitSpriteEntry = {
    whole: renderWholeSprite(kind, rotten),
    interior: renderInteriorDisc(kind, rotten),
  };
  spriteCache.set(key, entry);
  return entry;
}

/** Shared soft feathered drop shadow sprite (avoids expensive Canvas shadowBlur per frame). */
export function getSoftShadowSprite(): HTMLCanvasElement {
  if (shadowSpriteCache) return shadowSpriteCache;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(6, 2, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(6, 2, 0, 0.28)');
  grad.addColorStop(1, 'rgba(6, 2, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  shadowSpriteCache = c;
  return c;
}

export function getWholeDrawScale(radius: number): number {
  return radius / SPRITE_LOGICAL_RADIUS;
}

export const SPRITE_META = {
  canvasSize: SPRITE_CANVAS_SIZE,
  interiorSize: INTERIOR_CANVAS_SIZE,
  logicalRadius: SPRITE_LOGICAL_RADIUS,
} as const;
