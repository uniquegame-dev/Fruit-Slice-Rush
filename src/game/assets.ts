import { getBombBodySprite } from './bombRenderer';
import { getFruitSprites, getSoftShadowSprite } from './fruitSprites';
import { getPowerUpSprite } from './powerUpRenderer';
import { POWERUP_KINDS } from './powerups';
import { warmupSplatMask, SPLAT_VARIANT_COUNT } from './splatCache';
import { FRUIT_KINDS, WOOD_BOARD_IMAGE_PATH, type FruitKind, type PowerUpKind } from './types';

/**
 * Warms all procedural Phase 03–05 offscreen sprite caches and preloads the
 * dark walnut backdrop image, reporting genuine step-by-step progress.
 */

const previewUrlCache = new Map<string, string>();
let bombPreviewUrlCache: string | null = null;

export function getFruitPreviewUrl(kind: FruitKind, rotten = false): string {
  const key = `${kind}:${rotten ? 'rotten' : 'fresh'}`;
  const cached = previewUrlCache.get(key);
  if (cached) return cached;

  const entry = getFruitSprites(kind, rotten);
  const url = entry.whole.toDataURL('image/png');
  previewUrlCache.set(key, url);
  return url;
}

export function getFruitInteriorPreviewUrl(kind: FruitKind, rotten = false): string {
  const key = `interior:${kind}:${rotten ? 'rotten' : 'fresh'}`;
  const cached = previewUrlCache.get(key);
  if (cached) return cached;

  const entry = getFruitSprites(kind, rotten);
  const url = entry.interior.toDataURL('image/png');
  previewUrlCache.set(key, url);
  return url;
}

export function getPowerUpPreviewUrl(kind: PowerUpKind): string {
  const key = `powerup:${kind}`;
  const cached = previewUrlCache.get(key);
  if (cached) return cached;

  const canvas = getPowerUpSprite(kind);
  const url = canvas.toDataURL('image/png');
  previewUrlCache.set(key, url);
  return url;
}

export function getBombPreviewUrl(): string {
  if (bombPreviewUrlCache) return bombPreviewUrlCache;
  const canvas = getBombBodySprite();
  bombPreviewUrlCache = canvas.toDataURL('image/png');
  return bombPreviewUrlCache;
}

export interface WarmupProgress {
  completed: number;
  total: number;
  label: string;
}

export function warmupGameAssets(
  onProgress?: (progress: WarmupProgress) => void
): Promise<void> {
  const tasks: Array<{ label: string; run: () => void | Promise<void> }> = [];

  for (const kind of FRUIT_KINDS) {
    tasks.push({
      label: `Preparing ${kind} textures`,
      run: () => {
        getFruitSprites(kind, false);
      },
    });
    tasks.push({
      label: `Preparing spoiled ${kind}`,
      run: () => {
        getFruitSprites(kind, true);
      },
    });
  }

  tasks.push({
    label: 'Preparing power-up icons',
    run: () => {
      for (const kind of POWERUP_KINDS) {
        getPowerUpSprite(kind);
      }
    },
  });

  tasks.push({
    label: 'Preparing shadows & bomb',
    run: () => {
      getSoftShadowSprite();
      getBombBodySprite();
    },
  });

  tasks.push({
    label: 'Preparing juice splatters',
    run: () => {
      for (let i = 0; i < SPLAT_VARIANT_COUNT; i++) {
        warmupSplatMask(i);
      }
    },
  });

  tasks.push({
    label: 'Loading walnut board',
    run: () =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = WOOD_BOARD_IMAGE_PATH;
      }),
  });

  const total = tasks.length;
  let completed = 0;

  return new Promise<void>((resolve) => {
    const step = () => {
      if (completed >= total) {
        onProgress?.({ completed: total, total, label: 'Ready' });
        resolve();
        return;
      }

      const task = tasks[completed];
      onProgress?.({ completed, total, label: task.label });

      const result = task.run();
      const next = () => {
        completed += 1;
        onProgress?.({ completed, total, label: completed >= total ? 'Ready' : task.label });
        if (completed >= total) {
          resolve();
        } else if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(step);
        } else {
          setTimeout(step, 0);
        }
      };

      if (result && typeof (result as Promise<void>).then === 'function') {
        (result as Promise<void>).then(next, next);
      } else {
        next();
      }
    };

    step();
  });
}
